import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
// Swarm 4 G1: Screen 29 expired seat choice. Miniflare + D1 only, synthetic keys, no network, no real money.
// Needs a build in dist/server.
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare,createFetchMock} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";

const root="dist/server",O="https://site.test";
const sha=s=>createHash("sha256").update(s).digest("hex");
const SLUG="python-for-data-analytics";

async function boot(){
 const modules=["index.js",...(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")].map(path=>({type:"ESModule",path:root+"/"+path}));
 const fetchMock=createFetchMock();fetchMock.disableNetConnect();
 const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],fetchMock,
  bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid",PAYMENTS_MODE:"live",RAZORPAY_KEY_ID:"rzp_live_synthetic",RAZORPAY_KEY_SECRET:"synthetic-key-secret",RAZORPAY_WEBHOOK_SECRET:"synthetic-webhook-secret"}});
 const db=await mf.getD1Database("DB");
 for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())
  for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
 const request=(path,options={})=>scopedFetch(mf,O+path,{redirect:"manual",...options});
 const setFlags=flags=>db.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(flags),new Date().toISOString()).run();
 await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,?,?,?,?)").bind(SLUG,"batch-1","open","20 December 2026, 8 pm IST","Online").run();
 let n=0x500;
 // An applicant with billing saved and a seat hold in the given state.
 const applicant=async(holdStatus,expiresAt)=>{
  const id="SCS-"+(n++).toString(16).toUpperCase().padStart(20,"0"),token="ab".repeat(32);
  await db.prepare("INSERT INTO applications (id,token_hash,slug,batch,name,email,college,created_at,amount,payment_order_mode) VALUES (?,?,?,?,?,?,?,?,?,?)")
   .bind(id,sha(token),SLUG,"batch-1","Seat Tester",id.toLowerCase()+"@example.invalid","Test College",new Date().toISOString(),175050,"live").run();
  await db.prepare("INSERT INTO application_billing (application_id,name,address_line,address_extra,city,state,pin,updated_at,privacy_version) VALUES (?,?,?,?,?,?,?,?,?)").bind(id,"Seat Tester","42 Park Avenue","","Greater Noida","Uttar Pradesh","201310",new Date().toISOString(),"2026-12-02").run();
  if(holdStatus)await db.prepare("INSERT INTO seat_holds(application_id,slug,batch,held_at,expires_at,status,updated_at) VALUES(?,?,?,?,?,?,?)").bind(id,SLUG,"batch-1",Date.now()-3600000,expiresAt,holdStatus,Date.now()).run();
  return {id,cookie:"scs_application="+id+"."+token};
 };
 const status=async a=>(await request("/application-status?ref="+a.id,{headers:{cookie:a.cookie}})).text();
 const payment=a=>request("/apply/payment?ref="+a.id,{headers:{cookie:a.cookie}});
 const count=async(sql,...args)=>await db.prepare(sql).bind(...args).first("n");
 return {mf,db,request,setFlags,applicant,status,payment,count};
}
const RETRY=/Retry payment \(seat re-checked now\)/,JOIN=/Join waitlist/;
const past=()=>Date.now()-60000;

test("flag OFF (default): an expired hold shows no choice screen and the page renders",async()=>{
 const t=await boot();
 try{
  await t.db.prepare("INSERT INTO batch_rules(slug,batch,application_limit) VALUES(?,?,1)").bind(SLUG,"batch-1").run();
  const a=await t.applicant("expired",past());
  const r=await t.request("/application-status?ref="+a.id,{headers:{cookie:a.cookie}});
  assert.equal(r.status,200);
  const page=await r.text();
  assert.match(page,/Application status/);assert.doesNotMatch(page,RETRY);assert.doesNotMatch(page,JOIN);assert.doesNotMatch(page,/Your seat hold ended/);
  // seat_hold alone (late_payment still OFF) must not show it either.
  await t.setFlags({seat_hold:true,waitlist_notify:true});
  assert.doesNotMatch(await t.status(a),RETRY);
  assert.equal(await t.count("SELECT COUNT(*) AS n FROM admin_settings WHERE key='swarm2_feature_flags' AND value LIKE '%late_payment\":true%'"),0);
 }finally{await t.mf.dispose();}
});

