// Audit area D: payment lifecycle simulation. Everything is local: synthetic keys, locally signed fake webhooks,
// a mocked gateway and a mocked mail API. No real Razorpay, no real e-mail, no real key.
import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";

const root="dist/server",origin="https://site.test",json={"content-type":"application/json"};
const keySecret="synthetic-key-secret",webhookSecret="synthetic-webhook-secret";
const hmac=(v,s)=>createHmac("sha256",s).update(v).digest("hex");
const modules=async()=>["index.js",...(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")].map(path=>({type:"ESModule",path:root+"/"+path}));
async function migrate(db){
 for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db,{cOpen:false});
}
const slug="python-for-data-analytics";

// All outbound traffic of the worker goes to this local router: nothing leaves the machine.
async function boot(){
 const sent=[],orders=[],queue=[],unexpected=[];
 const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:json});
 const outboundService=async request=>{
  const url=new URL(request.url),text=request.method==="GET"?"":await request.text();
  if(url.host==="api.resend.com"&&url.pathname==="/emails"){try{sent.push(JSON.parse(text));}catch{sent.push({});}return reply(200,{id:"mail_synthetic"});}
  if(url.host==="api.razorpay.com"&&url.pathname==="/v1/orders"&&request.method==="POST"){const body=JSON.parse(text);orders.push(body);const next=queue.findIndex(q=>q.path==="/v1/orders");if(next>=0){const [q]=queue.splice(next,1);return reply(200,q.make(body));}}
  const at=queue.findIndex(q=>q.path===url.pathname&&q.method===request.method);
  if(at>=0){const [q]=queue.splice(at,1);return reply(200,q.make());}
  unexpected.push(request.method+" "+url.host+url.pathname);
  return reply(599,{error:"unexpected outbound call"});
 };
 const razorpay={intercept:({path,method})=>({reply:(status,body)=>queue.push({path,method,make:typeof body==="function"?body:()=>body})})};
 const mf=new Miniflare({modulesRoot:root,modules:await modules(),compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],outboundService,
  bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid",PAYMENTS_MODE:"live",RAZORPAY_KEY_ID:"rzp_live_synthetic",RAZORPAY_KEY_SECRET:keySecret,RAZORPAY_WEBHOOK_SECRET:webhookSecret,RESEND_API_KEY:"re_synthetic",TRANSACTIONAL_EMAIL_FROM:"noreply@example.invalid"}});
 const db=await mf.getD1Database("DB");
 await migrate(db);
 await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,?,?,?,?)").bind(slug,"batch-1","open","20 December 2026, 8 pm IST","Online").run();
 await db.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES ('swarm2_feature_flags',?,?)").bind(JSON.stringify({transactional_emails:true}),new Date().toISOString()).run();
 const request=(path,o={})=>scopedFetch(mf,origin+path,{redirect:"manual",...o});
 return {mf,db,razorpay,sent,orders,unexpected,request};
}
let n=0;
async function newApplication(env,tag){
 const {db,request}=env;n++;
 const email=`audit${tag}${n}@example.invalid`,student={"oai-authenticated-user-id":"audit-"+tag+n,"oai-authenticated-user-email":email};
 const created=await request("/api/applications",{method:"POST",headers:{...json,...student},body:JSON.stringify({slug,name:"Audit Tester",email,college:"External Institute",consent:true})});
 assert.equal(created.status,201,await created.clone().text());
 const {id,token}=await created.json(),cookie=`scs_application=${id}.${token}`;
 const saved=await request("/apply/billing/save",{method:"POST",headers:{cookie,"Content-Type":"application/x-www-form-urlencoded",Origin:origin},body:new URLSearchParams({ref:id,consent:"yes",privacy_version:"2026-12-02",name:"Audit Tester",addressLine:"42 Park Avenue",addressExtra:"",city:"Greater Noida",state:"Uttar Pradesh",pin:"201310"})});
 assert.equal(saved.headers.get("Location"),"/apply/payment?ref="+id);
 const row=await db.prepare("SELECT amount FROM applications WHERE id=?").bind(id).first();
 return {id,token,ref:{id,token},amount:row.amount,student};
}
async function makeOrder(env,app,orderId,extraBody={}){
 env.razorpay.intercept({path:"/v1/orders",method:"POST"}).reply(200,body=>({id:orderId,amount:body.amount,currency:body.currency,status:"created"}));
 const r=await env.request("/api/payments/order",{method:"POST",headers:json,body:JSON.stringify({...app.ref,...extraBody})});
 assert.equal(r.status,200,await r.clone().text());
 return env.orders.at(-1);
}
const hook=(env,payload,sig)=>env.request("/api/payments/webhook",{method:"POST",headers:{...json,"x-razorpay-signature":sig??hmac(payload,webhookSecret)},body:payload});
const captured=(id,order,amount,extra={})=>JSON.stringify({event:"payment.captured",payload:{payment:{entity:{id,order_id:order,amount,currency:"INR",status:"captured",...extra}}}});
const receipts=(env,ref)=>env.sent.filter(m=>/^Payment received/.test(m.subject||"")&&String(m.text||"").includes(ref)).length;
const state=(env,id)=>env.db.prepare("SELECT payment_state,payment_id,class_access,review_state,amount FROM applications WHERE id=?").bind(id).first();

