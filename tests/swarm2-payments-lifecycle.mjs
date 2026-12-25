import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
// Swarm 2 G1: payment lifecycle behind feature flags (seat hold, late payment, refund approvals, chargebacks).
// Miniflare + D1 only. Synthetic keys, mocked gateway, no network, no real money.
import test from "node:test";
import assert from "node:assert/strict";
import {createHash,createHmac} from "node:crypto";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare,createFetchMock} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";

const root="dist/server",O="https://site.test",json={"content-type":"application/json"};
const keySecret="synthetic-key-secret",webhookSecret="synthetic-webhook-secret";
const admin={"oai-authenticated-user-id":"test-owner","oai-authenticated-user-email":"owner@example.invalid"};
const staff={"oai-authenticated-user-id":"finance-staff","oai-authenticated-user-email":"finance.g1@example.invalid"};
const sha=s=>createHash("sha256").update(s).digest("hex");
const hmac=(v,s)=>createHmac("sha256",s).update(v).digest("hex");
const token="ab".repeat(32);
const SLUG="python-for-data-analytics";
let serial=0x100;
const nextId=()=>"SCS-"+(serial++).toString(16).toUpperCase().padStart(20,"0");
const ALL_TABLES="seat_holds,late_payments,payment_refunds,payment_disputes,payment_webhook_events,offline_payment_proofs,course_waitlist,batch_lifecycle_events,bulk_messages,bulk_message_deliveries,meeting_link_history,marks_disputes,assessment_question_adjustments,makeup_requests,proctoring_flag_reviews,course_feedback,certificate_lifecycle,device_check_logs,support_thread_messages,support_ticket_sla,student_data_requests,daily_reconciliation_reports,faculty_payout_statements,batch_completion_checklists".split(",");

async function boot(){
 const modules=["index.js",...(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")].map(path=>({type:"ESModule",path:root+"/"+path}));
 const fetchMock=createFetchMock();fetchMock.disableNetConnect();
 const provider=fetchMock.get("https://api.razorpay.com");
 const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],fetchMock,
  bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid",PAYMENTS_MODE:"live",RAZORPAY_KEY_ID:"rzp_live_synthetic",RAZORPAY_KEY_SECRET:keySecret,RAZORPAY_WEBHOOK_SECRET:webhookSecret}});
 const db=await mf.getD1Database("DB");
 for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())
  for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
 const request=(path,options={})=>scopedFetch(mf,O+path,{redirect:"manual",...options});
 const insertApp=async(extra={})=>{
  const id=extra.id??nextId();
  const cols={id,token_hash:sha(token),slug:SLUG,batch:"batch-1",name:"Lifecycle Tester",email:id.toLowerCase()+"@example.invalid",college:"Test College",created_at:new Date().toISOString(),amount:175050,payment_order_mode:"live",...extra};
  await db.prepare(`INSERT INTO applications (${Object.keys(cols).join(",")}) VALUES (${Object.keys(cols).map(()=>"?").join(",")})`).bind(...Object.values(cols)).run();
  return id;
 };
 const app=id=>db.prepare("SELECT batch,payment_state,payment_id,class_access,review_state FROM applications WHERE id=?").bind(id).first();
 const count=async(sql,...args)=>(await db.prepare(sql).bind(...args).first("n"));
 const hook=(body,eventId)=>{const raw=JSON.stringify(body);return request("/api/payments/webhook",{method:"POST",headers:{...json,"x-razorpay-signature":hmac(raw,webhookSecret),...(eventId?{"x-razorpay-event-id":eventId}:{})},body:raw});};
 const capture=(pay,order,amount=175050)=>hook({event:"payment.captured",payload:{payment:{entity:{id:pay,order_id:order,amount,currency:"INR",status:"captured"}}}});
 const refundEvent=(type,id,pay,amount,eventId)=>hook({event:type,payload:{refund:{entity:{id,payment_id:pay,amount,currency:"INR",status:type==="refund.failed"?"failed":"processed"}}}},eventId);
 const disputeEvent=(type,id,pay,eventId)=>hook({event:type,payload:{payment:{entity:{id:pay}},dispute:{entity:{id,payment_id:pay,amount:175050,status:"open"}}}},eventId);
 const lc=(op,data,who=admin,extra={})=>request("/admin/payments/lifecycle?op="+op,{method:"POST",headers:{...who,"Content-Type":"application/x-www-form-urlencoded",Origin:O,...extra},body:new URLSearchParams(data).toString()});
 const setFlags=async(flags)=>db.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(flags),new Date().toISOString()).run();
 const statusPage=async id=>(await request("/application-status?ref="+id,{headers:{cookie:"scs_application="+id+"."+token}})).text();
 await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,?,?,?,?)").bind(SLUG,"batch-1","open","20 December 2026, 8 pm IST","Online").run();
 return {mf,db,provider,request,insertApp,app,count,hook,capture,refundEvent,disputeEvent,lc,setFlags,statusPage};
}

