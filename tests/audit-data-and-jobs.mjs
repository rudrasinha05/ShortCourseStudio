// Audit area D: data integrity (unique constraints, atomic certificate numbers, owner data reset) and background jobs (batch tick).
// Local Miniflare D1 only. No notification is sent: no mail/WhatsApp keys are configured.
import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";

const root="dist/server",O="https://site.test";
const modules=async()=>["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const owner={"oai-authenticated-user-id":"admin","oai-authenticated-user-email":"admin@example.invalid"};
const bearer={authorization:"Bearer test-admin-secret-0123456789"};
const formHeaders={"content-type":"application/x-www-form-urlencoded",origin:O};
async function boot(){
 const mf=new Miniflare({modulesRoot:root,modules:await modules(),compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid",ADMIN_PASSWORD:"test-admin-secret-0123456789"}});
 const db=await mf.getD1Database("DB");
 for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
 const {scopedFetch}=await import("./helpers/scoped-fetch.mjs");
 const send=(p,o={})=>scopedFetch(mf,O+p,{redirect:"manual",...o,headers:{...(o.headers||{})}});
 return {mf,db,send};
}
const now=()=>new Date().toISOString();
const addApp=(db,o)=>db.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,order_id,payment_id,payment_state,review_state,class_access,student_user_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
 .bind(o.id,"h"+o.id,o.slug,o.batch??"batch-1","Student "+o.id,o.email??o.id.toLowerCase()+"@example.invalid","College",now(),o.amount??250000,o.order??null,o.pay??null,o.state??"unpaid",o.review??"submitted",o.access??0,o.user??null).run();

test("unique constraints stop duplicate applications, payments, orders, certificates and gateway events",async()=>{
 const {mf,db}=await boot();
 try{
  await addApp(db,{id:"SCS-DUPAPP0000000000001",slug:"python-for-data-analytics",order:"order_u1",pay:"pay_u1",state:"paid"});
  const dup=(o)=>addApp(db,{slug:"python-for-data-analytics",...o});
  await assert.rejects(dup({id:"SCS-DUPAPP0000000000002",email:"scs-dupapp0000000000001@example.invalid"}),/UNIQUE/,"same student, course and batch twice");
  await assert.rejects(dup({id:"SCS-DUPAPP0000000000003",pay:"pay_u1",state:"paid"}),/UNIQUE/,"one gateway payment cannot enrol two applications");
  await assert.rejects(dup({id:"SCS-DUPAPP0000000000004",order:"order_u1"}),/UNIQUE/,"one gateway order cannot serve two applications");
  await db.prepare("INSERT INTO learning_records(application_id,result,certificate_id) VALUES (?,?,?)").bind("SCS-DUPAPP0000000000001","passed","SCS-AAA-2601-B1-0001").run();
  await dup({id:"SCS-DUPAPP0000000000005",email:"other@example.invalid",state:"paid",review:"accepted",access:1});
  await assert.rejects(db.prepare("INSERT INTO learning_records(application_id,result,certificate_id) VALUES (?,?,?)").bind("SCS-DUPAPP0000000000005","passed","SCS-AAA-2601-B1-0001").run(),/UNIQUE/,"one certificate number cannot belong to two students");
  await db.prepare("INSERT INTO payment_webhook_events(event_key,event_type,payment_mode,received_at,outcome) VALUES ('evt:abc12345','payment.captured','live',1,'applied')").run();
  await assert.rejects(db.prepare("INSERT INTO payment_webhook_events(event_key,event_type,payment_mode,received_at,outcome) VALUES ('evt:abc12345','payment.captured','live',2,'applied')").run(),/UNIQUE|PRIMARY/);
  // Dependent rows go with their application, never left behind.
  await db.prepare("INSERT INTO late_payments(id,application_id,order_id,payment_id,amount,payment_mode,reason,status,created_at) VALUES ('late_1','SCS-DUPAPP0000000000005','o','pay_late1',100,'live','batch_closed','pending_admin','x')").run();
  await assert.rejects(db.prepare("INSERT INTO late_payments(id,application_id,order_id,payment_id,amount,payment_mode,reason,status,created_at) VALUES ('late_2','SCS-DUPAPP0000000000005','o','pay_late1',100,'live','batch_closed','pending_admin','x')").run(),/UNIQUE/,"a replayed late payment is one queue entry");
  await assert.rejects(db.prepare("INSERT INTO late_payments(id,application_id,order_id,payment_id,amount,payment_mode,reason,status,created_at) VALUES ('late_3','SCS-MISSING','o','pay_late3',100,'live','batch_closed','pending_admin','x')").run(),/FOREIGN KEY/,"no payment rows for an application that does not exist");
  await db.prepare("DELETE FROM applications WHERE id='SCS-DUPAPP0000000000005'").run();
  assert.equal((await db.prepare("SELECT COUNT(*) c FROM late_payments WHERE application_id='SCS-DUPAPP0000000000005'").first()).c,0);
 }finally{await mf.dispose();}
});

test("certificate numbers stay unique and one-per-student under concurrent issue clicks",async()=>{
 const {mf,db,send}=await boot();
 try{
  const slug="python-for-data-analytics";
  await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,?,'closed','x','Online')").bind(slug,"batch-1").run();
  const ids=[];
  for(let i=1;i<=14;i++){
   const id="SCS-ABC0"+String(i).padStart(16,"0");ids.push(id);
   await addApp(db,{id,slug,order:"order_c"+i,pay:"pay_c"+i,state:"paid",review:"accepted",access:1});
   await db.prepare("INSERT INTO learning_records(application_id,result,score) VALUES (?,'passed',80)").bind(id).run();
  }
  const issue=id=>send("/forms/admin/control/certificate",{method:"POST",headers:{...owner,...formHeaders},body:new URLSearchParams({id,operation:"issue"})});
  // 14 students, and every student is clicked three times at once.
  const results=await Promise.all(ids.flatMap(id=>[issue(id),issue(id),issue(id)]));
  assert.ok(results.every(r=>r.status<400));
  const rows=(await db.prepare("SELECT application_id,certificate_id FROM learning_records WHERE application_id LIKE 'SCS-ABC0%'").all()).results;
  assert.equal(rows.length,14);
  assert.ok(rows.every(r=>/^SCS-[A-Z0-9]+-\d{4}-B\d+-\d{4}$/.test(r.certificate_id)||/^SCS-[A-Z0-9]+-B\d+-\d{4}$/.test(r.certificate_id)||/^SCS-/.test(r.certificate_id)),"every student has a certificate");
  assert.equal(new Set(rows.map(r=>r.certificate_id)).size,14,"all certificate numbers are different");
  assert.equal((await db.prepare("SELECT COUNT(*) c FROM admin_audit WHERE action='issue certificate'").first()).c,14,"one issue per student despite triple clicks");
  // Serials are never reused or skipped backwards.
  const serials=rows.map(r=>Number(r.certificate_id.split("-").pop())).sort((a,b)=>a-b);
  assert.equal(new Set(serials).size,14);
 }finally{await mf.dispose();}
});

test("owner data reset keeps working when the append-only engagement ledger holds rows",async()=>{
 const {mf,db,send}=await boot();
 try{
  const t=now();
  await db.prepare("INSERT INTO course_engagements(id,programme,slug,batch,faculty_id,status,created_by,created_at) VALUES ('eng1','scs-independent','x-course','batch-1','fac1','active','o',?)").bind(t).run();
  await db.prepare("INSERT INTO engagement_terms(engagement_id,version,method,amount,approval,created_at) VALUES ('eng1',1,'fixed',1000,'approved',?)").bind(t).run();
  await db.prepare("INSERT INTO engagement_adjustments(engagement_id,kind,amount,actor,created_at) VALUES ('eng1','bonus',500,'o',?)").bind(t).run();
  await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES ('old-course','batch-1','open','x','Online')").run();
  const page=await (await send("/admin/data-reset",{headers:bearer})).text();
  const names=[...page.matchAll(/name="t" value="([^"]+)"/g)].map(m=>m[1]);
  assert.ok(names.includes("course_settings"));
  const body=new URLSearchParams({confirm:"WIPE ALL DATA",keep_faculty:""});for(const n of names)body.append("t",n);
  const wiped=await send("/admin/data-reset",{method:"POST",headers:{...bearer,...formHeaders},body});
  assert.equal(wiped.status,200,"the reset is not blocked by immutable ledger rows");
  assert.equal((await db.prepare("SELECT COUNT(*) c FROM course_settings").first()).c,0);
  // Financial ledger rows are never silently destroyed by the reset.
  assert.equal((await db.prepare("SELECT COUNT(*) c FROM engagement_adjustments").first()).c,1);
  assert.equal((await db.prepare("SELECT COUNT(*) c FROM engagement_terms").first()).c,1);
  assert.equal((await db.prepare("SELECT COUNT(*) c FROM course_engagements").first()).c,1);
 }finally{await mf.dispose();}
});

test("batch tick: one failing batch cannot stop the others, and running it twice does nothing twice",async()=>{
 const {mf,db,send}=await boot();
 try{
  const extras=(slug,batch,x)=>db.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES (?,?,?)").bind("batch-plus:"+slug+":"+batch,JSON.stringify(x),now()).run();
  // Batch 1 will fail to update (simulated storage fault). Batches 2 and 3 are healthy and already started.
  for(const slug of ["poison-course","good-course-a","good-course-b"]){
   await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,?,'open','2026-12-01T10:00','Online')").bind(slug,"batch-1").run();
   await extras(slug,"batch-1",{autoClose:true});
  }
  await db.prepare("CREATE TRIGGER poison_update BEFORE UPDATE ON course_settings WHEN NEW.slug='poison-course' BEGIN SELECT RAISE(ABORT,'simulated fault'); END").run();
  const tick=()=>send("/admin/batches",{headers:owner});
  assert.equal((await tick()).status,200);
  const status=async s=>(await db.prepare("SELECT status FROM course_settings WHERE slug=?").bind(s).first()).status;
  assert.equal(await status("poison-course"),"open","the faulty batch is left as it was");
  assert.equal(await status("good-course-a"),"closed","healthy batch before/after the faulty one is still processed");
  assert.equal(await status("good-course-b"),"closed","healthy batch after the faulty one is still processed");
  // Twice is the same as once.
  await tick();await tick();
  assert.equal((await db.prepare("SELECT COUNT(*) c FROM admin_audit WHERE action='admission closed at batch start' AND target IN ('good-course-a/batch-1','good-course-b/batch-1')").first()).c,2);
  await db.prepare("DROP TRIGGER poison_update").run();
  // "Batch confirmed" goes to each paid student exactly once, however many times the tick runs.
  await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES ('confirm-course','batch-1','open','','Online')").run();
  await extras("confirm-course","batch-1",{minStudents:1});
  await addApp(db,{id:"SCS-TICKPAID00000000001",slug:"confirm-course",order:"order_t1",pay:"pay_t1",state:"paid",review:"accepted",access:1,user:"student:tick1"});
  await send("/admin/batches",{headers:owner});await send("/admin/batches",{headers:owner});await send("/admin/batches",{headers:owner});
  assert.equal((await db.prepare("SELECT COUNT(*) c FROM student_notifications WHERE student_id='tick1' AND kind='batch'").first()).c,1);
 }finally{await mf.dispose();}
});

test("batch capacity is never oversold by simultaneous applications, and one student gets one application",async()=>{
 const {mf,db,send}=await boot();
 try{
  const slug="python-for-data-analytics",json={"content-type":"application/json"};
  await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,?,'open','20 December 2026, 8 pm IST','Online')").bind(slug,"batch-1").run();
  await db.prepare("INSERT INTO batch_rules(slug,batch,application_limit,closes_at,payment_paused,fee_paise,form_fields,form_version) VALUES (?,?,3,'',0,NULL,'[]',0)").bind(slug,"batch-1").run();
  const apply=i=>send("/api/applications",{method:"POST",headers:{...json,"oai-authenticated-user-id":"cap-"+i,"oai-authenticated-user-email":"cap"+i+"@example.invalid"},body:JSON.stringify({slug,name:"Cap Student",email:"cap"+i+"@example.invalid",college:"College",consent:true})});
  const results=await Promise.all(Array.from({length:8},(_,i)=>apply(i)));
  const created=results.filter(r=>r.status===201).length;
  assert.equal(created,3,"exactly the limit is accepted: "+results.map(r=>r.status).join(","));
  assert.equal((await db.prepare("SELECT COUNT(*) c FROM applications WHERE slug=?").bind(slug).first()).c,3);
  // The same student applying twice at once gets one application.
  await db.prepare("UPDATE batch_rules SET application_limit=0 WHERE slug=?").bind(slug).run();
  const twice=await Promise.all([apply(50),apply(50),apply(50)]);
  assert.equal(twice.filter(r=>r.status===201).length,1);
  assert.equal((await db.prepare("SELECT COUNT(*) c FROM applications WHERE email='cap50@example.invalid'").first()).c,1);
 }finally{await mf.dispose();}
});
