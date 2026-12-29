import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFile, readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
const EXTRA={roll_no:"21CS1001",city:"Greater Noida",state:"Uttar Pradesh",pincode:"201310",address:"B-12, Sector Alpha, Greater Noida",college_address:"Plot 2, Knowledge Park III, Greater Noida",father_name:"Ramesh Kumar",mother_name:"Sunita Devi",alt_phone:"9123456780",leetcode_id:"leet_user",codechef_id:"chef_user",dob:"2004-05-17",gender:"male",graduation_year:"2028",career_goal:"Software developer",heard_from:"Friend or senior"};
const O="https://site.test",root="dist/server";
const owner={"oai-authenticated-user-id":"test-owner","oai-authenticated-user-email":"owner@example.invalid"};
const sha=async s=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))].map(b=>b.toString(16).padStart(2,"0")).join("");

test("batch system: auto-open, completed lock, late admission, transfer, waitlist offers, cancel refunds, clone, attendance rule",async()=>{
 const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
 const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid"}});
 const req=(path,headers={},opts={})=>scopedFetch(mf,O+path,{redirect:"manual",...opts,headers:{...headers,...opts.headers}});
 const html=async(path,headers={})=>(await(await req(path,headers)).text()).replaceAll("<!-- -->","");
 const loc=r=>r.headers.get("location")||"";
 const form=(path,fields,headers={})=>req(path,headers,{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded",origin:O},body:new URLSearchParams(fields)});
 const act=async(fields)=>{const r=await form("/admin/batches/action",fields,owner);assert.equal(r.status,303);const q=new URL(loc(r),O).searchParams;return {ok:q.get("ok")==="1",msg:q.get("msg")||""};};
 const portalCookie=r=>r.headers.getSetCookie().find(x=>x.startsWith("__Host-scs-active-portal="))?.split(";")[0];
 const appCookie=r=>r.headers.getSetCookie().find(x=>x.startsWith("scs_application="))?.split(";")[0];
 try{
  const db=await mf.getD1Database("DB");
  for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
  const extras=async(slug="dbms",batch="dds-2612-01")=>JSON.parse((await db.prepare("SELECT value FROM admin_settings WHERE key=?").bind("batch-plus:"+slug+":"+batch).first())?.value??"{}");
  const setFlags=v=>db.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,'x') ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(v)).run();
  const B="dds-2612-01";

  // A saved "soon" batch with a schedule and a seat limit.
  await db.prepare("INSERT INTO course_settings(slug,batch,status,schedule,mode) VALUES('dbms',?,'soon','Starts 15 December 2030 at 6:00 PM IST','Online')").bind(B).run();
  await db.prepare("INSERT INTO batch_rules(slug,batch,application_limit,closes_at,payment_paused,fee_paise,form_fields,form_version) VALUES('dbms',?,5,'',0,NULL,'[]',0)").bind(B).run();

  // Only an administrator reaches the page and the action endpoint.
  assert.notEqual((await req("/admin/batches")).status,200);
  assert.equal((await form("/admin/batches/action",{op:"settings",slug:"dbms",batch:B})).status,403);
  const page=await html("/admin/batches?course=dbms",owner);
  assert.match(page,/All batches/);assert.match(page,/Settings and automation/);

  // 1. Not open yet; the opening time passes; admission opens by itself.
  assert.doesNotMatch(await html("/courses/dbms"),/Start application/);
  const saved=await act({op:"settings",slug:"dbms",batch:B,opensAt:"2020-01-01T10:00",minStudents:"2",attendanceMin:"75"});
  assert.equal(saved.ok,true,saved.msg);
  const x=await extras();assert.equal(x.minStudents,2);assert.equal(x.attendanceMin,75);
  assert.equal((await act({op:"settings",slug:"dbms",batch:B,opensAt:"",minStudents:"0",attendanceMin:""})).ok,false,"bad minimum refused");
  await act({op:"settings",slug:"dbms",batch:B,opensAt:"2020-01-01T10:00",minStudents:"2",attendanceMin:"75"});
  assert.match(await html("/courses/dbms"),/Start application/);
  assert.equal((await db.prepare("SELECT status FROM course_settings WHERE slug='dbms'").first()).status,"open");

  // A student with a finished profile.
  const su=await form("/student/auth/signup",{full_name:"Late Student",email:"late@glbajaj.invalid",username:"late.student",password:"Tq8$wLp3!zN7x",return_to:"/student"});
  const session=portalCookie(su);assert.ok(session);
  const pf=new FormData();for(const [k,v] of Object.entries({role:"student",consent:"yes",privacy_version:"2026-12-02",next:"/student",college_type:"glbajaj",college_pick:"__glbajaj",programme:"B.Tech — CSE (Artificial Intelligence)",academic_year:"3",phone:"+91 9811111111"}))pf.set(k,v);
  for(const [k,v] of Object.entries(EXTRA))if(!pf.has(k))pf.set(k,v);
  const nat=new Request(O+"/profile/complete/save",{method:"POST",headers:{origin:O,cookie:session},body:pf});
  assert.equal((await req("/profile/complete/save",{},{method:"POST",headers:Object.fromEntries(nat.headers),body:await nat.arrayBuffer()})).status,303);
  const applyFields=extra=>({slug:"dbms",batch:B,detailed:"yes",name:"Late Student",email:"late@glbajaj.invalid",phone:"+91 9811111111",college:"GL Bajaj Institute of Technology",programme:"B.Tech — CSE (Artificial Intelligence)",year:"3",consent:"yes",privacy_version:"2026-12-02",...extra});

  // 2. Deadline passes: a plain application is refused.
  await db.prepare("UPDATE batch_rules SET closes_at='2020-02-01T00:00:00.000Z' WHERE slug='dbms'").run();
  const refused=await form("/forms/apply",applyFields({}),{cookie:session});
  assert.doesNotMatch(loc(refused),/^\/apply\/billing/);
  assert.doesNotMatch(await html("/apply?course=dbms",{cookie:session}),/name="late"/);

  // 3. Late admission: the pass route works, and a pass with a known secret lets exactly this student in once.
  assert.equal((await act({op:"pass",slug:"dbms",batch:B,email:"late@glbajaj.invalid"})).ok,true);
  assert.equal((await extras()).passes.length,1);
  assert.equal((await act({op:"pass",slug:"dbms",batch:B,email:"not-an-email"})).ok,false);
  const token="a".repeat(64);
  await db.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES(?,?,'x') ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind("batch-plus:dbms:"+B,JSON.stringify({...await extras(),passes:[{h:await sha(token),email:"late@glbajaj.invalid",exp:new Date(Date.now()+86400000).toISOString()}]})).run();
  assert.match(await html("/apply?course=dbms&late="+token,{cookie:session}),/name="late"/);
  assert.doesNotMatch(await html("/apply?course=dbms&late="+"b".repeat(64),{cookie:session}),/name="late"/,"wrong secret");
  const admitted=await form("/forms/apply",applyFields({late:token}),{cookie:session});
  assert.match(loc(admitted),/^\/apply\/billing\?ref=SCS-/);
  const appId=new URL(loc(admitted),O).searchParams.get("ref");
  const after=await extras();assert.ok(after.lateApps.includes(appId));assert.equal(after.passes[0].app,appId);
  const billing=await html(loc(admitted),{cookie:session+"; "+appCookie(admitted)});
  assert.doesNotMatch(billing,/closed, so payment is no longer accepted/,"late admitted student can still pay");
  // The pass is spent.
  assert.doesNotMatch(await html("/apply?course=dbms&late="+token,{cookie:session}),/name="late"/);

  // 4. Transfer to another batch of the same course.
  assert.equal((await act({op:"transfer",slug:"dbms",batch:B,application:appId,target:"nope-batch",reason:"test"})).ok,false);
  await db.prepare("INSERT INTO batch_archive(slug,batch,schedule,mode,status) VALUES('dbms','dds-2611-01','Starts 1 November 2030 at 6:00 PM IST','Online','closed')").run();
  assert.equal((await act({op:"transfer",slug:"dbms",batch:B,application:appId,target:"dds-2611-01",reason:""})).ok,false,"reason needed");
  const moved=await act({op:"transfer",slug:"dbms",batch:B,application:appId,target:"dds-2611-01",reason:"Student asked"});
  assert.equal(moved.ok,true,moved.msg);
  assert.equal((await db.prepare("SELECT batch FROM applications WHERE id=?").bind(appId).first()).batch,"dds-2611-01");
  await db.prepare("UPDATE applications SET batch=? WHERE id=?").bind(B,appId).run();

  // 5. Waitlist: first in line only, one offer per free seat.
  await db.prepare("UPDATE batch_rules SET closes_at='',application_limit=2 WHERE slug='dbms'").run();
  await db.prepare("UPDATE course_settings SET status='open' WHERE slug='dbms'").run();
  for(const [i,n] of ["first","second","third"].entries())await db.prepare("INSERT INTO course_waitlist(id,slug,batch,email,name,status,created_at) VALUES(?,?,?,?,?,'waiting',?)").bind("w"+i,"dbms",B,n+"@wait.invalid",n,"2026-12-0"+(i+1)+"T00:00:00.000Z").run();
  const rolled=await act({op:"waitlist",slug:"dbms",batch:B});assert.equal(rolled.ok,true,rolled.msg);
  const st=(await db.prepare("SELECT id,status FROM course_waitlist ORDER BY id").all()).results.map(r=>r.status);
  assert.deepEqual(st,["notified","waiting","waiting"],"one free seat, first person only");
  await act({op:"waitlist",slug:"dbms",batch:B});
  assert.deepEqual((await db.prepare("SELECT status FROM course_waitlist ORDER BY id").all()).results.map(r=>r.status),["notified","waiting","waiting"],"offer still active, no second offer");
  await db.prepare("UPDATE course_waitlist SET notified_at='2020-01-01T00:00:00.000Z' WHERE id='w0'").run();
  await act({op:"waitlist",slug:"dbms",batch:B});
  assert.deepEqual((await db.prepare("SELECT status FROM course_waitlist ORDER BY id").all()).results.map(r=>r.status),["expired","notified","waiting"],"expired offer passes to the next person");

  // 6. Attendance rule for the certificate (75 percent of 5 days).
  await db.prepare("UPDATE applications SET review_state='accepted',class_access=1,payment_state='paid',payment_id='pay_attend12345',amount=50000 WHERE id=?").bind(appId).run();
  await db.prepare("INSERT INTO learning_records(application_id,attendance,score,result) VALUES(?,?,90,'passed')").bind(appId,JSON.stringify([1,2])).run();
  await form("/forms/admin/control/certificate",{slug:"dbms",id:appId,operation:"issue"},owner);
  assert.equal((await db.prepare("SELECT certificate_id FROM learning_records WHERE application_id=?").bind(appId).first()).certificate_id,null,"2 of 5 days: no certificate");
  await db.prepare("UPDATE learning_records SET attendance=? WHERE application_id=?").bind(JSON.stringify([1,2,3,4]),appId).run();
  await form("/forms/admin/control/certificate",{slug:"dbms",id:appId,operation:"issue"},owner);
  assert.ok((await db.prepare("SELECT certificate_id FROM learning_records WHERE application_id=?").bind(appId).first()).certificate_id,"4 of 5 days: certificate issued");

  // 7. Minimum students alert is shown close to the deadline.
  await db.prepare("UPDATE batch_rules SET closes_at=? WHERE slug='dbms'").bind(new Date(Date.now()+86400000).toISOString()).run();
  await db.prepare("UPDATE applications SET review_state='submitted',class_access=0 WHERE id=?").bind(appId).run();
  assert.match(await html("/admin/batches",owner),/Needs a decision/);
  await db.prepare("UPDATE applications SET review_state='accepted',class_access=1 WHERE id=?").bind(appId).run();
  await db.prepare("UPDATE batch_rules SET closes_at='' WHERE slug='dbms'").run();

  // 8. Completed locks the batch; reopening needs a reason.
  assert.equal((await act({op:"complete",slug:"dbms",batch:B})).ok,true);
  assert.equal((await db.prepare("SELECT status FROM course_settings WHERE slug='dbms'").first()).status,"closed");
  assert.ok((await extras()).completedAt);
  assert.equal((await act({op:"settings",slug:"dbms",batch:B,opensAt:"",minStudents:"",attendanceMin:""})).ok,false,"locked");
  assert.equal((await act({op:"complete",slug:"dbms",batch:B})).ok,false,"already completed");
  assert.equal((await act({op:"reopen",slug:"dbms",batch:B,reason:""})).ok,false);
  assert.equal((await act({op:"reopen",slug:"dbms",batch:B,reason:"Fix marks"})).ok,true);
  assert.equal((await extras()).completedAt,undefined);

  // 9. Cancelling a batch queues refunds for paid students (approval is still needed).
  await setFlags({batch_postpone_cancel:true,refund_flow:true});
  const cancel=await form("/admin/batch-ops/lifecycle",{key:crypto.randomUUID(),action:"cancel",slug:"dbms",batch:B,reason:"Not enough students",newStart:"",message:""},owner);
  assert.equal(cancel.status,303);assert.match(loc(cancel),/status=applied/);
  assert.ok((await extras()).cancelledAt,"batch marked cancelled");
  const refund=await db.prepare("SELECT application_id,amount,status FROM payment_refunds WHERE application_id=?").bind(appId).first();
  assert.ok(refund,"refund queued");assert.equal(refund.amount,50000);assert.equal(refund.status,"requested");

  // 10. Clone: closed batch becomes the base of the next one.
  const clone=await act({op:"clone",slug:"dbms",batch:B,start:"2031-03-01T10:00",opensAt:"2099-12-01T10:00",closesAt:"2099-12-31T10:00",limit:"7"});
  assert.equal(clone.ok,true,clone.msg);
  const next=await db.prepare("SELECT batch,status,schedule FROM course_settings WHERE slug='dbms'").first();
  assert.notEqual(next.batch,B);assert.equal(next.status,"soon");assert.match(next.schedule,/2031/);
  assert.equal((await db.prepare("SELECT application_limit FROM batch_rules WHERE slug='dbms' AND batch=?").bind(next.batch).first()).application_limit,7);
  const carried=await extras("dbms",next.batch);assert.equal(carried.minStudents,2);assert.equal(carried.attendanceMin,75);assert.equal(carried.cancelledAt,undefined);
 }finally{await mf.dispose();}
});