test("webhook double delivery and verify/webhook race: paid once, enrolled once, one receipt",async()=>{
 const env=await boot();
 try{
  // Sequential double delivery of the same signed webhook.
  const a=await newApplication(env,"dup");
  await makeOrder(env,a,"order_AuditDup001");
  const body=captured("pay_AuditDup001","order_AuditDup001",a.amount);
  assert.equal((await hook(env,body)).status,200);
  assert.equal((await hook(env,body)).status,200,"replay is acknowledged");
  assert.equal((await hook(env,body)).status,200);
  const row=await state(env,a.id);
  assert.deepEqual([row.payment_state,row.payment_id,row.class_access,row.review_state],["paid","pay_AuditDup001",1,"accepted"]);
  assert.equal(receipts(env,a.id),1,"one receipt for three deliveries of the same capture");
  // A second, different payment for the same order is never double-credited.
  const other=captured("pay_AuditDup002","order_AuditDup001",a.amount);
  assert.equal((await hook(env,other)).status,409);
  assert.equal((await state(env,a.id)).payment_id,"pay_AuditDup001");
  assert.equal(receipts(env,a.id),1);
  // Verify after the webhook is a plain "already paid".
  const sig=hmac("order_AuditDup001|pay_AuditDup001",keySecret);
  const v=await env.request("/api/payments/verify",{method:"POST",headers:json,body:JSON.stringify({...a.ref,razorpay_order_id:"order_AuditDup001",razorpay_payment_id:"pay_AuditDup001",razorpay_signature:sig})});
  assert.equal((await v.json()).paymentState,"paid");
  assert.equal(receipts(env,a.id),1);

  // Race: verify and webhook for the same payment at the same moment.
  const b=await newApplication(env,"race");
  await makeOrder(env,b,"order_AuditRace01");
  env.razorpay.intercept({path:"/v1/payments/pay_AuditRace01",method:"GET"}).reply(200,{id:"pay_AuditRace01",order_id:"order_AuditRace01",amount:b.amount,currency:"INR",status:"captured"});
  const raceBody=captured("pay_AuditRace01","order_AuditRace01",b.amount);
  const [r1,r2,r3]=await Promise.all([
   hook(env,raceBody),
   env.request("/api/payments/verify",{method:"POST",headers:json,body:JSON.stringify({...b.ref,razorpay_order_id:"order_AuditRace01",razorpay_payment_id:"pay_AuditRace01",razorpay_signature:hmac("order_AuditRace01|pay_AuditRace01",keySecret)})}),
   hook(env,raceBody),
  ]);
  assert.deepEqual([r1.status,r2.status,r3.status].map(s=>s<300),[true,true,true]);
  const rb=await state(env,b.id);
  assert.deepEqual([rb.payment_state,rb.payment_id,rb.class_access],["paid","pay_AuditRace01",1]);
  assert.equal(receipts(env,b.id),1,"race between verify and webhook sends one receipt");
  assert.equal((await env.db.prepare("SELECT COUNT(*) AS c FROM applications WHERE payment_id='pay_AuditRace01'").first()).c,1);
 }finally{await env.mf.dispose();}
});

