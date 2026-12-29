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


test("batch automation: launch from Batches, close at start, auto-complete, tick is idempotent",async()=>{
 const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
 const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid"}});
 const req=(path,headers={},opts={})=>scopedFetch(mf,O+path,{redirect:"manual",...opts,headers:{...headers,...opts.headers}});
 const html=async(path,headers={})=>(await(await req(path,headers)).text()).replaceAll("<!-- -->","");
 const loc=r=>r.headers.get("location")||"";
 const form=(path,fields,headers={})=>req(path,headers,{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded",origin:O},body:new URLSearchParams(fields)});
 const act=async(fields)=>{const r=await form("/admin/batches/action",fields,owner);assert.equal(r.status,303);const q=new URL(loc(r),O).searchParams;return {ok:q.get("ok")==="1",msg:q.get("msg")||""};};
 try{
  const db=await mf.getD1Database("DB");
  for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
  const extras=async(slug,batch)=>JSON.parse((await db.prepare("SELECT value FROM admin_settings WHERE key=?").bind("batch-plus:"+slug+":"+batch).first())?.value??"{}");
  const status=async slug=>(await db.prepare("SELECT status FROM course_settings WHERE slug=?").bind(slug).first())?.status;

  // The page and the launch step are administrator only.
  assert.notEqual((await req("/admin/batches")).status,200);
  assert.equal((await form("/admin/batches/action",{op:"launch",slug:"dbms"})).status,403);
  const page=await html("/admin/batches",owner);
  assert.match(page,/Announce a course for applications/);assert.match(page,/id="launch-wizard"/);assert.match(page,/Admission open/);

  // 1. Launch from the Batches section. A bad start is refused with a clear message.
  const bad=await act({op:"launch",slug:"dbms",batch:"batch-1",batchAction:"new",batchStart:""});
  assert.equal(bad.ok,false);assert.match(bad.msg,/close date/i);
  const ok=await act({op:"launch",slug:"dbms",batch:"batch-1",batchAction:"new",nextBatch:"",structuredSchedule:"1",batchStart:"2031-03-10T18:00",deliveryMode:"online",applicationLimit:"30",fee:"999",minStudents:"5",autoClose:"1",autoComplete:"1",openApplications:"no",opensAt:"2099-12-01T10:00",closesAt:"2099-12-31T10:00"});
  assert.equal(ok.ok,true,ok.msg);
  const made=(await db.prepare("SELECT batch FROM course_settings WHERE slug='dbms'").first()).batch;
  assert.notEqual(made,"batch-1");
  const x=await extras("dbms",made);
  assert.equal(x.autoClose,true);assert.equal(x.autoComplete,true);assert.equal(x.minStudents,5);
  assert.equal((await db.prepare("SELECT application_limit FROM batch_rules WHERE slug='dbms' AND batch=?").bind(made).first()).application_limit,30);

  // 2. An open batch must be closed before another launch.
  await db.prepare("UPDATE course_settings SET status='open' WHERE slug='dbms'").run();
  const again=await act({op:"launch",slug:"dbms",batch:made,batchAction:"new",batchStart:"2031-06-10T18:00",deliveryMode:"online"});
  assert.equal(again.ok,false);assert.match(again.msg,/Close applications/);

  // 3. Admission closes by itself once the batch has started (only when switched on).
  await db.prepare("UPDATE course_settings SET schedule='Starts 1 January 2020 at 6:00 PM IST' WHERE slug='dbms'").run();
  await form("/admin/batches/action",{op:"settings",slug:"dbms",batch:made,opensAt:"",minStudents:"",attendanceMin:"",autoClose:"",autoComplete:""},owner);
  await html("/admin/batches",owner);
  assert.equal(await status("dbms"),"open","off means the batch stays open");
  await act({op:"settings",slug:"dbms",batch:made,opensAt:"",minStudents:"",attendanceMin:"",autoClose:"1",autoComplete:"1"});
  await html("/admin/batches",owner);
  assert.equal(await status("dbms"),"closed");
  const after=await extras("dbms",made);
  assert.ok(after.closedAtStart);
  const stamp=after.closedAtStart;
  await html("/admin/batches",owner);
  assert.equal((await extras("dbms",made)).closedAtStart,stamp,"the step runs once");

  // 4. The batch completes by itself a day after the last class.
  await db.prepare("INSERT INTO class_sessions(slug,batch,day,starts_at,ends_at,live_url,replay_url) VALUES('dbms',?,1,'2020-01-02T18:00','2020-01-02T19:00','','')").bind(made).run();
  await html("/admin/batches",owner);
  const done=await extras("dbms",made);
  assert.ok(done.completedAt);
  assert.match(await html("/admin/batches?course=dbms",owner),/Completed/);
 }finally{await mf.dispose();}
});