async function applyWithBilling(t,student,email){
 const created=await t.request("/api/applications",{method:"POST",headers:{...json,...student},body:JSON.stringify({slug:SLUG,name:"Seat Tester",email,college:"External Institute",consent:true})});
 if(created.status!==201)return {status:created.status};
 const {id,token:tok}=await created.json();
 const cookie=`scs_application=${id}.${tok}`;
 const saved=await t.request("/apply/billing/save",{method:"POST",headers:{cookie,"Content-Type":"application/x-www-form-urlencoded",Origin:O},
  body:new URLSearchParams({ref:id,consent:"yes",privacy_version:"2026-12-02",name:"Seat Tester",addressLine:"42 Park Avenue",addressExtra:"",city:"Greater Noida",state:"Uttar Pradesh",pin:"201310"})});
 assert.equal(saved.headers.get("Location"),"/apply/payment?ref="+id);
 const amount=(await t.db.prepare("SELECT amount FROM applications WHERE id=?").bind(id).first()).amount;
 return {status:201,id,amount,ref:{id,token:tok}};
}
const order=(t,ref)=>t.request("/api/payments/order",{method:"POST",headers:json,body:JSON.stringify(ref)});
const mockOrder=(t,orderId,amount)=>t.provider.intercept({path:"/v1/orders",method:"POST"}).reply(200,{id:orderId,amount,currency:"INR",status:"created"},{headers:json});
const ok=r=>/financeMessage=case-saved/.test(r.headers.get("location")??"");

test("migrations apply cleanly and every wave-3 table exists; flags default OFF and toggles are admin-only and audited",async()=>{
 const t=await boot();
 try{
  const tables=(await t.db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()).results.map(r=>r.name);
  for(const name of ALL_TABLES)assert.ok(tables.includes(name),"missing table "+name);
  assert.equal(await t.count("SELECT COUNT(*) AS n FROM admin_settings WHERE key='swarm2_feature_flags'"),0);
  // Staff cannot toggle flags.
  const denied=await t.request("/admin/payments/flags/save",{method:"POST",headers:{...staff,...json,Origin:O},body:JSON.stringify({seat_hold:true})});
  assert.ok(denied.status===403||denied.status===401||(denied.status>=300&&denied.status<400),"staff got "+denied.status);
  assert.equal(await t.count("SELECT COUNT(*) AS n FROM admin_settings WHERE key='swarm2_feature_flags'"),0);
  // Cross-site toggle is refused even for the admin.
  const cross=await t.request("/admin/payments/flags/save",{method:"POST",headers:{...admin,...json,Origin:"https://evil.test","Sec-Fetch-Site":"cross-site"},body:JSON.stringify({seat_hold:true})});
  assert.equal(cross.status,403);
  const saved=await t.request("/admin/payments/flags/save",{method:"POST",headers:{...admin,...json,Origin:O},body:JSON.stringify({seat_hold:true,refund_flow:"yes",seat_hold_minutes:20})});
  assert.equal(saved.status,200,await saved.clone().text());
  const body=await saved.json();
  assert.equal(body.flags.seat_hold,true);
  assert.equal(body.flags.refund_flow,false,"only a real boolean true enables a flag");
  assert.equal(body.flags.seat_hold_minutes,20);
  assert.equal(body.flags.bulk_messages,false);
  const audits=(await t.db.prepare("SELECT action,previous,next FROM admin_audit WHERE target='feature-flags'").all()).results;
  assert.ok(audits.some(a=>a.action==="feature flag seat_hold on"&&a.previous==="off"&&a.next==="on"));
  assert.ok(audits.some(a=>a.action==="feature flag seat_hold_minutes 20"));
  // Form toggle off, also audited.
  const form=await t.request("/admin/payments/flags/save",{method:"POST",headers:{...admin,"Content-Type":"application/x-www-form-urlencoded",Origin:O},body:"seat_hold_minutes=12"});
  assert.equal(form.status,303);
  assert.ok((await t.db.prepare("SELECT 1 AS one FROM admin_audit WHERE action='feature flag seat_hold off'").first()));
  const page=await t.request("/admin/payments/flags",{headers:admin});
  assert.equal(page.status,200);
  assert.match(await page.text(),/Seat hold at payment/);
 }finally{await t.mf.dispose();}
});

