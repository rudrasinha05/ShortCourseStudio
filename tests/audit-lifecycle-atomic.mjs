// Area P/F5 closure: batch postpone/cancel (flag batch_postpone_cancel) must not leave a claim row without its effects.
// Failure injection uses SQLite triggers in the test database that abort one kind of write while a switch row is set.
import test from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
import {seedFixtureCourses} from "./helpers/seed-courses.mjs";

const O="https://site.test",root="dist/server";
const owner={"oai-authenticated-user-id":"test-owner","oai-authenticated-user-email":"owner@example.invalid"};
const slug="python-for-data-analytics",batch="batch-1";
const ref=n=>"SCS-"+n.toString(16).toUpperCase().padStart(20,"0");

test("batch postpone/cancel: claim and effects are consistent and a failed request can be repeated",async()=>{
 const modules=["index.js",...(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")].map(f=>({type:"ESModule",path:root+"/"+f}));
 const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid"}});
 const post=(path,data)=>scopedFetch(mf,O+path,{method:"POST",headers:{...owner,"content-type":"application/x-www-form-urlencoded",origin:O},body:new URLSearchParams(data).toString(),redirect:"manual"});
 try{
  const db=await mf.getD1Database("DB");
  for(const f of (await readdir("drizzle")).filter(p=>p.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
  await seedFixtureCourses(db);
  const now=new Date().toISOString();
  const one=(sql,...b)=>db.prepare(sql).bind(...b).first();
  const count=async(sql,...b)=>(await one(sql,...b)).n;
  await db.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,?)").bind(JSON.stringify({batch_postpone_cancel:true,refund_flow:true}),now).run();
  await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,?,?,?,?)").bind(slug,batch,"open","Starts 26 November 2030 at 8:00 PM IST","Online").run();
  const app=(n,email,state,student)=>db.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,payment_state,payment_id,class_access,student_user_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(ref(n),"h",slug,batch,"Person "+n,email,"Test Institute",now,250000,"accepted",state,state==="paid"?"pay_atomic1234"+n:null,1,student).run();
  await app(1,"a1@example.invalid","paid","student:s1");
  await app(2,"a2@example.invalid","pending","student:s2");
  await app(3,"a3@example.invalid","paid","student:s3");
  // Switch: a trigger aborts one kind of write while admin_settings 'inject' holds that name.
  const armed=n=>`(SELECT value FROM admin_settings WHERE key='inject')='${n}'`;
  await db.prepare(`CREATE TRIGGER inject_core BEFORE INSERT ON batch_lifecycle_events WHEN ${armed("core")} BEGIN SELECT RAISE(ABORT,'injected core failure'); END`).run();
  await db.prepare(`CREATE TRIGGER inject_notify BEFORE INSERT ON student_notifications WHEN NEW.kind='batch' AND ${armed("notify")} BEGIN SELECT RAISE(ABORT,'injected notice failure'); END`).run();
  await db.prepare(`CREATE TRIGGER inject_refund BEFORE INSERT ON payment_refunds WHEN ${armed("refund")} BEGIN SELECT RAISE(ABORT,'injected refund failure'); END`).run();
  await db.prepare(`CREATE TRIGGER inject_done BEFORE INSERT ON admin_audit WHEN NEW.action='batch change completed' AND ${armed("done")} BEGIN SELECT RAISE(ABORT,'injected completion failure'); END`).run();
  const inject=v=>db.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES('inject',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(v,now).run();
  const attempt=async(data)=>{try{const r=await post("/admin/batch-ops/lifecycle",data);return {status:r.status,location:r.headers.get("location")||""};}catch(e){return {status:0,location:"",error:String(e)};}};
  const applied=r=>r.status===303&&/status=applied/.test(r.location);
  const schedule=async()=>(await one("SELECT schedule s FROM course_settings WHERE slug=?",slug)).s;
  const state=async()=>({
   schedule:await schedule(),status:(await one("SELECT status s FROM course_settings WHERE slug=?",slug)).s,
   events:await count("SELECT COUNT(*) n FROM batch_lifecycle_events"),
   notices:await count("SELECT COUNT(*) n FROM student_notifications WHERE kind='batch'"),
   refunds:await count("SELECT COUNT(*) n FROM payment_refunds"),
   audit:await count("SELECT COUNT(*) n FROM admin_audit WHERE action IN ('postpone batch','cancel batch')"),
   done:await count("SELECT COUNT(*) n FROM admin_audit WHERE action='batch change completed'"),
  });

  // ---- postpone: failure inside the core transaction leaves nothing behind ----
  const before=await state();
  const pk=crypto.randomUUID();
  const postpone={key:pk,action:"postpone",slug,batch,reason:"Venue not ready",newStart:"2030-12-10T10:00",message:""};
  await inject("core");
  const f1=await attempt(postpone);
  assert.ok(!applied(f1),"injected core failure is not reported as applied");
  assert.deepEqual(await state(),before,"core failure: no claim, no schedule change, no audit row (one transaction)");
  // ---- the same request repeated after the fault is gone applies once ----
  await inject("");
  assert.ok(applied(await attempt(postpone)));
  let s=await state();
  assert.match(s.schedule,/10 December 2030 at 10:00 AM IST/);
  assert.deepEqual({events:s.events,notices:s.notices,audit:s.audit,done:s.done},{events:1,notices:3,audit:1,done:1});
  assert.match((await attempt(postpone)).location,/status=duplicate/,"completed change repeated = duplicate");
  assert.deepEqual(await state(),s,"duplicate changes nothing");

  // ---- postpone: notices fail after the schedule moved; repeating the same key finishes without duplicating ----
  const pk2=crypto.randomUUID();
  const postpone2={...postpone,key:pk2,newStart:"2030-12-20T10:00"};
  await inject("notify");
  const f2=await attempt(postpone2);
  assert.ok(!applied(f2));
  s=await state();
  assert.match(s.schedule,/20 December 2030/,"core part committed");
  assert.equal(await count("SELECT COUNT(*) n FROM batch_lifecycle_events WHERE id=?",pk2),1,"claim exists");
  assert.equal(await count("SELECT COUNT(*) n FROM admin_audit WHERE action='batch change completed' AND next=?",pk2),0,"no completion marker: the request is recognisably unfinished");
  await inject("");
  const r2=await attempt(postpone2);
  assert.ok(applied(r2),"same key repeated finishes the change: "+r2.location);
  s=await state();
  assert.equal(await count("SELECT COUNT(*) n FROM student_notifications WHERE kind='batch' AND id LIKE ?","lifecycle:"+pk2+":%"),3,"each linked student has exactly one notice");
  assert.equal(await count("SELECT COUNT(*) n FROM admin_audit WHERE action='postpone batch' AND next LIKE '%20 December%'"),1,"the audit row is not duplicated");
  assert.equal(await count("SELECT COUNT(*) n FROM batch_lifecycle_events WHERE id=?",pk2),1);
  assert.match((await attempt(postpone2)).location,/status=duplicate/);
  assert.deepEqual(await state(),s);

  // ---- cancel: refund queue fails after notices and status; repeat completes it exactly once ----
  const ck=crypto.randomUUID();
  const cancel={key:ck,action:"cancel",slug,batch,reason:"Too few seats",newStart:"",message:""};
  await inject("refund");
  const f3=await attempt(cancel);
  assert.ok(!applied(f3));
  s=await state();
  assert.equal(s.status,"closed");assert.equal(s.refunds,0,"refund queue not written yet");
  assert.equal(await count("SELECT COUNT(*) n FROM student_notifications WHERE kind='batch' AND id LIKE ?","lifecycle:"+ck+":%"),3);
  await inject("done");
  assert.ok(!applied(await attempt(cancel)),"failure of the last step is also retryable");
  assert.equal(await count("SELECT COUNT(*) n FROM payment_refunds"),2,"the refund requests written before the failure are kept");
  await inject("");
  assert.ok(applied(await attempt(cancel)));
  s=await state();
  assert.equal(s.refunds,2,"one refund request per paid student, not duplicated by the retries");
  assert.equal(await count("SELECT COUNT(*) n FROM student_notifications WHERE kind='batch' AND id LIKE ?","lifecycle:"+ck+":%"),3,"no duplicate notices");
  assert.equal(await count("SELECT COUNT(*) n FROM admin_audit WHERE action='refund review needed'"),2);
  assert.equal(await count("SELECT COUNT(*) n FROM admin_audit WHERE action='cancel batch'"),1);
  assert.equal(await count("SELECT COUNT(*) n FROM admin_audit WHERE action='batch change completed' AND next=?",ck),1);
  const extras=JSON.parse((await one("SELECT value v FROM admin_settings WHERE key=?","batch-plus:"+slug+":"+batch)).v);
  assert.ok(extras.cancelledAt,"batch marked cancelled");
  assert.match((await attempt(cancel)).location,/status=duplicate/);
  assert.equal((await state()).refunds,2);
  assert.equal(await count("SELECT COUNT(*) n FROM applications WHERE slug=?",slug),3,"applications untouched");
  assert.equal((await one("SELECT payment_state p FROM applications WHERE id=?",ref(1))).p,"paid","payment state untouched");

  // ---- a key cannot be reused for a different change ----
  const other=await attempt({...cancel,action:"postpone",newStart:"2031-01-10T10:00"});
  assert.ok(!applied(other)&&!/status=duplicate/.test(other.location),"key bound to one change");
  console.log("PASS: lifecycle core is one transaction; unfinished changes are resumed by repeating the same key; notices, audit rows and refund requests are never duplicated");
 }finally{await mf.dispose();}
});