test("amount tampering, signatures and abandoned or failed payments",async()=>{
 const env=await boot();
 try{
  const a=await newApplication(env,"tamper");
  // The client can send any amount; the order is created from the server-side fee only.
  const seen=await makeOrder(env,a,"order_AuditTamp01",{amount:100,fee:1,amountPaise:100,currency:"USD"});
  assert.equal(seen.amount,a.amount);assert.equal(seen.currency,"INR");assert.ok(a.amount>=100);
  // Fee changes after the order do not change what the order must pay.
  await env.db.prepare("INSERT INTO batch_rules(slug,batch,application_limit,closes_at,payment_paused,fee_paise,form_fields,form_version) VALUES (?,?,0,'',0,100,'[]',0) ON CONFLICT(slug,batch) DO UPDATE SET fee_paise=100").bind(slug,"batch-1").run();
  assert.equal((await state(env,a.id)).amount,a.amount,"price is locked when the application is made");
  // Webhook: bad, missing, or body-modified signature.
  const good=captured("pay_AuditTamp01","order_AuditTamp01",a.amount);
  assert.equal((await hook(env,good,"0".repeat(64))).status,401);
  assert.equal((await hook(env,good,"")).status,401);
  assert.equal((await hook(env,good,hmac(good+" ",webhookSecret))).status,401);
  assert.equal((await hook(env,good,hmac(good,"another-secret"))).status,401);
  assert.equal((await state(env,a.id)).payment_state,"unpaid");
  // Correctly signed but wrong amount / currency / status: nothing is credited.
  const short=captured("pay_AuditTamp01","order_AuditTamp01",a.amount-100);
  assert.equal((await hook(env,short)).status,200);
  assert.equal((await state(env,a.id)).payment_state,"unpaid");
  assert.ok((await env.db.prepare("SELECT COUNT(*) AS c FROM admin_audit WHERE actor='razorpay webhook' AND target=?").bind(a.id).first()).c>=1,"mismatch is logged for reconciliation");
  assert.equal((await hook(env,captured("pay_AuditTamp01","order_AuditTamp01",a.amount,{currency:"USD"}))).status,400);
  assert.equal((await hook(env,captured("pay_AuditTamp01","order_AuditTamp01",a.amount,{status:"authorized"}))).status,400);
  assert.equal((await hook(env,captured("pay_AuditTamp01","order_AuditUnknown",a.amount))).status,200,"unknown order is acknowledged and logged only");
  assert.equal((await state(env,a.id)).payment_state,"unpaid");
  // Failed / authorized-only events never enrol.
  for(const event of ["payment.failed","payment.authorized"]){
   const p=JSON.stringify({event,payload:{payment:{entity:{id:"pay_AuditFail01",order_id:"order_AuditTamp01",amount:a.amount,currency:"INR",status:event==="payment.failed"?"failed":"authorized"}}}});
   assert.equal((await hook(env,p)).status,200);
  }
  const still=await state(env,a.id);assert.deepEqual([still.payment_state,still.class_access],["unpaid",0]);
  // Verify: forged signature, wrong order, mismatching gateway amount.
  const verify=(o)=>env.request("/api/payments/verify",{method:"POST",headers:json,body:JSON.stringify({...a.ref,razorpay_order_id:"order_AuditTamp01",razorpay_payment_id:"pay_AuditTamp01",razorpay_signature:hmac("order_AuditTamp01|pay_AuditTamp01",keySecret),...o})});
  assert.equal((await verify({razorpay_signature:"f".repeat(64)})).status,400);
  assert.equal((await verify({razorpay_order_id:"order_AuditOther01",razorpay_signature:hmac("order_AuditOther01|pay_AuditTamp01",keySecret)})).status,400);
  env.razorpay.intercept({path:"/v1/payments/pay_AuditTamp01",method:"GET"}).reply(200,{id:"pay_AuditTamp01",order_id:"order_AuditTamp01",amount:100,currency:"INR",status:"captured"});
  assert.equal((await verify({})).status,400,"gateway says another amount");
  assert.equal((await state(env,a.id)).payment_state,"unpaid");
  // Someone else's application: no token and not the owner.
  const intruder=await env.request("/api/payments/verify",{method:"POST",headers:{...json,"oai-authenticated-user-id":"nobody","oai-authenticated-user-email":"nobody@example.invalid"},body:JSON.stringify({id:a.id,razorpay_order_id:"order_AuditTamp01",razorpay_payment_id:"pay_AuditTamp01",razorpay_signature:hmac("order_AuditTamp01|pay_AuditTamp01",keySecret)})});
  assert.equal(intruder.status,404);
  // Payment authorized but not captured at verify time: pending, not enrolled.
  env.razorpay.intercept({path:"/v1/payments/pay_AuditTamp01",method:"GET"}).reply(200,{id:"pay_AuditTamp01",order_id:"order_AuditTamp01",amount:a.amount,currency:"INR",status:"authorized"});
  const pending=await verify({});assert.equal(pending.status,202);
  assert.equal((await state(env,a.id)).class_access,0);
  // Finally the genuine capture completes it once; abandoned attempts left nothing behind.
  assert.equal((await hook(env,good)).status,200);
  const done=await state(env,a.id);assert.deepEqual([done.payment_state,done.class_access],["paid",1]);
 }finally{await env.mf.dispose();}
});