test("flags OFF: application_limit, ordering and refund webhooks behave exactly as before, and no new rows are written",async()=>{
 const t=await boot();
 try{
  await t.db.prepare("INSERT INTO batch_rules(slug,batch,application_limit) VALUES(?,?,1)").bind(SLUG,"batch-1").run();
  const a=await applyWithBilling(t,{"oai-authenticated-user-id":"off-stu-a","oai-authenticated-user-email":"offa@example.invalid"},"offa@example.invalid");
  assert.equal(a.status,201);
  // Today an unpaid, abandoned application already fills the only seat.
  const b=await applyWithBilling(t,{"oai-authenticated-user-id":"off-stu-b","oai-authenticated-user-email":"offb@example.invalid"},"offb@example.invalid");
  assert.equal(b.status,409);
  mockOrder(t,"order_OffSeatA1",a.amount);
  const placed=await order(t,a.ref);
  assert.equal(placed.status,200,await placed.clone().text());
  const placedBody=await placed.json();
  assert.equal(placedBody.orderId,"order_OffSeatA1");
  assert.equal("holdExpiresAt" in placedBody,false);
  // Old refund behaviour: partial refund logged, full refund removes access, replay does nothing more.
  const x=await t.insertApp({order_id:"order_OffRefund1"});
  assert.equal((await t.capture("pay_OffRefund1","order_OffRefund1")).status,200);
  assert.equal((await t.app(x)).payment_state,"paid");
  assert.equal((await t.refundEvent("refund.processed","rfnd_OffPart01","pay_OffRefund1",5000)).status,200);
  assert.equal((await t.app(x)).payment_state,"paid");
  await t.refundEvent("refund.processed","rfnd_OffFull01","pay_OffRefund1",175050);
  await t.refundEvent("refund.processed","rfnd_OffFull01","pay_OffRefund1",175050);
  const refunded=await t.app(x);
  assert.equal(refunded.payment_state,"refunded");
  assert.equal(refunded.class_access,0);
  assert.equal(await t.count("SELECT COUNT(*) AS n FROM admin_audit WHERE action LIKE 'full refund%' AND target=?",x),1);
  // Disputes and authorizations are ignored as before.
  assert.equal((await t.disputeEvent("payment.dispute.created","disp_OffDisp01","pay_OffRefund1")).status,200);
  for(const table of ["seat_holds","late_payments","payment_refunds","payment_disputes","payment_webhook_events"])
   assert.equal(await t.count(`SELECT COUNT(*) AS n FROM ${table}`),0,table+" must stay empty with flags OFF");
  // Lifecycle admin actions are off too.
  const r=await t.lc("refund-request",{id:x,amount:"10"});
  assert.match(r.headers.get("location")??"",/case-invalid/);
  const status=await t.statusPage(x);
  assert.doesNotMatch(status,/withdrawn after a full refund|seat hold|payment dispute/);
 }finally{await t.mf.dispose();}
});

