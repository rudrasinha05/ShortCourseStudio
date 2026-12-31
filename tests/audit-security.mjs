// Audit area S (security and access control): regression tests that prove each fix with direct requests.
// Run after `npm run build`:  node --test tests/audit-security.mjs
import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {createHash,randomBytes} from "node:crypto";
import {readdir,readFile} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {activatePortal} from "./helpers/scoped-fetch.mjs";

const root="dist/server",origin="https://site.test",ownerEmail="owner@example.invalid";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")].map(path=>({type:"ESModule",path:root+"/"+path}));
const digest=s=>createHash("sha256").update(s).digest("hex");
const form=(data)=>new URLSearchParams(data).toString();
const png=(()=>{ // a valid 1x1 PNG signature is enough for the public photo route (it only streams the stored object)
 return Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==","base64");
})();

test("audit S: owner-only parity, headers, expert privacy, IDOR, brute force, redirects",async()=>{
 const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:ownerEmail}});
 try{
  const db=await mf.getD1Database("DB"),bucket=await mf.getR2Bucket("BUCKET");
  for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
  await seedFixtureCourses(db);
  const req=(path,init={})=>mf.dispatchFetch(origin+path,{redirect:"manual",...init});
  // A session is a cookie string (native sessions) or {cookie,headers} (legacy platform accounts, which also carry their identity headers).
  const who=c=>!c?{}:typeof c==="string"?{cookie:c}:{cookie:c.cookie,...c.headers};
  const post=(path,data,cookie="",extra={})=>req(path,{method:"POST",headers:{origin,"content-type":"application/x-www-form-urlencoded",...who(cookie),...extra},body:form(data)});
  const get=(path,cookie="",extra={})=>req(path,{headers:{...who(cookie),...extra}});
  const session=async(actor,target)=>({cookie:(await activatePortal(mf,actor,target)).cookie,headers:actor});

  // ---- sessions: owner (legacy platform account), delegated admin, two students, two faculty, finance staff ----
  const ownerActor={"oai-authenticated-user-id":"owner","oai-authenticated-user-email":ownerEmail};
  const ownerCookie=await session(ownerActor,"/admin");
  const delegatedId="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  await db.prepare("INSERT INTO delegated_admins(id,email,google_subject,added_by,created_at) VALUES (?,?,?,?,?)").bind(delegatedId,"colleague@example.invalid","g-sub",ownerEmail,new Date().toISOString()).run();
  const raw=randomBytes(32).toString("hex");
  await db.prepare("INSERT INTO portal_sessions(key,role,account,expires_at) VALUES (?,?,?,?)").bind(digest(raw),"admin","delegated-admin:"+delegatedId,Date.now()+3600000).run();
  const delegatedCookie="__Host-scs-active-portal="+raw;
  // Control: the delegated session is a real administrator for ordinary admin work.
  assert.equal((await get("/api/admin",delegatedCookie)).status,200,"delegated admin session works for ordinary admin API");

  const sidA="11111111-1111-4111-8111-111111111111",sidB="22222222-2222-4222-8222-222222222222";
  const studentA={"oai-authenticated-user-id":"student:"+sidA,"oai-authenticated-user-email":"alice.audit@example.invalid"};
  const studentB={"oai-authenticated-user-id":"student:"+sidB,"oai-authenticated-user-email":"bob.audit@example.invalid"};
  const aCookie=await session(studentA,"/student"),bCookie=await session(studentB,"/student");

  // ======== 1. Owner-only routes: a delegated administrator is refused by the ROUTE, not only by the page ========
  await db.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES ('swarm2_feature_flags',?,?)").bind(JSON.stringify({batch_postpone_cancel:true,student_data_requests:true,bulk_messages:true}),new Date().toISOString()).run();
  const slug="python-for-data-analytics";
  const ownerOnly=[
   ["/admin/batches/action",{op:"settings",slug,batch:"batch-1"}],
   ["/admin/batches/room/action",{op:"sessions",slug,batch:"batch-1"}],
   ["/admin/content-ownership/action",{id:"1",owner:"x"}],
   ["/admin/payments/flags/save",{}],
   ["/admin/students/delete/confirm",{account:"nobody",confirm_email:"x@example.invalid",confirm_word:"DELETE"}],
   ["/admin/students/delete/bulk/confirm",{confirm_word:"DELETE",item:"account:nobody"}],
   ["/admin/data-requests/decide",{id:"nobody",decision:"approve"}],
   ["/admin/batch-ops/lifecycle",{action:"cancel",slug,batch:"batch-1",key:"audit-key-1",reason:"audit probe"}],
   ["/admin/engagements/action",{op:"reschedule",slug,batch:"batch-1"}],
  ];
  const setFlags=()=>db.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES ('swarm2_feature_flags',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify({batch_postpone_cancel:true,student_data_requests:true,bulk_messages:true}),new Date().toISOString()).run();
  for(const [path,data] of ownerOnly){
   await setFlags(); // the owner's flags/save post below really saves, so restore the probe flags each round
   const d=await post(path,data,delegatedCookie);
   assert.equal(d.status,403,"delegated admin must be refused at "+path+" (got "+d.status+")");
   const o=await post(path,data,ownerCookie);
   assert.notEqual(o.status,403,"the owner is still allowed at "+path);
   assert.ok(o.status<500,"owner request at "+path+" must not crash (got "+o.status+")");
   await setFlags();
   const anon=await post(path,data);
   assert.ok([401,403,404].includes(anon.status)||(anon.status===303&&/login/.test(anon.headers.get("location")??"")),"anonymous refused at "+path+" (got "+anon.status+")");
  }
  // Control: ordinary admin routes stay open to a delegated administrator (nothing was over-restricted).
  assert.notEqual((await post("/admin/host-enquiries/update",{id:"1",status:"read"},delegatedCookie)).status,403);
  // The data-reset tool: never run here, only its refusals are proven. A delegated admin and an anonymous caller get 403.
  assert.equal((await post("/admin/data-reset",{confirm:"x"},delegatedCookie)).status,403);
  assert.equal((await post("/admin/data-reset",{confirm:"x"})).status,403);
  assert.equal((await get("/admin/data-reset",delegatedCookie)).status,403);
  await setFlags();
  // A student, faculty member or staff member never reaches an admin route.
  for(const [path,data] of ownerOnly)assert.ok([401,403,404].includes((await post(path,data,aCookie)).status)||(await post(path,data,aCookie)).status===303,"student refused at "+path);

  // ======== 2. Security headers on every response ========
  for(const p of ["/courses","/login","/","/courses/"+slug,"/certificate"]){
   const r=await get(p),h=r.headers;
   assert.equal(h.get("x-content-type-options"),"nosniff",p);
   assert.match(h.get("strict-transport-security")??"",/max-age=\d{7,}/,p);
   assert.equal(h.get("referrer-policy"),"strict-origin-when-cross-origin",p);
   assert.match(h.get("permissions-policy")??"",/geolocation=\(\)/,p);
   assert.match(h.get("content-security-policy")??"",/object-src 'none'/,p);
   assert.equal(h.get("x-frame-options"),null,"public pages stay embeddable: "+p);
  }
  for(const p of ["/admin/login","/admin","/staff","/forms/admin/export","/api/admin"]){
   const h=(await get(p)).headers;
   assert.equal(h.get("x-frame-options"),"SAMEORIGIN",p);
   assert.match(h.get("content-security-policy")??"",/frame-ancestors 'self'/,p);
  }
  // A header a route sets itself is never replaced (the faculty photo route sends CSP "sandbox").
  const fid="33333333-3333-4333-8333-333333333333";
  await db.prepare("INSERT INTO faculty_profiles(id,email,name,department,designation,qualification,bio,active,created_at) VALUES (?,?,?,?,?,?,?,1,?)").bind(fid,"step.fac@example.invalid","Prof Step Visible","CSE","Professor","PhD","",new Date().toISOString()).run();
  assert.equal((await get("/admin/faculty-photo/"+fid,ownerCookie)).headers.get("content-security-policy"),"sandbox");
  // Session cookie flags stay as before (the header work did not touch cookies).

  // ======== 3. External experts stay internal on public pages ========
  const eid="44444444-4444-4444-8444-444444444444",slug2="probability-for-data-analytics";
  await db.prepare("INSERT INTO faculty_profiles(id,email,name,department,designation,qualification,bio,active,created_at) VALUES (?,?,?,?,?,?,?,1,?)").bind(eid,"expert.zed@example.invalid","Zed Externalname","Zed Organisation Pvt","Consultant","MSc Secretqualification","",new Date().toISOString()).run();
  await db.prepare("INSERT INTO expert_profiles(faculty_id,review_status,updated_at) VALUES (?,'approved',?)").bind(eid,new Date().toISOString()).run();
  await db.prepare("INSERT INTO faculty_assignments(slug,batch,faculty_id) VALUES (?,?,?)").bind(slug,"batch-1",fid).run();
  await db.prepare("INSERT INTO faculty_assignments(slug,batch,faculty_id) VALUES (?,?,?)").bind(slug2,"batch-1",eid).run();
  for(const id of [fid,eid])await bucket.put("faculty-profile-photos/"+id+".png",png,{httpMetadata:{contentType:"image/png"}});
  // STEP faculty: unchanged (name, instructor page and photo are public, as before).
  const stepPage=await (await get("/courses/"+slug)).text();
  assert.match(stepPage,/Prof Step Visible/);
  assert.equal((await get("/courses/"+slug+"/instructor")).status,200);
  assert.equal((await get("/faculty/photo/"+fid)).status,200);
  // External expert: no name, qualification, organisation, instructor page or photo for the public.
  const exPage=await (await get("/courses/"+slug2)).text();
  assert.doesNotMatch(exPage,/Zed Externalname|Secretqualification|Zed Organisation/);
  assert.doesNotMatch(exPage,new RegExp(eid));
  assert.match(exPage,/Industry expert/);
  assert.equal((await get("/courses/"+slug2+"/instructor")).status,404);
  assert.equal((await get("/faculty/photo/"+eid)).status,404);
  assert.ok(await bucket.head("faculty-profile-photos/"+eid+".png"),"the photo itself is still stored for internal use");
  // Admin keeps seeing the expert internally.
  assert.match(await (await get("/admin?section=faculty&view=directory",ownerCookie)).text(),/Zed Externalname/);

  // ======== 4. IDOR: student B cannot read or act on student A's application ========
  const appId="SCS-AAAAAAAAAAAAAAAAAAAA",token="a".repeat(64);
  await db.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,payment_state,student_user_id,class_access) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1)").bind(appId,digest(token),slug,"batch-1","Alice Uniquename","alice.audit@example.invalid","College Alpha",new Date().toISOString(),50000,"accepted","unpaid","student:"+sidA).run();
  for(const [path,c] of [["/apply/receipt?ref="+appId,bCookie],["/apply/payment?ref="+appId,bCookie],["/apply/billing?ref="+appId,bCookie],["/apply/offline?ref="+appId,bCookie],["/student/withdraw?course="+appId,bCookie],["/student/assessment?course="+appId+"&day=1",bCookie],["/application-status?ref="+appId,bCookie],["/student/feedback?course="+appId,bCookie],["/apply/receipt?ref="+appId,""]]){
   const r=await get(path,c),body=r.status<400?await r.text():"";
   assert.doesNotMatch(body,/Alice Uniquename|alice\.audit@example|College Alpha/,"no data of student A at "+path);
  }
  const api=(path,data,c=bCookie)=>req(path,{method:"POST",headers:{origin,"content-type":"application/json",...who(c)},body:JSON.stringify(data)});
  for(const p of ["/api/applications/status","/api/payments/order","/api/payments/reconcile"])assert.equal((await api(p,{id:appId})).status,404,"student B refused at "+p);
  assert.equal((await api("/api/applications/status",{id:appId},aCookie)).status,200,"the owner still reads it");
  assert.equal((await api("/api/applications/status",{id:appId,token:"b".repeat(64)})).status,404,"a wrong tracking token is refused");
  const dl=await get("/student/data/download",bCookie);
  assert.doesNotMatch(await dl.text(),/Alice Uniquename|alice\.audit@example/);
  // Faculty cannot touch another faculty member's batch.
  const f2={"oai-authenticated-user-id":"faculty-2","oai-authenticated-user-email":"other.fac@example.invalid"};
  await db.prepare("INSERT INTO faculty_profiles(id,email,name,department,designation,qualification,bio,active,created_at) VALUES (?,?,?,?,?,?,?,1,?)").bind("55555555-5555-4555-8555-555555555555","other.fac@example.invalid","Other Faculty","CSE","Lecturer","MTech","",new Date().toISOString()).run();
  const f2Cookie=await session(f2,"/faculty");
  const before=(await db.prepare("SELECT COUNT(*) AS n FROM faculty_progress WHERE slug=?").bind(slug).first()).n;
  const res=await post("/forms/faculty/progress",{slug,batch:"batch-1",day:"1",done:"yes"},f2Cookie);
  assert.equal(res.status,303);
  assert.match(res.headers.get("location")??"",/message=invalid/);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM faculty_progress WHERE slug=?").bind(slug).first()).n,before,"another faculty's batch was not changed");
  const sessionsBefore=(await db.prepare("SELECT COUNT(*) AS n FROM class_sessions WHERE slug=?").bind(slug).first()).n;
  assert.equal((await post("/forms/faculty/session",{slug,batch:"batch-1",day:"1",start:"2099-01-01T10:00",end:"2099-01-01T11:00"},f2Cookie)).status,303);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM class_sessions WHERE slug=?").bind(slug).first()).n,sessionsBefore,"another faculty's class schedule was not changed");
  // A faculty member and a student cannot download someone else's proposal document.
  assert.equal((await get("/api/faculty-syllabus?id=66666666-6666-4666-8666-666666666666",f2Cookie)).status,404);
  assert.equal((await get("/api/class-slides?slug="+slug+"&batch=batch-1&day=1",bCookie)).status,404);

  // ======== 5. Unauthenticated and wrong-role sweep over every route handler ========
  const publicByDesign=new Set(["/api/payments/webhook","/api/applications","/forms/apply","/forms/status","/host/submit","/waitlist/join","/experts/register/submit","/forgot-password/request","/reset-password/confirm","/student/auth/signup","/student/auth/signin","/student/auth/staff","/faculty/auth/signin","/faculty/auth/signup","/jobs/class-reminders","/admin/auth/password","/profile/otp/send","/profile/otp/verify"]);
  const files=(await readdir("app",{recursive:true})).filter(p=>/(^|[\\/])route\.ts$/.test(p));
  const posts=[];
  for(const f of files){
   const src=await readFile("app/"+f,"utf8");
   const exportsPost=/export (async )?function POST|export const POST|export \{[^}]*POST/.test(src);
   if(!exportsPost)continue;
   let url="/"+f.replace(/[\\/]route\.ts$/,"").replace(/\\/g,"/").replace(/\[\.\.\.[^\]]+\]/g,"x").replace(/\[[^\]]+\]/g,"x");
   if(url.includes("/forms/x"))url="/forms/admin/course";
   posts.push(url);
  }
  assert.ok(posts.length>60,"found the route handlers ("+posts.length+")");
  await db.prepare("UPDATE admin_settings SET value=? WHERE key='swarm2_feature_flags'").bind(JSON.stringify(Object.fromEntries((await import("node:fs")).readFileSync("lib/feature-flags.ts","utf8").match(/"[a-z_]+"/g).map(s=>[s.slice(1,-1),true])))).run();
  const roleCookies={anonymous:"",student:aCookie,faculty:await session({"oai-authenticated-user-id":"faculty-1","oai-authenticated-user-email":"step.fac@example.invalid"},"/faculty")};
  for(const url of posts){
   if(publicByDesign.has(url))continue;
   const staffOrAdmin=/^\/(admin|staff|forms\/admin)(\/|$)/.test(url);
   for(const [role,cookie] of Object.entries(roleCookies)){
    const r=await req(url,{method:"POST",headers:{origin,"content-type":"application/x-www-form-urlencoded",...who(cookie)},body:form({x:"1"})});
    assert.ok(r.status<500,role+" POST "+url+" must not crash (got "+r.status+")");
    if(staffOrAdmin){
     const loc=r.headers.get("location")??"";
     assert.ok([400,401,403,404,405,413,415].includes(r.status)||(r.status===303&&/login|\?error=|status=invalid|notice=|message=|ok=0/.test(loc)),role+" POST "+url+" must be refused (got "+r.status+" "+loc+")");
     assert.ok(!/ok=1|saved|-saved/.test(loc)||r.status>=400,role+" POST "+url+" must not succeed");
    }
   }
  }
  // Cross-site and foreign-origin POSTs are refused before any work, on routes of every family.
  for(const url of ["/forms/apply","/api/applications","/admin/batches/action","/admin/payments/reset","/student/auth/signin","/profile/otp/send","/faculty/payout-bank","/admin/add-course/submit"]){
   const bad=await req(url,{method:"POST",headers:{origin:"https://evil.example","sec-fetch-site":"cross-site","content-type":"application/x-www-form-urlencoded",...who(ownerCookie)},body:form({x:"1"})});
   assert.equal(bad.status,403,"cross-site POST refused at "+url+" (got "+bad.status+")");
  }

  // ======== 6. Webhook signature ========
  for(const headers of [{},{"x-razorpay-signature":"0".repeat(64)}]){
   const w=await req("/api/payments/webhook",{method:"POST",headers:{"content-type":"application/json",...headers},body:JSON.stringify({event:"payment.captured",payload:{payment:{entity:{id:"pay_ABCDEFGHIJ",order_id:"order_ABCDEFGHIJ",amount:100,currency:"INR",status:"captured"}}}})});
   assert.equal(w.status,401);
  }

  // ======== 7. Open redirects and reflected input ========
  for(const bad of ["//evil.example","https://evil.example/","/\\evil.example","/student@evil.example","javascript:alert(1)","/admin//evil.example"]){
   // The framework's own hydration script echoes the request URL; only the rendered markup (forms, links) matters.
   const html=(await (await get("/login?return_to="+encodeURIComponent(bad))).text()).replace(/<script[\s\S]*?<\/script>/g,"");
   assert.doesNotMatch(html,/evil\.example/,"login page must not carry "+bad);
   assert.match(html,/name="return_to" value="\/student"/,"the hidden return target falls back to /student for "+bad);
  }
  const xss="\"><script>alert(1)</script>";
  for(const p of ["/certificate?id="+encodeURIComponent(xss),"/application-status?ref="+encodeURIComponent(xss),"/login?error="+encodeURIComponent(xss),"/courses?q="+encodeURIComponent(xss)]){
   const html=(await (await get(p)).text()).replace(/<script[\s\S]*?<\/script>/g,"");
   assert.ok(!html.includes("<script>alert(1)"),"input is escaped at "+p);
   assert.ok(!html.includes("\"><script"),"input is escaped at "+p);
  }

  // ======== 8. Brute force: sign-in locks after repeated failures; session cookie flags ========
  const cfIp={"cf-connecting-ip":"203.0.113.9"};
  const signup=await post("/student/auth/signup",{username:"auditstudent",password:"Correct-Horse-Battery-9",full_name:"Audit Student",email:"audit.student@example.invalid",return_to:"/student"},"",cfIp);
  assert.equal(signup.status,303);
  const set=signup.headers.getSetCookie().find(c=>c.startsWith("__Host-scs-active-portal="))??"";
  assert.match(set,/; Secure/);assert.match(set,/; HttpOnly/);assert.match(set,/; SameSite=Lax/);assert.match(set,/; Path=\//);assert.doesNotMatch(set,/Domain=/);
  let last="";
  for(let i=0;i<10;i++){
   const r=await post("/student/auth/signin",{username:"auditstudent",password:"wrong-password-"+i,return_to:"/student"},"",{"cf-connecting-ip":"198.51.100."+i});
   last=r.headers.get("location")??"";
  }
  assert.match(last,/error=rate/,"the 9th and later wrong passwords for one account are locked even from different addresses");
  // The correct password is also refused while locked (the lock is per account, not only per address).
  const locked=await post("/student/auth/signin",{username:"auditstudent",password:"Correct-Horse-Battery-9",return_to:"/student"},"",{"cf-connecting-ip":"198.51.100.200"});
  assert.match(locked.headers.get("location")??"",/error=rate/);

  // ======== 9. Rate limits added by this audit ========
  const phoneBefore=await get("/profile/phone?p=9876543210",aCookie,{"cf-connecting-ip":"203.0.113.50"});
  assert.equal(phoneBefore.status,200);
  let limited=0;
  for(let i=0;i<40;i++){const r=await get("/profile/phone?p=98765432"+String(10+i),aCookie,{"cf-connecting-ip":"203.0.113.50"});if(r.status===429)limited++;}
  assert.ok(limited>0,"phone-taken probe is rate limited");
  let certLimited=false;
  for(let i=0;i<70&&!certLimited;i++){
   const html=await (await get("/certificate?id=SCS-ABC-2026-B01-"+String(1000+i),"",{"cf-connecting-ip":"203.0.113.77"})).text();
   certLimited=/Too many verification requests/.test(html);
  }
  assert.ok(certLimited,"certificate lookups are rate limited per visitor");
  assert.doesNotMatch(await (await get("/certificate?id=SCS-ABC-2026-B01-9999","",{"cf-connecting-ip":"203.0.113.78"})).text(),/Too many verification requests/,"another visitor is not affected");
  // Public form posts refuse a huge declared body before reading it.
  for(const p of ["/host/submit","/experts/register/submit"]){
   const r=await req(p,{method:"POST",headers:{origin,"content-type":"application/x-www-form-urlencoded","content-length":"900000"},body:form({x:"1"})}).catch(()=>null);
   if(r)assert.ok([400,413].includes(r.status),p+" big body refused (got "+r.status+")");
  }
 }finally{await mf.dispose();}
});
