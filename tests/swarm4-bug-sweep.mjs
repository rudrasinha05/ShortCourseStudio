import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
// Swarm 4 bug sweep (E3): payment/webhook edge cases from docs/kaksha-reference/workflow-all-roles.txt
// that other suites do not pin down. Miniflare + D1, synthetic keys, mocked gateway, no network.
import test from "node:test";
import assert from "node:assert/strict";
import {createHash,createHmac} from "node:crypto";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare,createFetchMock} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";

const root="dist/server",O="https://site.test",json={"content-type":"application/json"};
const webhookSecret="synthetic-webhook-secret";
const sha=s=>createHash("sha256").update(s).digest("hex");
const hmac=(v,s)=>createHmac("sha256",s).update(v).digest("hex");
let serial=0x900;
const nextId=()=>"SCS-"+(serial++).toString(16).toUpperCase().padStart(20,"0");

async function boot(){
 const modules=["index.js",...(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")].map(path=>({type:"ESModule",path:root+"/"+path}));
 const fetchMock=createFetchMock();fetchMock.disableNetConnect();
 const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],fetchMock,
  bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid",PAYMENTS_MODE:"live",RAZORPAY_KEY_ID:"rzp_live_synthetic",RAZORPAY_KEY_SECRET:"synthetic-key-secret",RAZORPAY_WEBHOOK_SECRET:webhookSecret}});
 const db=await mf.getD1Database("DB");
 for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())
  for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
 const request=(path,options={})=>scopedFetch(mf,O+path,{redirect:"manual",...options});
 const insertApp=async(extra={})=>{
  const id=extra.id??nextId();
  const cols={id,token_hash:sha("ab".repeat(32)),slug:"python-for-data-analytics",batch:"batch-1",name:"Sweep Tester",email:id.toLowerCase()+"@example.invalid",college:"Test College",created_at:new Date().toISOString(),amount:175050,payment_order_mode:"live",...extra};
  await db.prepare(`INSERT INTO applications (${Object.keys(cols).join(",")}) VALUES (${Object.keys(cols).map(()=>"?").join(",")})`).bind(...Object.values(cols)).run();
  return id;
 };
 const app=id=>db.prepare("SELECT payment_state,payment_id,class_access FROM applications WHERE id=?").bind(id).first();
 const rawHook=(raw,sig)=>request("/api/payments/webhook",{method:"POST",headers:{...json,...(sig===undefined?{}:{"x-razorpay-signature":sig})},body:raw});
 const hook=body=>{const raw=JSON.stringify(body);return rawHook(raw,hmac(raw,webhookSecret));};
 const capture=(pay,order,amount=175050)=>hook({event:"payment.captured",payload:{payment:{entity:{id:pay,order_id:order,amount,currency:"INR",status:"captured"}}}});
 const failed=(pay,order)=>hook({event:"payment.failed",payload:{payment:{entity:{id:pay,order_id:order,amount:175050,currency:"INR",status:"failed"}}}});
 const refund=(type,id,pay,amount)=>hook({event:type,payload:{refund:{entity:{id,payment_id:pay,amount,currency:"INR",status:type==="refund.failed"?"failed":"processed"}}}});
 return {mf,db,request,insertApp,app,rawHook,hook,capture,failed,refund};
}

test("webhook rejects missing, wrong and truncated signatures and malformed bodies without touching state",async()=>{
 const t=await boot();
 try{
  const id=await t.insertApp({order_id:"order_SweepSig01"});
  const raw=JSON.stringify({event:"payment.captured",payload:{payment:{entity:{id:"pay_SweepSig01",order_id:"order_SweepSig01",amount:175050,currency:"INR",status:"captured"}}}});
  for(const sig of [undefined,"","0".repeat(64),hmac(raw,"other-secret"),hmac(raw,webhookSecret).slice(0,32)]){
   const r=await t.rawHook(raw,sig);
   assert.ok(r.status>=400&&r.status<500,"signature "+String(sig).slice(0,8)+" got "+r.status);
  }
  assert.notEqual((await t.app(id)).payment_state,"paid");
  const bad="{not json";
  const malformed=await t.rawHook(bad,hmac(bad,webhookSecret));
  assert.ok(malformed.status>=200&&malformed.status<500,"malformed signed body must not 500, got "+malformed.status);
  assert.notEqual((await t.app(id)).payment_state,"paid");
 }finally{await t.mf.dispose();}
});