test("seat hold: paid + held seats only, double click, expiry frees the seat, bank pending waits, late capture is queued and never auto-refunded",async()=>{
 const t=await boot();
 try{
  await t.db.prepare("INSERT INTO batch_rules(slug,batch,application_limit) VALUES(?,?,1)").bind(SLUG,"batch-1").run();
  await t.setFlags({seat_hold:true,late_payment:true,refund_flow:true,chargeback_dispute:true,seat_hold_minutes:12});
  const sa={"oai-authenticated-user-id":"hold-stu-a","oai-authenticated-user-email":"holda@example.invalid"};
  const sb={"oai-authenticated-user-id":"hold-stu-b","oai-authenticated-user-email":"holdb@example.invalid"};
  const sc={"oai-authenticated-user-id":"hold-stu-c","oai-authenticated-user-email":"holdc@example.invalid"};
  const a=await applyWithBilling(t,sa,"holda@example.invalid");
  assert.equal(a.status,201);
  mockOrder(t,"order_HoldSeatA1",a.amount);
  // Double click: two concurrent order requests make one order and one hold.
  const [o1,o2]=await Promise.all([order(t,a.ref),order(t,a.ref)]);
  const statuses=[o1.status,o2.status].sort();
  assert.ok(statuses.includes(200),"one order must succeed: "+statuses);
  assert.equal(await t.count("SELECT COUNT(*) AS n FROM seat_holds WHERE application_id=?",a.id),1);
  const hold=await t.db.prepare("SELECT status,held_at,expires_at FROM seat_holds WHERE application_id=?").bind(a.id).first();
  assert.equal(hold.status,"active");
  assert.equal(hold.expires_at-hold.held_at,12*60000);
  // A's live hold takes the only seat, so B cannot apply yet.
  assert.equal((await applyWithBilling(t,sb,"holdb@example.invalid")).status,409);
  // Hold expires: the seat is free again even though A's application is still unpaid.
  await t.db.prepare("UPDATE seat_holds SET expires_at=? WHERE application_id=?").bind(Date.now()-1000,a.id).run();
  const b=await applyWithBilling(t,sb,"holdb@example.invalid");
  assert.equal(b.status,201);
  mockOrder(t,"order_HoldSeatB1",b.amount);
  const ob=await order(t,b.ref);
  assert.equal(ob.status,200,await ob.clone().text());
  assert.ok((await ob.json()).holdExpiresAt>Date.now());
  // A comes back: the seat is gone.
  const again=await order(t,a.ref);
  assert.equal(again.status,409);
  assert.match((await again.json()).error,/full/);
  const page=await (await t.request("/apply/payment?ref="+b.id,{headers:{cookie:"scs_application="+b.ref.id+"."+b.ref.token}})).text();
  assert.match(page,/Your seat is held until/);
  // A's money arrives after the hold ended and the seat went to B: queued for an admin, not applied, not refunded.
  const lateA=()=>t.capture("pay_HoldLateA1","order_HoldSeatA1",a.amount);
  assert.equal((await lateA()).status,200);
  assert.equal((await lateA()).status,200,"replay");
  assert.equal(await t.count("SELECT COUNT(*) AS n FROM late_payments WHERE application_id=? AND reason='hold_expired' AND status='pending_admin'",a.id),1);
  assert.equal((await t.app(a.id)).payment_state,"unpaid");
  assert.equal(await t.count("SELECT COUNT(*) AS n FROM payment_refunds"),0,"never auto-refund");
  assert.match(await t.statusPage(a.id).catch(()=>""),/./);
  // Bank pending: the hold waits for the gateway even after its time runs out.
  t.provider.intercept({path:"/v1/orders/order_HoldSeatB1/payments",method:"GET"}).reply(200,{items:[{id:"pay_HoldBankB1",order_id:"order_HoldSeatB1",amount:b.amount,currency:"INR",status:"authorized"}]},{headers:json});
  const pending=await t.request("/api/payments/reconcile",{method:"POST",headers:json,body:JSON.stringify(b.ref)});
  assert.equal((await pending.json()).paymentState,"pending");
  assert.equal((await t.db.prepare("SELECT status FROM seat_holds WHERE application_id=?").bind(b.id).first()).status,"bank_pending");
  await t.db.prepare("UPDATE seat_holds SET expires_at=? WHERE application_id=?").bind(Date.now()-1000,b.id).run();
  assert.equal((await applyWithBilling(t,sc,"holdc@example.invalid")).status,409,"bank-pending hold still holds the seat");
  // Out of order: a failed attempt after authorization returns the hold to its clock (already expired here).
  assert.equal((await t.hook({event:"payment.failed",payload:{payment:{entity:{id:"pay_HoldFailB0",order_id:"order_HoldSeatB1",status:"failed"}}}})).status,200);
  assert.equal((await t.db.prepare("SELECT status FROM seat_holds WHERE application_id=?").bind(b.id).first()).status,"expired");
  await t.hook({event:"payment.authorized",payload:{payment:{entity:{id:"pay_HoldBankB1",order_id:"order_HoldSeatB1",status:"authorized"}}}});
  assert.equal((await t.db.prepare("SELECT status FROM seat_holds WHERE application_id=?").bind(b.id).first()).status,"expired","an expired hold is not revived");
  // B's capture: seat still free (nobody else holds it), so B is enrolled and the hold converts.
  assert.equal((await t.capture("pay_HoldBankB1","order_HoldSeatB1",b.amount)).status,200);
  const bRow=await t.app(b.id);
  assert.equal(bRow.payment_state,"paid");
  assert.equal(bRow.class_access,1);
  assert.equal((await t.db.prepare("SELECT status FROM seat_holds WHERE application_id=?").bind(b.id).first()).status,"converted");
  // Admin resolves A's late payment; two concurrent clicks resolve it once.
  const late=await t.db.prepare("SELECT id FROM late_payments WHERE application_id=?").bind(a.id).first();
  const [m1,m2]=await Promise.all([t.lc("late-move",{late:late.id,batch:"batch-2"}),t.lc("late-move",{late:late.id,batch:"batch-2"})]);
  assert.equal([m1,m2].filter(ok).length,1);
  const moved=await t.app(a.id);
  assert.equal(moved.batch,"batch-2");
  assert.equal(moved.payment_state,"paid");
  assert.equal(moved.payment_id,"pay_HoldLateA1");
  assert.equal(moved.class_access,1);
  assert.equal((await t.db.prepare("SELECT status,target_batch FROM late_payments WHERE id=?").bind(late.id).first()).status,"moved_batch");
 }finally{await t.mf.dispose();}
});