test("seat free: both choices shown, retry re-checks and takes a fresh hold once even on a double click",async()=>{
 const t=await boot();
 try{
  await t.db.prepare("INSERT INTO batch_rules(slug,batch,application_limit) VALUES(?,?,1)").bind(SLUG,"batch-1").run();
  await t.setFlags({seat_hold:true,late_payment:true,waitlist_notify:true,seat_hold_minutes:12});
  const a=await t.applicant("expired",past());
  const page=await t.status(a);
  assert.match(page,/Your seat hold ended/);assert.match(page,RETRY);assert.match(page,JOIN);
  assert.match(page,/A seat is open right now/);
  assert.match(page,/action="\/waitlist\/join"/);
  assert.match(page,/href="\/apply\/payment\?ref=/);
  // Double click on Retry: two concurrent visits make exactly one fresh active hold.
  const [r1,r2]=await Promise.all([t.payment(a),t.payment(a)]);
  assert.equal(r1.status,200);assert.equal(r2.status,200);
  assert.equal(await t.count("SELECT COUNT(*) AS n FROM seat_holds WHERE application_id=? AND status='active' AND expires_at>?",a.id,Date.now()),1);
  assert.equal(await t.count("SELECT COUNT(*) AS n FROM seat_holds WHERE application_id=?",a.id),1);
  assert.match(await r1.text(),/Your seat is held until/);
  // The hold is live again, so the expired choice disappears.
  assert.doesNotMatch(await t.status(a),RETRY);
 }finally{await t.mf.dispose();}
});

test("seat gone: page says the batch is full, retry is honest, waitlist offered only when its flag is ON",async()=>{
 const t=await boot();
 try{
  await t.db.prepare("INSERT INTO batch_rules(slug,batch,application_limit) VALUES(?,?,1)").bind(SLUG,"batch-1").run();
  await t.setFlags({seat_hold:true,late_payment:true,waitlist_notify:true,seat_hold_minutes:12});
  const a=await t.applicant("expired",past());
  await t.applicant("active",Date.now()+600000); // someone else holds the only seat
  const page=await t.status(a);
  assert.match(page,/The batch is full right now/);
  assert.doesNotMatch(page,/A seat is open right now/);
  assert.match(page,RETRY);assert.match(page,JOIN);
  // Retry re-checks and refuses to hold a seat that is gone.
  const pay=await (await t.payment(a)).text();
  assert.match(pay,/This batch is full right now/);
  assert.equal(await t.count("SELECT COUNT(*) AS n FROM seat_holds WHERE application_id=? AND status='active'",a.id),0);
  // Waitlist flag OFF: only the retry choice is offered.
  await t.setFlags({seat_hold:true,late_payment:true,seat_hold_minutes:12});
  const off=await t.status(a);
  assert.match(off,RETRY);assert.doesNotMatch(off,JOIN);
  // A late payment already queued for an admin replaces the choice with the existing notice.
  await t.setFlags({seat_hold:true,late_payment:true,waitlist_notify:true,seat_hold_minutes:12});
  await t.db.prepare("INSERT INTO late_payments(id,application_id,order_id,payment_id,amount,payment_mode,reason,status,created_at) VALUES(?,?,?,?,?,?,?,?,?)").bind("late_g1test",a.id,"order_x","pay_G1Late01",175050,"live","hold_expired","pending_admin",new Date().toISOString()).run();
  const queued=await t.status(a);
  assert.doesNotMatch(queued,RETRY);assert.match(queued,/Please do not pay again/);
 }finally{await t.mf.dispose();}
});
