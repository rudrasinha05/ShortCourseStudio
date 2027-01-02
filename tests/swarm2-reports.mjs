import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import assert from "node:assert/strict";
import {createHash,randomBytes,randomUUID} from "node:crypto";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {activatePortal} from "./helpers/scoped-fetch.mjs";

const root="dist/server",origin="https://site.test";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")]
 .map(path=>({type:"ESModule",path:root+"/"+path}));
const ownerEmail="owner@example.invalid",apiSecret="synthetic-admin-api-secret";
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],
 bindings:{SITE_ADMIN_EMAIL:ownerEmail,ADMIN_PASSWORD:apiSecret,FACULTY_PAYOUT_ENCRYPTION_KEY:randomBytes(32).toString("hex")}});
const actor=(id,email)=>({"oai-authenticated-user-id":id,"oai-authenticated-user-email":email});
const req=(path,headers={},body)=>mf.dispatchFetch(origin+path,{method:body?"POST":"GET",redirect:"manual",
 headers:body?{origin,"content-type":"application/x-www-form-urlencoded",...headers}:headers,body:body?new URLSearchParams(body):undefined});
const digest=t=>createHash("sha256").update(t).digest("hex");
const loc=r=>r.headers.get("location");
const DAY="2026-03-10",IN_DAY="2026-03-10T05:00:00.000Z",LAST_MS_BEFORE="2026-03-09T18:29:59.999Z",FIRST_MS="2026-03-09T18:30:00.000Z";