test("late payment after batch closed, wrong mode never grants live access, admin refund option",async()=>{
 const t=await boot();
 try{
  await t.setFlags({late_payment:true,refund_flow:true});
  await t.db.prepare("INSERT INTO batch_rules(slug,batch,closes_at) VALUES(?,?,?)").bind(SLUG,"batch-1","2020-01-01T00:00:00.000Z").run();
  const closed=await t.insertApp({order_id:"order_LateClosed1"});
  assert.equal((await t.capture("pay_LateClosed1","order_LateClosed1")).status,200);
  assert.equal((await t.app(closed)).payment_state,"unpaid");
  const lateRow=await t.db.prepare("SELECT id,reason,payment_mode FROM late_payments WHERE application_id=?").bind(closed).first();
  assert.equal(lateRow.reason,"batch_closed");
  assert.equal(lateRow.payment_mode,"live");
  assert.match(await t.statusPage(closed),/after your seat hold ended|move you to another batch or refund you/);
  // Admin chooses a refund instead: a pending refund row, never processed until Razorpay confirms.
  const [r1,r2]=await Promise.all([t.lc("late-refund",{late:lateRow.id}),t.lc("late-refund",{late:lateRow.id})]);
  assert.equal([r1,r2].filter(ok).length,1);
  assert.equal(await t.count("SELECT COUNT(*) AS n FROM payment_refunds WHERE application_id=? AND status='pending' AND payment_id='pay_LateClosed1'",closed),1);
  assert.equal((await t.refundEvent("refund.processed","rfnd_LateClosed1","pay_LateClosed1",175050)).status,200);
  assert.equal(await t.count("SELECT COUNT(*) AS n FROM payment_refunds WHERE application_id=? AND status='processed' AND gateway_refund_id='rfnd_LateClosed1'",closed),1);
  assert.equal((await t.app(closed)).payment_state,"unpaid","refunding a late payment does not touch payment_state");
  // Late-payment refund cap: cannot open another refund via refund-request after late-refund.
  assert.match((await t.lc("refund-request",{id:closed,paymentId:"pay_LateClosed1",amount:"100",requestKey:"late-after-ref1"})).headers.get("location")??"",/case-invalid/);
  assert.equal(await t.count("SELECT COALESCE(SUM(amount),0) AS n FROM payment_refunds WHERE application_id=? AND payment_id='pay_LateClosed1' AND status NOT IN ('rejected','failed')",closed),175050);
  // Reverse order: an existing refund-request on a late payment blocks late-refund from exceeding the paid cap.
  const closedCap=await t.insertApp({order_id:"order_LateCap001"});
  assert.equal((await t.capture("pay_LateCap001","order_LateCap001")).status,200);
  const lateCapRow=await t.db.prepare("SELECT id FROM late_payments WHERE application_id=?").bind(closedCap).first();
  assert.ok(ok(await t.lc("refund-request",{id:closedCap,paymentId:"pay_LateCap001",amount:"500",requestKey:"late-cap-part01"})));
  assert.match((await t.lc("late-refund",{late:lateCapRow.id})).headers.get("location")??"",/case-invalid/);
  assert.equal((await t.db.prepare("SELECT status FROM late_payments WHERE id=?").bind(lateCapRow.id).first()).status,"pending_admin");
  assert.equal(await t.count("SELECT COALESCE(SUM(amount),0) AS n FROM payment_refunds WHERE application_id=? AND payment_id='pay_LateCap001' AND status NOT IN ('rejected','failed')",closedCap),50000);
  // Concurrent race between refund-request and late-refund can never exceed the paid amount.
  const closedRace=await t.insertApp({order_id:"order_LateRace01"});
  assert.equal((await t.capture("pay_LateRace01","order_LateRace01")).status,200);
  const lateRaceRow=await t.db.prepare("SELECT id FROM late_payments WHERE application_id=?").bind(closedRace).first();
  await Promise.all([t.lc("refund-request",{id:closedRace,paymentId:"pay_LateRace01",amount:"1750.50",requestKey:"late-race-req01"}),t.lc("late-refund",{late:lateRaceRow.id})]);
  assert.ok(await t.count("SELECT COALESCE(SUM(amount),0) AS n FROM payment_refunds WHERE application_id=? AND payment_id='pay_LateRace01' AND status NOT IN ('rejected','failed')",closedRace)<=175050);
  // Wrong mode: a test-mode late payment cannot be applied on the live site.
  const wrong=await t.insertApp({order_id:"order_LateTest01",payment_order_mode:"test"});
  await t.db.prepare("INSERT INTO late_payments(id,application_id,order_id,payment_id,amount,payment_mode,reason,status,created_at) VALUES('late_wrongmode1',?,?,?,?,?,?,?,?)").bind(wrong,"order_LateTest01","pay_LateTest01",175050,"test","batch_closed","pending_admin",new Date().toISOString()).run();
  const refused=await t.lc("late-move",{late:"late_wrongmode1",batch:"batch-2"});
  assert.match(refused.headers.get("location")??"",/case-invalid/);
  const wrongRow=await t.app(wrong);
  assert.equal(wrongRow.payment_state,"unpaid");
  assert.equal(wrongRow.class_access,0);
  // A test-mode order captured on the live webhook is only logged.
  const testOrder=await t.insertApp({order_id:"order_TestMode01",payment_order_mode:"test",batch:"batch-9"});
  assert.equal((await t.capture("pay_TestMode001","order_TestMode01")).status,200);
  assert.equal((await t.app(testOrder)).payment_state,"unpaid");
  assert.equal(await t.count("SELECT COUNT(*) AS n FROM late_payments WHERE application_id=?",testOrder),0);
  assert.ok(await t.db.prepare("SELECT 1 AS one FROM admin_audit WHERE action LIKE 'unmatched captured payment pay_TestMode001%'").first());
 }finally{await t.mf.dispose();}
});