test("refund, withdraw, chargeback and late-payment features are off by default and unreachable",async()=>{
 const env=await boot();
 try{
  const owner={"oai-authenticated-user-id":"audit-owner","oai-authenticated-user-email":"owner@example.invalid"};
  const form={"Content-Type":"application/x-www-form-urlencoded",Origin:origin};
  const a=await newApplication(env,"flags");
  await makeOrder(env,a,"order_AuditFlag01");
  assert.equal((await hook(env,captured("pay_AuditFlag01","order_AuditFlag01",a.amount))).status,200);
  const before=await env.db.prepare("SELECT (SELECT COUNT(*) FROM payment_refunds) r,(SELECT COUNT(*) FROM payment_disputes) d,(SELECT COUNT(*) FROM late_payments) l,(SELECT COUNT(*) FROM payment_webhook_events) w").first();
  // Admin lifecycle endpoint answers 404 for every operation while the flag is off, and never writes.
  for(const [op,data] of [["refund-request",{id:a.id,amount:"1.00"}],["refund-approve",{refund:"rf_x"}],["refund-processed",{refund:"rf_x"}],["late-move",{late:"late_x",batch:"batch-2"}],["late-refund",{late:"late_x"}],["dispute-note",{dispute:"dp_x",note:"x"}]]){
   const r=await env.request("/admin/payments/lifecycle?op="+op,{method:"POST",headers:{...owner,...json,Origin:origin},body:JSON.stringify(data)});
   assert.equal(r.status,404,op+" must be unreachable while its flag is off");
  }
  // Student withdraw and the admin queues.
  const w=await env.request("/student/withdraw/request",{method:"POST",headers:{...a.student,...form},body:new URLSearchParams({course:a.id,confirm:"WITHDRAW",reason:"x"})});
  assert.equal(w.status,404);
  assert.equal((await env.request("/student/withdraw?course="+a.id,{headers:a.student})).status,404);
  assert.equal((await env.request("/admin/payments/refunds",{headers:owner})).status,404);
  assert.equal((await env.request("/admin/payments/chargebacks",{headers:owner})).status,404);
  // Gateway-originated refund and dispute events with the flags off create no refund or dispute records.
  const dispute=JSON.stringify({event:"payment.dispute.created",payload:{payment:{entity:{id:"pay_AuditFlag01"}},dispute:{entity:{id:"disp_AuditFlag01",payment_id:"pay_AuditFlag01"}}}});
  assert.equal((await hook(env,dispute)).status,200);
  const refund=JSON.stringify({event:"refund.processed",payload:{refund:{entity:{id:"rfnd_AuditFlag01",payment_id:"pay_AuditFlag01",amount:100}}}});
  assert.equal((await hook(env,refund)).status,200);
  const after=await env.db.prepare("SELECT (SELECT COUNT(*) FROM payment_refunds) r,(SELECT COUNT(*) FROM payment_disputes) d,(SELECT COUNT(*) FROM late_payments) l,(SELECT COUNT(*) FROM payment_webhook_events) w").first();
  assert.deepEqual(after,before,"no lifecycle rows are written while the flags are off");
  assert.equal((await state(env,a.id)).payment_state,"paid","a partial refund keeps access");
  // The saved defaults really are off.
  const flagsPage=await (await env.request("/admin/payments/flags",{headers:owner})).text();
  assert.match(flagsPage,/name="refund_flow"/,"flags page lists the switches");
  for(const name of ["refund_flow","student_withdraw","chargeback_dispute","late_payment","seat_hold"])assert.doesNotMatch(flagsPage,new RegExp('name="'+name+'"[^>]*checked'),name+" is off by default");
 }finally{await env.mf.dispose();}
});

test("independent programmes cannot be saved with installments at library level either",async()=>{
 // Route-level behaviour is covered in tests/programmes-admin.mjs; this guards the shared saver itself.
 const src=await readFile("lib/programme-core.ts","utf8");
 const saver=src.slice(src.indexOf("export async function savePolicy("));
 assert.match(saver.slice(0,1800),/payment!=="full_upfront"\|\|p\.installments\)&&\(await getProfile\(slug\)\)\?\.kind==="independent"\)return false/);
});