try{
 const d=await mf.getD1Database("DB");
 for(const f of (await readdir("drizzle")).filter(f=>f.endsWith(".sql")).sort())
  for(const sql of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(sql.trim())await d.prepare(sql.trim()).run();
 await seedFixtureCourses(d);
 const setFlags=(obj)=>d.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(obj),new Date().toISOString()).run();
 const ownerIdentity=actor("site-owner",ownerEmail);
 const owner={...ownerIdentity,cookie:(await activatePortal(mf,ownerIdentity,"/admin")).cookie};
 const staffIdent=actor("staff-reports","reports.staff@example.invalid"),financeIdent=actor("finance-staff","fin.staff@example.invalid"),admIdent=actor("admissions","adm.staff@example.invalid");
 const staffFor=async(i)=>({...i,cookie:(await activatePortal(mf,i,"/staff")).cookie});
 const staffReports=await staffFor(staffIdent),staffFinance=await staffFor(financeIdent),staffAdm=await staffFor(admIdent);
 const now=new Date().toISOString();
 for(const [e,r] of [["reports.staff@example.invalid","reports"],["fin.staff@example.invalid","finance"],["adm.staff@example.invalid","admissions"]])
  await d.prepare("INSERT INTO admin_staff(email,role,active,updated_at) VALUES(?,?,1,?)").bind(e,r,now).run();

 async function nativeFaculty(email){
  const id=randomUUID(),raw=randomBytes(32).toString("hex");
  await d.prepare("INSERT INTO faculty_accounts (id,username,email,first_name,last_name,verified_at,created_at) VALUES (?,?,?,?,?,?,?)").bind(id,"u_"+id,email,"Sample","Faculty",Date.now(),Date.now()).run();
  await d.prepare("INSERT INTO faculty_auth_sessions(key,account_id,expires_at) VALUES (?,?,?)").bind(digest(raw),id,Date.now()+3600000).run();
  return {cookie:"__Host-scs-faculty="+raw};
 }
 const facA=randomUUID(),facB=randomUUID();
 await d.batch([
  d.prepare("INSERT INTO faculty_profiles (id,email,name,department,designation,created_at) VALUES (?,?,'Teacher Alpha','Computing','Instructor',?)").bind(facA,"alpha@example.invalid",now),
  d.prepare("INSERT INTO faculty_profiles (id,email,name,department,designation,created_at) VALUES (?,?,'Teacher Beta','Computing','Instructor',?)").bind(facB,"beta@example.invalid",now),
 ]);
 const alpha=await nativeFaculty("alpha@example.invalid"),beta=await nativeFaculty("beta@example.invalid");

 const app=(id,slug,batch,email,o={})=>d.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,payment_state,payment_id,review_state,class_access) VALUES(?,?,?,?,'Sample Student',?,'Sample College',?,?,?,?,?,?)")
  .bind(id,"h"+id,slug,batch,email,o.at??IN_DAY,o.amount??10000,o.state??"paid",o.pay??null,o.review??"accepted",o.access??1);

 // ---- Reconciliation seed ----
 await d.batch([
  app("A1","rc","b1","a1@example.invalid",{amount:150000,pay:"pay_1"}),
  app("A2","rc","b1","a2@example.invalid",{amount:99900,pay:"=cmd|calc"}),
  app("A3","rc","b1","a3@example.invalid",{pay:"+sum(1)"}),
  app("A4","rc","b1","a4@example.invalid",{pay:"-2+3"}),
  app("A5","rc","b1","a5@example.invalid",{pay:"@evil"}),
  app("A6","rc","b1","a6@example.invalid",{amount:50000,pay:"offline:REF1",at:"2026-03-01T05:00:00.000Z"}),
  app("A7","rc","b1","a7@example.invalid",{state:"refunded",pay:"pay_7"}),
  app("A8","rc","b1","a8@example.invalid",{amount:20000,pay:null}),
  app("A9","rc","b1","a9@example.invalid",{pay:"pay_9",at:LAST_MS_BEFORE}),
  app("A10","rc","b1","a10@example.invalid",{pay:"pay_10",at:FIRST_MS,amount:1}),
  d.prepare("INSERT INTO admin_audit(actor,action,target,created_at) VALUES('owner','record verified offline payment','A6',?)").bind(IN_DAY),
  d.prepare("INSERT INTO payment_refunds(id,application_id,payment_id,amount,status,requested_by,created_at,updated_at) VALUES('r1','A1','pay_1',150000,'processed','owner',?,?)").bind(IN_DAY,IN_DAY),
  d.prepare("INSERT INTO payment_refunds(id,application_id,payment_id,amount,status,requested_by,created_at,updated_at) VALUES('r2','A3','pay_3',777,'requested','owner',?,?)").bind(IN_DAY,IN_DAY),
  d.prepare("INSERT INTO late_payments(id,application_id,payment_id,amount,payment_mode,reason,created_at) VALUES('l1','A2','pay_late',99900,'test','batch full',?)").bind(IN_DAY),
 ]);
 // A10 sits at the first millisecond of the IST day, A9 one millisecond before it.
 // Expected: captured A1,A2,A3,A4,A5,A8,A10 = 7; amount 150000+99900+30000+20000+1.
 const expect={captured_count:7,captured_paise:299901,offline_count:1,offline_paise:50000,refund_count:1,refund_paise:150000,mismatch_count:4};

 // ---- Flags OFF: nothing exists ----
 assert.equal((await req("/admin/reports",owner)).status,404);
 assert.equal((await req("/faculty/payout-statement",alpha)).status,404);
 assert.equal((await req("/admin/reports/reconciliation?date="+DAY,owner)).status,404);
 assert.equal((await req("/admin/reports/reconciliation",owner,{date:DAY})).status,404);
 assert.equal((await req("/admin/reports/statements",owner,{intent:"issue"})).status,404);
 assert.equal((await req("/admin/reports/checklist",owner,{slug:"rc",batch:"b1",key:"final_review"})).status,404);
 assert.ok(!(await (await req("/admin",owner)).text()).includes("/admin/reports"));
 assert.ok(!(await (await req("/faculty?view=income",alpha)).text()).includes("payout-statement"));
 await setFlags({reports_insights:true});

 // ---- Access ----
 assert.equal((await req("/admin/reports/reconciliation?date="+DAY)).status,403);
 assert.equal((await req("/admin/reports/reconciliation?date="+DAY,alpha)).status,403);
 assert.equal((await req("/staff/reports/reconciliation?date="+DAY,staffAdm)).status,403);
 assert.equal((await req("/staff/reports/reconciliation?date="+DAY,staffReports)).status,200);
 assert.equal((await req("/staff/reports/reconciliation?date="+DAY,staffFinance)).status,200);
 assert.equal((await req("/admin/reports/reconciliation?date=bad",owner)).status,400);
 assert.equal((await req("/admin/reports/reconciliation?date=2026-02-30",owner)).status,400);
 assert.ok([403,405].includes((await req("/staff/reports/reconciliation",staffReports,{date:DAY})).status));
 assert.notEqual((await req("/admin/reports/reconciliation",staffReports,{date:DAY})).status,303);
 assert.equal((await req("/admin/reports/reconciliation",{...owner,origin:"https://different.test"},{date:DAY})).status,403);
 assert.equal((await d.prepare("SELECT COUNT(*) AS n FROM daily_reconciliation_reports").first()).n,0);

 // ---- Reconciliation to the paisa ----
 const csvRes=await req("/admin/reports/reconciliation?date="+DAY,owner);
 assert.equal(csvRes.status,200);
 assert.match(csvRes.headers.get("content-type"),/text\/csv/);
 assert.match(csvRes.headers.get("cache-control"),/no-store/);
 const csv=await csvRes.text();
 const line=k=>csv.split("\r\n").find(l=>l.includes(',"total","'+k+'"'));
 assert.match(line("captured"),/"2999\.01","7"/);
 assert.match(line("offline"),/"500\.00","1"/);
 assert.match(line("refunds"),/"1500\.00","1"/);
 assert.match(line("mismatches"),/,"4",/);
 // Formula prefixes are neutralised in every cell.
 for(const v of ["=cmd|calc","+sum(1)","-2+3","@evil"])assert.ok(csv.includes('"\''+v+'"'),"escaped "+v);
 assert.ok(!csv.includes("A9")&&!csv.includes("pay_9"),"previous IST day excluded");
 assert.ok(csv.includes("pay_10"),"first millisecond of the IST day included");
 // Snapshot save is audited and idempotent.
 assert.match(loc(await req("/admin/reports/reconciliation",owner,{date:DAY})),/recon-saved/);
 assert.match(loc(await req("/admin/reports/reconciliation",owner,{date:DAY})),/recon-saved/);
 const saved=await d.prepare("SELECT * FROM daily_reconciliation_reports").all();
 assert.equal(saved.results.length,1);
 for(const [k,v] of Object.entries(expect))assert.equal(saved.results[0][k],v,k);
 assert.ok((await d.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE action='save daily reconciliation report'").first()).n>=2);
 const page=await req("/admin/reports?date="+DAY,owner);
 assert.equal(page.status,200);
 const html=await page.text();
 assert.match(html,/Daily reconciliation/);
 assert.doesNotMatch(html,/Instructor payout statements/);
 assert.match(await (await req("/admin",owner)).text(),/\/admin\/reports/);

 // ---- Funnel and checklist ----
 await d.batch([
  app("F1","fun","b1","f1@example.invalid",{}),app("F2","fun","b1","f2@example.invalid",{}),
  app("F3","fun","b1","f3@example.invalid",{state:"unpaid",review:"submitted",access:0}),app("F4","fun","b1","f4@example.invalid",{state:"waived"}),
  d.prepare("INSERT INTO learning_records(application_id,attendance,score,result,certificate_id) VALUES('F1','[1,2]',80,'passed','CERT-AAAAAAAAAAAAAAAAAAAAAAAA')"),
  d.prepare("INSERT INTO learning_records(application_id,attendance,score,result) VALUES('F2','[1]',20,'not_passed')"),
  d.prepare("INSERT INTO faculty_assignments(slug,batch,faculty_id,earned,paid) VALUES('fun','b1',?,100000,60000)").bind(facA),
 ]);
 const funnelHtml=await (await req("/admin/reports",owner)).text();
 const rowFor=(slug)=>{const m=new RegExp("<tr><td>"+slug+"</td><td>b1</td>((?:<td class=\"num\">\\d+</td>){6})").exec(funnelHtml);return m&&[...m[1].matchAll(/>(\d+)</g)].map(x=>Number(x[1]));};
 assert.deepEqual(rowFor("fun"),[4,3,3,2,1,1]);
 assert.deepEqual(rowFor("rc"),[10,10,9,0,0,0]);
 const checkHtml=async()=>await (await req("/admin/reports?slug=fun&batch=b1",owner)).text();
 let c=await checkHtml();
 assert.match(c,/0 of 5 class days/);assert.match(c,/2 of 3 enrolled students have a result/);assert.match(c,/1 of 1 passed students have a certificate/);assert.match(c,/1 of 1 instructor payouts still open/);
 assert.match(c,/Not complete/);
 await d.batch([
  d.prepare("INSERT INTO learning_records(application_id,attendance,result) VALUES('F4','[]','not_passed')"),
  d.prepare("UPDATE faculty_assignments SET paid=earned WHERE slug='fun'"),
  ...[1,2,3,4,5].map(n=>d.prepare("INSERT INTO faculty_progress(slug,batch,day,completed_at) VALUES('fun','b1',?,?)").bind(n,now)),
  d.prepare("INSERT INTO assessments(slug,batch,day,title,questions,updated_at) VALUES('fun','b1',1,'T','[]',1)"),
  d.prepare("INSERT INTO assessment_attempts(application_id,slug,batch,day,answers,correct,total,score_percent,submitted_at) VALUES('F1','fun','b1',1,'[]',1,1,100,1)"),
 ]);
 c=await checkHtml();
 assert.match(c,/5 of 5 class days/);assert.match(c,/3 of 3 enrolled students/);assert.match(c,/0 of 1 instructor payouts still open/);assert.match(c,/1 of 1 tests/);
 assert.match(c,/Not complete/,"final review still open");
 assert.ok(!/checklist-saved/.test(loc(await req("/admin/reports/checklist",staffReports,{slug:"fun",batch:"b1",key:"final_review"}))??""));
 assert.match(loc(await req("/admin/reports/checklist",owner,{slug:"fun",batch:"b1",key:"final_review"})),/checklist-saved/);
 assert.match(await checkHtml(),/Complete/);
 assert.doesNotMatch(await checkHtml(),/Not complete/);
 assert.match(loc(await req("/admin/reports/checklist",owner,{slug:"nope",batch:"b1",key:"final_review"})),/checklist-invalid/);
 assert.match(loc(await req("/admin/reports/checklist",owner,{slug:"fun",batch:"b1",key:"bogus"})),/checklist-invalid/);
 assert.ok((await d.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE action LIKE 'batch checklist%'").first()).n>=1);

 // ---- Payout statements ----
 await d.batch([
  d.prepare("UPDATE faculty_assignments SET earned=200000,paid=123457 WHERE slug='fun'"),
  d.prepare("INSERT INTO faculty_assignments(slug,batch,faculty_id,earned,paid) VALUES('tax','b2',?,200000,123457)").bind(facB),
  d.prepare("INSERT INTO faculty_assignments(slug,batch,faculty_id,earned,paid) VALUES('zero','b3',?,5000,0)").bind(facB),
 ]);
 const issue=(o,a,p)=>req("/admin/reports/statements",o,{intent:"issue",assignment:a,...(p===undefined?{}:{tds_percent:p})});
 const asgA=facA+"|fun|b1",asgB=facB+"|tax|b2";
 assert.equal((await issue(owner,asgA)).status,404,"payout flag still off");
 await setFlags({reports_insights:true,payout_tds_statements:true});
 assert.ok(!/statement-/.test(loc(await issue(staffFinance,asgA))??""));
 assert.equal((await issue(alpha,asgA)).status,403);
 assert.equal((await issue({},asgA)).status,403);
 assert.match(loc(await issue(owner,asgA,"abc")),/statement-invalid/);
 assert.match(loc(await issue(owner,asgA,"31")),/statement-invalid/);
 assert.match(loc(await issue(owner,facB+"|zero|b3")),/statement-nothing/);
 assert.match(loc(await issue(owner,facA+"|fun|nothere")),/statement-invalid/);
 assert.equal((await d.prepare("SELECT COUNT(*) AS n FROM faculty_payout_statements").first()).n,0);
 // Double submit, including a race, makes one statement.
 const both=await Promise.all([issue(owner,asgA),issue(owner,asgA)]);
 assert.ok(both.every(r=>r.status===303));
 assert.match(loc(await issue(owner,asgA)),/statement-nothing/);
 let rows=(await d.prepare("SELECT * FROM faculty_payout_statements").all()).results;
 assert.equal(rows.length,1);
 assert.equal(rows[0].gross_paise,123457);assert.equal(rows[0].tds_bps,1000);assert.equal(rows[0].tds_paise,12346);assert.equal(rows[0].net_paise,111111);
 assert.equal(rows[0].gross_paise-rows[0].tds_paise,rows[0].net_paise);
 assert.equal(rows[0].status,"draft");
 assert.equal((await d.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE action='issue faculty payout statement'").first()).n,1);
 assert.match(loc(await issue(owner,asgB,"7.5")),/statement-issued/);
 const bRow=(await d.prepare("SELECT * FROM faculty_payout_statements WHERE faculty_id=?").bind(facB).first());
 assert.equal(bRow.tds_bps,750);assert.equal(bRow.tds_paise,9259);assert.equal(bRow.net_paise,123457-9259);
 // Drafts are hidden from faculty.
 assert.doesNotMatch(await (await req("/faculty/payout-statement",alpha)).text(),new RegExp(rows[0].reference));
 assert.equal((await req("/admin/reports/statements",alpha,{intent:"approve",id:rows[0].id})).status,403);
 assert.ok(!/statement-/.test(loc(await req("/admin/reports/statements",staffFinance,{intent:"approve",id:rows[0].id}))??""));
 assert.match(loc(await req("/admin/reports/statements",owner,{intent:"approve",id:"bad"})),/statement-invalid/);
 assert.match(loc(await req("/admin/reports/statements",owner,{intent:"approve",id:rows[0].id})),/statement-approved/);
 assert.match(loc(await req("/admin/reports/statements",owner,{intent:"approve",id:rows[0].id})),/statement-invalid/);
 assert.equal((await d.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE action='approve faculty payout statement'").first()).n,1);
 // Faculty A sees only their own approved statement; B's stays hidden even after approval.
 await req("/admin/reports/statements",owner,{intent:"approve",id:bRow.id});
 const aHtml=await (await req("/faculty/payout-statement",alpha)).text();
 assert.match(aHtml,new RegExp(rows[0].reference));assert.match(aHtml,/1234\.57/);assert.match(aHtml,/123\.46/);assert.match(aHtml,/1111\.11/);
 assert.ok(!aHtml.includes(bRow.reference)&&!aHtml.includes("92.59"));
 const bHtml=await (await req("/faculty/payout-statement",beta)).text();
 assert.match(bHtml,new RegExp(bRow.reference));assert.ok(!bHtml.includes(rows[0].reference));
 assert.doesNotMatch(await (await req("/faculty/payout-statement")).text(),new RegExp(rows[0].reference));
 assert.doesNotMatch(await (await req("/faculty/payout-statement",owner)).text(),new RegExp(rows[0].reference));
 assert.match(await (await req("/faculty?view=income",alpha)).text(),/payout-statement/);
 // Admin page lists statements for the admin, never for staff, and never shows bank data.
 const adminHtml=await (await req("/admin/reports",owner)).text();
 assert.match(adminHtml,/Instructor payout statements/);assert.match(adminHtml,new RegExp(rows[0].reference));
 assert.doesNotMatch(adminHtml,/account number|IFSC|encrypted_details/i);
 assert.equal((await d.prepare("SELECT COUNT(*) AS n FROM faculty_payout_accounts").first()).n,0);
 // More paid later: a new statement covers only the new amount.
 await d.prepare("UPDATE faculty_assignments SET paid=150000 WHERE slug='fun'").run();
 assert.match(loc(await issue(owner,asgA)),/statement-issued/);
 const later=(await d.prepare("SELECT * FROM faculty_payout_statements WHERE faculty_id=? AND id<>?").bind(facA,rows[0].id).first());
 assert.equal(later.gross_paise,150000-123457);

 // ---- Staff can view the report page content only if allowed role ----
 const sp=await req("/staff/reports?date="+DAY,staffReports),spHtml=await sp.text();
 assert.equal(sp.status,200);assert.match(spHtml,/Daily reconciliation/);assert.doesNotMatch(spHtml,/Save snapshot|Sign off|Instructor payout statements|Approve/);
 assert.match(await (await req("/staff/reports",staffFinance)).text(),/Daily reconciliation/);
 assert.doesNotMatch(await (await req("/staff/reports",staffAdm)).text(),/Daily reconciliation/);
 assert.doesNotMatch(await (await req("/staff/reports")).text(),/Daily reconciliation/);
 console.log("swarm2-reports: all checks passed");
}finally{await mf.dispose();}
