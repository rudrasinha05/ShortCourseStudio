#!/usr/bin/env node
// LOCAL-ONLY latency runner. Boots the BUILT worker (dist/server, run `npm run build` first) inside Miniflare on top of a
// database created by scripts/loadtest-seed.mjs and times every list / report / dashboard page.
//
//   node scripts/loadtest-run.mjs --persist .loadtest/state                  # measure everything (4 samples each)
//   node scripts/loadtest-run.mjs --persist .loadtest/state --apply 0061     # first apply a pending migration file, then measure
//   node scripts/loadtest-run.mjs --persist .loadtest/state --explain        # EXPLAIN QUERY PLAN for the hot queries (flags full scans)
//   node scripts/loadtest-run.mjs --persist .loadtest/state --only "^/admin" --samples 6 --json out.json
//
// Safety: same rules as the seeder. The directory must carry the `.scs-loadtest` marker the seeder writes, so the script can
// only ever run against a synthetic local database. It makes no network calls and sends no email, SMS or payment request.
// Miniflare timings are NOT production timings (single local SQLite file, no network hop, no CPU cap); use them to compare
// "before" and "after" on the same machine and to spot pages whose cost grows with row count.
import {readFile,readdir,access,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {Miniflare} from "miniflare";
import {scopedFetch} from "../tests/helpers/scoped-fetch.mjs";
import {hotQueries} from "./loadtest-queries.mjs";

const arg=(name,fallback)=>{const i=process.argv.indexOf("--"+name);return i>0&&process.argv[i+1]&&!process.argv[i+1].startsWith("--")?process.argv[i+1]:fallback};
const flag=name=>process.argv.includes("--"+name);
const die=m=>{console.error("loadtest-run: "+m);process.exit(2)};
const persistArg=arg("persist","");
if(!persistArg)die("--persist <directory created by loadtest-seed.mjs> is required.");
if(/^[a-z][a-z0-9+.-]*:\/\//i.test(persistArg))die("--persist must be a local directory.");
if(process.env.CLOUDFLARE_API_TOKEN||process.env.CLOUDFLARE_ACCOUNT_ID)die("Cloudflare credentials are set in this shell. Unset them; this runner is local-only.");
const persist=resolve(persistArg);
try{await access(resolve(persist,".scs-loadtest"))}catch{die(persist+" has no .scs-loadtest marker, so it was not created by loadtest-seed.mjs. Refusing to run against it.")}

const samples=Math.max(1,Number(arg("samples","4"))),only=arg("only","")?new RegExp(arg("only","")):null;
const root=arg("dist","dist/server");        // --dist <dir>: measure a saved copy of an earlier build (for before/after runs)
try{await access(root+"/index.js")}catch{die(root+" is missing. Run `npm run build` first.")}
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const boot=()=>new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],d1Persist:resolve(persist,"v3","d1"),bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid"}});
let mf=boot();
let db=await mf.getD1Database("DB");
const timeoutMs=Number(arg("timeout","30"))*1000;

if(arg("apply","")){
 for(const file of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")&&x.startsWith(arg("apply",""))).sort()){
  const t=Date.now();
  for(const s of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
  console.log("applied "+file+" in "+(Date.now()-t)+"ms");
 }
}

// ---- fixtures picked from the seeded data -------------------------------------------------------------------------
const one=async(sql,...b)=>db.prepare(sql).bind(...b).first();
const slugs=(await db.prepare("SELECT slug FROM course_settings ORDER BY slug").all()).results.map(r=>r.slug);
const slug=slugs[3];
const biggestBatch=await one("SELECT slug,batch,COUNT(*) AS n FROM applications WHERE batch<>'batch-1' GROUP BY slug,batch ORDER BY n DESC LIMIT 1");
const cert=(await one("SELECT certificate_id FROM learning_records WHERE certificate_id IS NOT NULL ORDER BY rowid LIMIT 1")).certificate_id;
const student=await one("SELECT a.id,a.username,a.email FROM student_accounts a JOIN applications p ON p.student_user_id='student:'||a.id AND p.payment_state='paid' LIMIT 1");
const facultyRow=await one("SELECT email FROM faculty_profiles ORDER BY id LIMIT 1");
const who={
 public:{},
 student:{"oai-authenticated-user-id":"student:"+student.id,"oai-authenticated-user-email":student.email},
 faculty:{"oai-authenticated-user-id":"faculty-1","oai-authenticated-user-email":facultyRow.email},
 admin:{"oai-authenticated-user-id":"admin","oai-authenticated-user-email":"admin@example.invalid"},
 staff:{"oai-authenticated-user-id":"admissions","oai-authenticated-user-email":"admissions@example.invalid"},
 staffAcademic:{"oai-authenticated-user-id":"academic-staff","oai-authenticated-user-email":"academic@example.invalid"},
 staffFinance:{"oai-authenticated-user-id":"finance-staff","oai-authenticated-user-email":"finance@example.invalid"},
 staffReports:{"oai-authenticated-user-id":"reports-staff","oai-authenticated-user-email":"reports@example.invalid"},
};
const q=o=>"?"+new URLSearchParams(o).toString();
const g=(role,path,label=path)=>({role,path,label,method:"GET"});
const endpoints=[
 // public
 g("public","/","public: home"),g("public","/courses","public: course catalogue"),g("public","/courses/"+slug,"public: course page"),
 g("public","/programs","public: programmes list"),g("public","/programs/step","public: programme page"),
 g("public","/certificate"+q({id:cert}),"public: certificate verify"),g("public","/certificate"+q({id:"SCS-C00-2026-B01-999999"}),"public: certificate verify (not found)"),
 g("public","/apply"+q({course:slug}),"public: apply form"),g("public","/faq","public: faq"),
 // student
 g("student","/student","student: dashboard"),g("student","/student?view=applications","student: dashboard applications"),
 g("student","/student/notifications","student: notifications"),g("student","/student/data","student: my data"),g("student","/profile","student: profile"),
 g("student","/wishlist","student: wishlist"),g("student","/student/feedback","student: feedback"),
 // faculty
 g("faculty","/faculty","faculty: dashboard"),g("faculty","/faculty/academic","faculty: academic"),g("faculty","/faculty/live","faculty: live"),
 g("faculty","/faculty/feedback","faculty: feedback"),g("faculty","/faculty/payout-statement","faculty: payout statement"),g("faculty","/faculty/final-results","faculty: final results"),
 g("faculty","/faculty/disputes","faculty: disputes"),g("faculty","/faculty/flags","faculty: flags"),g("faculty","/faculty/concerns","faculty: concerns"),
 // admin portal sections
 g("admin","/admin","admin: overview"),
 g("admin","/admin"+q({section:"students",view:"roster"}),"admin: student directory"),
 g("admin","/admin"+q({section:"students",view:"roster",studentPage:"400"}),"admin: student directory page 400"),
 g("admin","/admin"+q({section:"students",view:"roster",studentQ:"student424242"}),"admin: student search (email)"),
 g("admin","/admin"+q({section:"students",view:"roster",registeredPage:"3"}),"admin: registered accounts page 3"),
 g("admin","/admin"+q({section:"students",view:"roster",studentCourse:slug}),"admin: student directory by course"),
 g("admin","/admin"+q({section:"students",view:"roster",studentStatus:"enrolled"}),"admin: student directory (enrolled only)"),
 g("admin","/admin"+q({section:"students",view:"applications"}),"admin: applications list"),
 g("admin","/admin"+q({section:"students",view:"applications",page:"1000"}),"admin: applications page 1000"),
 g("admin","/admin"+q({section:"students",view:"applications",exception:"all"}),"admin: applications exceptions=all"),
 g("admin","/admin"+q({section:"students",view:"applications",exception:"learning"}),"admin: applications exceptions=learning"),
 g("admin","/admin"+q({section:"students",view:"applications",q:"Number 77777"}),"admin: applications text search"),
 g("admin","/admin"+q({section:"students",view:"support"}),"admin: support requests"),
 g("admin","/admin"+q({section:"courses",view:"admissions"}),"admin: courses admissions"),
 g("admin","/admin"+q({section:"courses",view:"batch",course:slug}),"admin: courses batch"),
 g("admin","/admin"+q({section:"classes",view:"schedule",course:slug}),"admin: classes timetable"),
 g("admin","/admin"+q({section:"classes",view:"resources",course:slug}),"admin: classes resources"),
 g("admin","/admin"+q({section:"faculty",view:"directory"}),"admin: faculty directory"),
 g("admin","/admin"+q({section:"faculty",view:"assignments"}),"admin: faculty batch income"),
 g("admin","/admin"+q({section:"finance",view:"finance-overview"}),"admin: finance overview"),
 g("admin","/admin"+q({section:"finance",view:"finance-ledger"}),"admin: finance ledger"),
 g("admin","/admin"+q({section:"finance",view:"finance-ledger",page:"900"}),"admin: finance ledger page 900"),
 g("admin","/admin"+q({section:"finance",view:"finance-batches"}),"admin: finance batch reconciliation"),
 g("admin","/admin"+q({section:"permissions"}),"admin: permissions"),
 g("admin","/admin"+q({section:"reports",view:"summary"}),"admin: reports summary"),
 g("admin","/admin"+q({section:"reports",view:"audit"}),"admin: change history"),
 // dedicated admin pages
 g("admin","/admin/batches"+q({course:slug}),"admin: batches (course, waiting students)"),
 g("admin","/admin/batches"+q({course:slug,bpage:"2"}),"admin: batches (course, waiting students page 2)"),
 g("admin","/admin/batches/room"+q({course:biggestBatch.slug,batch:biggestBatch.batch}),"admin: batch room (largest batch)"),
 g("admin","/admin/batch-ops","admin: batch ops"),g("admin","/admin/academic","admin: academic"),g("admin","/admin/oversight","admin: oversight"),
 g("admin","/admin/reports","admin: reports"),g("admin","/admin/programme-reports","admin: programme reports"),
 g("admin","/admin/programme-reports"+q({programme:"scs-independent"}),"admin: programme reports (independent)"),
 g("admin","/admin/programmes","admin: programmes"),g("admin","/admin/engagements","admin: engagements / payouts"),
 g("admin","/admin/payments/refunds","admin: refunds"),g("admin","/admin/payments/chargebacks","admin: chargebacks"),g("admin","/admin/payments/flags","admin: payment flags"),
 g("admin","/admin/data-requests","admin: data requests"),g("admin","/admin/support-threads","admin: support threads"),g("admin","/admin/mail","admin: mail centre"),
 g("admin","/admin/notifications","admin: notifications"),g("admin","/admin/security","admin: security"),g("admin","/admin/students/duplicates","admin: duplicate students"),
 g("admin","/admin/students/delete","admin: student delete"),g("admin","/admin/conduct-reports","admin: conduct reports"),g("admin","/admin/conduct-cases","admin: conduct cases"),
 g("admin","/admin/experts","admin: experts"),g("admin","/admin/host-enquiries","admin: host enquiries"),g("admin","/admin/certificate-templates","admin: certificate templates"),
 g("admin","/admin/content-ownership","admin: content ownership"),g("admin","/admin/message-previews","admin: message previews"),
 // staff
 g("staff","/staff","staff: home"),g("staffReports","/staff/reports","staff: reports"),g("staff","/staff/today","staff: today"),g("staff","/staff/batch-ops","staff: batch ops"),
 g("staffAcademic","/staff/proctoring","staff: proctoring"),g("staff","/staff/support-threads","staff: support threads"),g("staffFinance","/staff/programme-reports","staff: programme reports"),
 g("staffFinance","/staff/engagements","staff: engagements"),g("staffAcademic","/staff/academic","staff: academic"),
 // CSV exports (one page each: exports are paginated)
 g("admin","/forms/admin/export"+q({page:"1"}),"export: applications CSV page 1"),
 g("admin","/forms/admin/export"+q({page:"500"}),"export: applications CSV page 500"),
 g("admin","/admin/programme-reports/export","export: programme report CSV"),
 g("admin","/admin/reports/reconciliation","export: reconciliation CSV"),
 g("admin","/student/data/download","export: student data (admin session, expect 4xx)"),
 g("student","/student/data/download","export: student data download"),
];
// POST flows: login (PBKDF2 cost) with a different username per sample so the rate limiter is not what is measured.
let loginN=0;
const loginReq=()=>({role:"public",label:"POST: student sign-in (wrong password, runs the full PBKDF2)",method:"POST",path:"/student/auth/signin",
 form:()=>({username:"student"+(900000+loginN++),password:"Not-the-password-1!",return_to:"/student"})});
endpoints.push(loginReq());

// ---- measurement ----------------------------------------------------------------------------------------------------
const withDeadline=(p)=>new Promise((ok,fail)=>{const t=setTimeout(()=>fail(Object.assign(new Error("TIMEOUT after "+timeoutMs/1000+"s"),{timeout:true})),timeoutMs);p.then(v=>{clearTimeout(t);ok(v)},e=>{clearTimeout(t);fail(e)})});
const restart=async()=>{try{await Promise.race([mf.dispose(),new Promise(r=>setTimeout(r,5000))])}catch{}mf=boot();db=await mf.getD1Database("DB")};
const fetchOne=async e=>{
 const headers={...who[e.role]};
 let init={method:e.method,headers,redirect:"manual"};
 if(e.method==="POST"){init={...init,headers:{...headers,"Content-Type":"application/x-www-form-urlencoded",Origin:"https://site.test"},body:new URLSearchParams(e.form()).toString()}}
 const start=performance.now();
 const r=await withDeadline(scopedFetch(mf,"https://site.test"+e.path,init));
 const body=await withDeadline(r.arrayBuffer());
 return {ms:performance.now()-start,status:r.status,bytes:body.byteLength};
};
const pct=(a,p)=>a.slice().sort((x,y)=>x-y)[Math.min(a.length-1,Math.floor(a.length*p))];

if(!flag("explain")){
 const results=[];
 for(const e of endpoints){
  if(only&&!only.test(e.path)&&!only.test(e.label))continue;
  try{
   await fetchOne(e);                         // warm-up (module load, session creation) is not counted
   const ms=[];let last;
   for(let i=0;i<samples;i++){last=await fetchOne(e);ms.push(last.ms)}
   results.push({label:e.label,path:e.path,status:last.status,kb:+(last.bytes/1024).toFixed(1),p50:+pct(ms,0.5).toFixed(0),max:+Math.max(...ms).toFixed(0)});
  }catch(err){
   results.push({label:e.label,path:e.path,status:err.timeout?"TIMEOUT":"ERR",kb:0,p50:err.timeout?timeoutMs:0,max:err.timeout?timeoutMs:0,error:String(err.message||err).slice(0,80)});
   if(err.timeout)await restart();            // the stuck query keeps the worker busy; start a fresh one for the next page
  }
  if(flag("progress")){const r=results[results.length-1];console.error("  "+String(r.p50).padStart(7)+" ms  "+r.status+"  "+r.label)}
 }
 const w=Math.max(...results.map(r=>r.label.length));
 console.log("\n"+"request".padEnd(w)+"  status   p50(ms)   max(ms)   size(KB)");
 for(const r of results)console.log(r.label.padEnd(w)+"  "+String(r.status).padEnd(6)+String(r.p50).padStart(9)+String(r.max).padStart(10)+String(r.kb).padStart(11)+(r.error?"  "+r.error:""));
 const sorted=results.filter(r=>typeof r.status==="number").sort((a,b)=>b.p50-a.p50).slice(0,10);
 console.log("\nSlowest 10 (p50):\n"+sorted.map(r=>"  "+String(r.p50).padStart(6)+" ms  "+r.label).join("\n"));
 console.log("\nSamples per request: "+samples+" (after 1 warm-up). Miniflare, local SQLite: relative numbers only.");
 if(arg("json",""))await writeFile(arg("json",""),JSON.stringify(results,null,1));
}else{
 // EXPLAIN QUERY PLAN for the hot queries. A plan line that SCANs a table (without an index) is a full-table scan.
 const rows=[];
 for(const h of hotQueries){
  if(only&&!only.test(h.name))continue;
  try{
   const plan=(await db.prepare("EXPLAIN QUERY PLAN "+h.sql).bind(...(h.binds??[])).all()).results.map(r=>r.detail);
   const scans=plan.filter(d=>/^SCAN /.test(d)&&!/USING (COVERING )?INDEX/.test(d)&&!/CONSTANT ROW/.test(d));
   const idxScans=plan.filter(d=>/^SCAN /.test(d)&&/USING (COVERING )?INDEX/.test(d));
   const t=performance.now();for(let i=0;i<3;i++)await db.prepare(h.sql).bind(...(h.binds??[])).all();
   rows.push({name:h.name,ms:+((performance.now()-t)/3).toFixed(1),scans,idxScans,plan});
  }catch(err){rows.push({name:h.name,ms:-1,scans:[],idxScans:[],plan:["ERROR "+String(err.message).slice(0,100)]})}
 }
 for(const r of rows){
  console.log((r.scans.length?"FULL SCAN ":r.idxScans?.length?"index scan":"indexed   ").padEnd(11)+String(r.ms).padStart(8)+" ms  "+r.name);
  for(const s of r.scans)console.log("                          -> "+s);
  for(const s of r.idxScans??[])console.log("                          -> "+s+"   (walks the whole index)");
  if(flag("verbose"))for(const p of r.plan)console.log("                             "+p);
 }
 const base=performance.now();for(let i=0;i<5;i++)await db.prepare("SELECT 1").all();
 console.log("\n"+rows.filter(r=>r.scans.length).length+" of "+rows.length+" hot queries contain a full-table scan; "+rows.filter(r=>!r.scans.length&&r.idxScans?.length).length+" more walk a whole index.");
 console.log("Round-trip floor of this harness (SELECT 1): "+((performance.now()-base)/5).toFixed(0)+" ms. Subtract it from the times above.");
 if(arg("json",""))await writeFile(arg("json",""),JSON.stringify(rows,null,1));
}
await mf.dispose();
process.exit(0);
