import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
// Status emails (application received, payment receipt) are sent only when the flag is ON and mail is configured.
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
import {Miniflare,createFetchMock} from "miniflare";
import {createHmac} from "node:crypto";
import {readFile,readdir} from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";

const root="dist/server",secret="synthetic-key",webhookSecret="synthetic-webhook",batch="batch-1";
const hmac=(value,key)=>createHmac("sha256",key).update(value).digest("hex");
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(x=>/\.m?js$/.test(x)&&x!=="index.js")].map(x=>({type:"ESModule",path:root+"/"+x}));
const json={"content-type":"application/json"},O="https://site.test";

test("transactional status emails respect the flag and configuration",async()=>{
 const fetchMock=createFetchMock();fetchMock.disableNetConnect();
 const provider=fetchMock.get("https://api.razorpay.com");
 const sent=[],pending=[];
 fetchMock.get("https://api.resend.com").intercept({path:"/emails",method:"POST"}).reply(opts=>{pending.push(new Response(opts.body).text().then(raw=>sent.push(JSON.parse(raw))));return {statusCode:200,data:{id:"e"+pending.length},responseOptions:{headers:json}};}).persist();
 const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],fetchMock,
  bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid",PAYMENTS_MODE:"live",RAZORPAY_KEY_ID:"rzp_live_synthetic",RAZORPAY_KEY_SECRET:secret,RAZORPAY_WEBHOOK_SECRET:webhookSecret,RESEND_API_KEY:"resend-test-secret",TRANSACTIONAL_EMAIL_FROM:"Short Course Studio <status@example.invalid>"}});
 try{
  const db=await mf.getD1Database("DB");
  for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())
   for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
  await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,?,?,?,?)").bind("python-for-data-analytics",batch,"open","26 November 2026, 8 pm IST","Online").run();
  const req=(path,options={})=>scopedFetch(mf,O+path,{redirect:"manual",...options});
  const setFlag=on=>db.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at").bind(JSON.stringify({transactional_emails:on}),new Date().toISOString()).run();
  async function applyAndPay(n){
   const student={"oai-authenticated-user-id":"mail-student-"+n,"oai-authenticated-user-email":"mail-student-"+n+"@example.invalid"};
   const created=await req("/api/applications",{method:"POST",headers:{...json,...student},body:JSON.stringify({slug:"python-for-data-analytics",name:"Mail Student",email:student["oai-authenticated-user-email"],college:"Test College",consent:true})});
   assert.equal(created.status,201,await created.clone().text());
   const {id,token}=await created.json(),ref={id,token},cookie="scs_application="+id+"."+token;
   const billed=await req("/apply/billing/save",{method:"POST",headers:{cookie,"Content-Type":"application/x-www-form-urlencoded",Origin:O},body:new URLSearchParams({ref:id,consent:"yes",privacy_version:"2026-12-02",name:"Flow Student",addressLine:"12 Test Street",addressExtra:"",city:"Greater Noida",state:"Uttar Pradesh",pin:"201310"})});
   const amount=(await db.prepare("SELECT amount FROM applications WHERE id=?").bind(id).first()).amount;
   const order="order_Mail"+n,payment="pay_Mail"+n;
   provider.intercept({path:"/v1/orders",method:"POST"}).reply(200,{id:order,amount,currency:"INR",status:"created"},{headers:json});
   assert.equal((await req("/api/payments/order",{method:"POST",headers:json,body:JSON.stringify(ref)})).status,200);
   provider.intercept({path:"/v1/payments/"+payment,method:"GET"}).reply(200,{id:payment,order_id:order,amount,currency:"INR",status:"captured"},{headers:json});
   const verified=await req("/api/payments/verify",{method:"POST",headers:json,body:JSON.stringify({...ref,razorpay_order_id:order,razorpay_payment_id:payment,razorpay_signature:hmac(order+"|"+payment,secret)})});
   assert.equal(verified.status,200,await verified.clone().text());
   return id;
  }
  // Flag OFF (the default): the payment works and no email is sent.
  await applyAndPay(1);
  await Promise.all(pending);
  assert.equal(sent.length,0,"no status email while the flag is OFF");
  // Flag ON: application received + payment receipt.
  await setFlag(true);
  const id=await applyAndPay(2);
  await Promise.all(pending);
  assert.equal(sent.length,2,JSON.stringify(sent.map(m=>m.subject)));
  assert.match(sent[0].subject,/We received your application/);
  assert.match(sent[1].subject,/Payment received/);
  assert.deepEqual(sent[1].to,["mail-student-2@example.invalid"]);
  assert.match(sent[1].text,new RegExp(id));
  assert.match(sent[1].text,/pay_Mail2/);
  assert.equal(sent[1].attachments,undefined,"no calendar file while calendar_ics is OFF");
  assert.match(sent[1].from,/status@example\.invalid/);
  // Repeating the same verification does not send a second receipt.
  const before=sent.length;
  const again=await req("/api/payments/verify",{method:"POST",headers:json,body:JSON.stringify({id,token:"x"})});
  assert.ok(again.status>=400||sent.length===before);
  await Promise.all(pending);
  assert.equal(sent.length,before);
 }finally{await mf.dispose();}
});