test("refunds: admin-only approval, total cap, double click, replay, partial vs full, certificate withdrawal, duplicate payment, out-of-order and failed refunds",async()=>{
 const t=await boot();
 try{
  await t.setFlags({refund_flow:true});
  await t.db.prepare("INSERT INTO admin_staff(email,role,active,updated_at) VALUES(?,?,1,?)").bind(staff["oai-authenticated-user-email"],"finance",new Date().toISOString()).run();
  const r=await t.insertApp({order_id:"order_Refund0001"});
  assert.equal((await t.capture("pay_Refund0001","order_Refund0001")).status,200);
  await t.db.prepare("INSERT INTO learning_records(application_id,result,certificate_id,issued_at,issued_name,issued_course) VALUES(?,?,?,?,?,?)").bind(r,"passed","SCS-CERT-G1-0001",new Date().toISOString(),"Lifecycle Tester","Python").run();
  // Finance staff cannot request refunds (all refund ops are admin-only, 403).
  const staffReq=await t.lc("refund-request",{id:r,amount:"500",requestKey:"staff-denied-001"},staff);
  assert.equal(staffReq.status,403);
  assert.equal(await t.count("SELECT COUNT(*) AS n FROM payment_refunds WHERE application_id=?",r),0);
  // Double click with one request key = one row.
  const [q1,q2]=await Promise.all([t.lc("refund-request",{id:r,amount:"500",requestKey:"partial-key-0001"}),t.lc("refund-request",{id:r,amount:"500",requestKey:"partial-key-0001"})]);
  assert.ok(ok(q1)&&ok(q2));
  assert.equal(await t.count("SELECT COUNT(*) AS n FROM payment_refunds WHERE application_id=?",r),1);
  const partial=await t.db.prepare("SELECT id,kind,status FROM payment_refunds WHERE application_id=?").bind(r).first();
  assert.equal(partial.kind,"partial");
  assert.equal(partial.status,"requested");
  // Staff cannot approve.
  const staffTry=await t.lc("refund-approve",{refund:partial.id},staff);
  assert.equal(staffTry.status,403);
  assert.equal((await t.db.prepare("SELECT status FROM payment_refunds WHERE id=?").bind(partial.id).first()).status,"requested");
  // Cross-site approval is refused.
  assert.equal((await t.lc("refund-approve",{refund:partial.id},admin,{Origin:"https://evil.test","Sec-Fetch-Site":"cross-site"})).status,403);
  assert.ok(ok(await t.lc("refund-approve",{refund:partial.id})));
  assert.equal((await t.db.prepare("SELECT status,approved_by FROM payment_refunds WHERE id=?").bind(partial.id).first()).status,"pending");
  // Cap: 500 open + full fee would exceed the amount paid.
  assert.match((await t.lc("refund-request",{id:r,amount:"1750.50",requestKey:"too-much-key-01"})).headers.get("location"),/case-invalid/);
  // Two concurrent requests for the remaining amount with different keys: only one fits.
  await Promise.all([t.lc("refund-request",{id:r,amount:"1250.50",requestKey:"rest-key-000001"}),t.lc("refund-request",{id:r,amount:"1250.50",requestKey:"rest-key-000002"})]);
  assert.equal(await t.count("SELECT COUNT(*) AS n FROM payment_refunds WHERE application_id=?",r),2);
  assert.ok(await t.count("SELECT COALESCE(SUM(amount),0) AS n FROM payment_refunds WHERE application_id=? AND status NOT IN ('rejected','failed')",r)<=175050);
  // Razorpay confirms the partial refund; replay has one effect; access unchanged.
  assert.equal((await t.refundEvent("refund.processed","rfnd_RefundP001","pay_Refund0001",50000,"evt_RefundP001")).status,200);
  assert.equal((await t.refundEvent("refund.processed","rfnd_RefundP001","pay_Refund0001",50000,"evt_RefundP001")).status,200);
  assert.equal((await t.refundEvent("refund.processed","rfnd_RefundP001","pay_Refund0001",50000)).status,200);
  assert.equal(await t.count("SELECT COUNT(*) AS n FROM payment_refunds WHERE gateway_refund_id='rfnd_RefundP001' AND status='processed'"),1);
  let row=await t.app(r);
  assert.equal(row.payment_state,"paid");
  assert.equal(row.class_access,1);
  // The rest: approve, confirm -> full refund withdraws access and the certificate.
  const rest=await t.db.prepare("SELECT id FROM payment_refunds WHERE application_id=? AND status='requested'").bind(r).first();
  assert.ok(ok(await t.lc("refund-approve",{refund:rest.id})));
  assert.equal((await t.refundEvent("refund.processed","rfnd_RefundF001","pay_Refund0001",125050)).status,200);
  row=await t.app(r);
  assert.equal(row.payment_state,"refunded");
  assert.equal(row.class_access,0);
  assert.equal((await t.db.prepare("SELECT certificate_id FROM learning_records WHERE application_id=?").bind(r).first()).certificate_id,null);
  assert.equal(await t.count("SELECT COALESCE(SUM(amount),0) AS n FROM payment_refunds WHERE application_id=? AND status='processed'",r),175050);
  assert.match(await t.statusPage(r),/withdrawn after a full refund/);
  // Nothing more can be refunded.
  assert.match((await t.lc("refund-request",{id:r,amount:"1",requestKey:"after-full-key1"})).headers.get("location"),/case-invalid/);

  // Duplicate payment refund keeps access.
  const d=await t.insertApp({order_id:"order_Dup000001"});
  await t.capture("pay_Dup0000001","order_Dup000001");
  assert.ok(ok(await t.lc("refund-request",{id:d,amount:"1750.50",kind:"duplicate",paymentId:"pay_DupExtra01",requestKey:"dup-key-0000001"})));
  const dup=await t.db.prepare("SELECT id,kind FROM payment_refunds WHERE application_id=?").bind(d).first();
  assert.equal(dup.kind,"duplicate");
  assert.ok(ok(await t.lc("refund-approve",{refund:dup.id})));
  await t.refundEvent("refund.processed","rfnd_DupExtra01","pay_DupExtra01",175050);
  const dRow=await t.app(d);
  assert.equal(dRow.payment_state,"paid");
  assert.equal(dRow.class_access,1);
  assert.equal((await t.db.prepare("SELECT status FROM payment_refunds WHERE id=?").bind(dup.id).first()).status,"processed");
  // Refund cannot name the enrolled payment as a duplicate.
  assert.match((await t.lc("refund-request",{id:d,amount:"1",kind:"duplicate",paymentId:"pay_Dup0000001",requestKey:"dup-key-0000002"})).headers.get("location"),/case-invalid/);

  // Out of order: refund before capture is parked, then applied when the capture lands.
  const o=await t.insertApp({order_id:"order_Early00001"});
  assert.equal((await t.refundEvent("refund.processed","rfnd_Early00001","pay_Early00001",175050)).status,200);
  assert.equal((await t.app(o)).payment_state,"unpaid");
  assert.equal((await t.capture("pay_Early00001","order_Early00001")).status,200);
  const oRow=await t.app(o);
  assert.equal(oRow.payment_state,"refunded");
  assert.equal(oRow.class_access,0);
  assert.equal(await t.count("SELECT COUNT(*) AS n FROM payment_refunds WHERE application_id=? AND gateway_refund_id='rfnd_Early00001' AND status='processed'",o),1);

  // A failed refund frees its amount and does not touch access.
  const f=await t.insertApp({order_id:"order_Fail000001"});
  await t.capture("pay_Fail0000001","order_Fail000001");
  assert.ok(ok(await t.lc("refund-request",{id:f,amount:"100",requestKey:"fail-key-000001"})));
  const fr=await t.db.prepare("SELECT id FROM payment_refunds WHERE application_id=?").bind(f).first();
  assert.ok(ok(await t.lc("refund-approve",{refund:fr.id})));
  await t.refundEvent("refund.failed","rfnd_Fail000001","pay_Fail0000001",10000);
  assert.equal((await t.db.prepare("SELECT status FROM payment_refunds WHERE id=?").bind(fr.id).first()).status,"failed");
  assert.equal((await t.app(f)).class_access,1);
  assert.ok(ok(await t.lc("refund-request",{id:f,amount:"1750.50",requestKey:"fail-key-000002"})),"failed refunds do not count toward the cap");
  // Staff can see but not approve; unknown op is 404.
  assert.equal((await t.lc("refund-reject",{refund:fr.id},staff)).status,403);
  assert.equal((await t.lc("make-money",{})).status,404);
 }finally{await t.mf.dispose();}
});