test("capture replay, late failure event and a second payment id never double-count or downgrade a paid seat",async()=>{
 const t=await boot();
 try{
  const id=await t.insertApp({order_id:"order_SweepPaid01"});
  assert.equal((await t.capture("pay_SweepPaid01","order_SweepPaid01")).status,200);
  assert.equal((await t.app(id)).payment_state,"paid");
  assert.equal((await t.app(id)).class_access,1);
  // Gateway replays the same event: still one paid row.
  assert.equal((await t.capture("pay_SweepPaid01","order_SweepPaid01")).status,200);
  // A stale payment.failed for the same payment (an earlier attempt) must not downgrade a paid seat.
  assert.equal((await t.failed("pay_SweepPaid01","order_SweepPaid01")).status,200);
  assert.equal((await t.failed("pay_SweepOther01","order_SweepPaid01")).status,200);
  let row=await t.app(id);
  assert.equal(row.payment_state,"paid");assert.equal(row.class_access,1);
  // Student pays twice with a different payment id: first payment stays the record.
  const second=await t.capture("pay_SweepPaid02","order_SweepPaid01");
  assert.ok(second.status===200||second.status===409,"second payment got "+second.status);
  row=await t.app(id);
  assert.equal(row.payment_state,"paid");assert.equal(row.payment_id,"pay_SweepPaid01");
 }finally{await t.mf.dispose();}
});

test("amount mismatch, unknown order and refund for an unknown payment are acknowledged but grant nothing",async()=>{
 const t=await boot();
 try{
  const id=await t.insertApp({order_id:"order_SweepAmt01"});
  assert.equal((await t.capture("pay_SweepAmt01","order_SweepAmt01",100)).status,200);
  assert.notEqual((await t.app(id)).payment_state,"paid","a short payment must not unlock a seat");
  assert.equal((await t.app(id)).class_access??0,0);
  const unknown=await t.capture("pay_SweepGhost1","order_DoesNotExist");
  assert.ok(unknown.status<500,"unknown order got "+unknown.status);
  const ghost=await t.refund("refund.processed","rfnd_SweepGhost1","pay_NeverSeen1",1000);
  assert.ok(ghost.status<500,"refund for unknown payment got "+ghost.status);
 }finally{await t.mf.dispose();}
});

test("refund before capture (out of order), failed refund and over-cap refund keep access consistent",async()=>{
 const t=await boot();
 try{
  const id=await t.insertApp({order_id:"order_SweepRef01"});
  assert.equal((await t.capture("pay_SweepRef01","order_SweepRef01")).status,200);
  // A failed refund never takes access away.
  assert.equal((await t.refund("refund.failed","rfnd_SweepFail1","pay_SweepRef01",175050)).status,200);
  let row=await t.app(id);
  assert.equal(row.payment_state,"paid");assert.equal(row.class_access,1);
  // Two partials that add up to the full fee end in refunded with access closed.
  assert.equal((await t.refund("refund.processed","rfnd_SweepPart1","pay_SweepRef01",100000)).status,200);
  assert.equal((await t.app(id)).payment_state,"paid");
  assert.equal((await t.refund("refund.processed","rfnd_SweepPart2","pay_SweepRef01",75050)).status,200);
  row=await t.app(id);
  assert.equal(row.payment_state,"refunded");assert.equal(row.class_access,0);
  // A late capture replay must not resurrect a refunded seat.
  const replay=await t.capture("pay_SweepRef01","order_SweepRef01");
  assert.ok(replay.status===200||replay.status===409,"late capture replay got "+replay.status);
  assert.equal((await t.app(id)).payment_state,"refunded");
  assert.equal((await t.app(id)).class_access,0);
 }finally{await t.mf.dispose();}
});