test("chargebacks: open pauses new classes, replay is one row, win restores, out-of-order events never go backwards, dispute before capture, existing refund is linked",async()=>{
 const t=await boot();
 try{
  await t.setFlags({chargeback_dispute:true,refund_flow:true});
  const g=await t.insertApp({order_id:"order_Disp000001"});
  await t.capture("pay_Disp0000001","order_Disp000001");
  assert.equal((await t.disputeEvent("payment.dispute.created","disp_Disp000001","pay_Disp0000001")).status,200);
  assert.equal((await t.disputeEvent("payment.dispute.created","disp_Disp000001","pay_Disp0000001")).status,200);
  assert.equal(await t.count("SELECT COUNT(*) AS n FROM payment_disputes WHERE application_id=?",g),1);
  let disp=await t.db.prepare("SELECT id,status,access_paused FROM payment_disputes WHERE application_id=?").bind(g).first();
  assert.equal(disp.status,"open");
  assert.equal(disp.access_paused,1);
  const gRow=await t.app(g);
  assert.equal(gRow.payment_state,"paid","payment_state keeps its meaning");
  assert.equal(gRow.class_access,1,"recordings and certificate are not withdrawn");
  assert.match(await t.statusPage(g),/New live classes are paused/);
  // Admin case note marks evidence submitted.
  assert.ok(ok(await t.lc("dispute-note",{dispute:disp.id,note:"Invoice and attendance sent",status:"evidence_submitted"})));
  assert.equal((await t.db.prepare("SELECT status FROM payment_disputes WHERE id=?").bind(disp.id).first()).status,"evidence_submitted");
  assert.equal((await t.lc("dispute-note",{dispute:disp.id,note:"x"},staff)).status,403);
  await t.disputeEvent("payment.dispute.won","disp_Disp000001","pay_Disp0000001");
  disp=await t.db.prepare("SELECT status,access_paused FROM payment_disputes WHERE application_id=?").bind(g).first();
  assert.equal(disp.status,"won");
  assert.equal(disp.access_paused,0);
  assert.doesNotMatch(await t.statusPage(g),/New live classes are paused/);
  // A late, re-delivered "created" with a new event id cannot reopen a won case.
  await t.disputeEvent("payment.dispute.created","disp_Disp000001","pay_Disp0000001","evt_LateCreated1");
  assert.equal((await t.db.prepare("SELECT status FROM payment_disputes WHERE application_id=?").bind(g).first()).status,"won");

  // Dispute before capture.
  const h=await t.insertApp({order_id:"order_DispEarly1"});
  assert.equal((await t.disputeEvent("payment.dispute.created","disp_DispEarly1","pay_DispEarly01")).status,200);
  assert.equal(await t.count("SELECT COUNT(*) AS n FROM payment_disputes"),1);
  await t.capture("pay_DispEarly01","order_DispEarly1");
  const hd=await t.db.prepare("SELECT status,access_paused FROM payment_disputes WHERE application_id=?").bind(h).first();
  assert.equal(hd.status,"open");
  assert.equal(hd.access_paused,1);
  assert.equal((await t.app(h)).payment_state,"paid");

  // A refund already exists: the dispute uses that record and does not pause access.
  const k=await t.insertApp({order_id:"order_DispRefnd1"});
  await t.capture("pay_DispRefnd01","order_DispRefnd1");
  assert.ok(ok(await t.lc("refund-request",{id:k,amount:"1750.50",requestKey:"disp-refund-k01"})));
  const kr=await t.db.prepare("SELECT id FROM payment_refunds WHERE application_id=?").bind(k).first();
  assert.ok(ok(await t.lc("refund-approve",{refund:kr.id})));
  await t.disputeEvent("payment.dispute.created","disp_DispRefnd1","pay_DispRefnd01");
  const kd=await t.db.prepare("SELECT linked_refund_id,access_paused,notes FROM payment_disputes WHERE application_id=?").bind(k).first();
  assert.equal(kd.linked_refund_id,kr.id);
  assert.equal(kd.access_paused,0);
  assert.match(kd.notes,/refund already exists/);
  // Invalid dispute payloads are rejected.
  assert.equal((await t.disputeEvent("payment.dispute.created","bad-id","pay_DispRefnd01")).status,400);
 }finally{await t.mf.dispose();}
});
