import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
// Admin notification centre: admin only, counts what is waiting, lists recent activity.
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
import {Miniflare} from "miniflare";
import {readFile,readdir} from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";
const root="dist/server",O="https://site.test";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(x=>/\.m?js$/.test(x)&&x!=="index.js")].map(x=>({type:"ESModule",path:root+"/"+x}));
const admin={"oai-authenticated-user-id":"admin","oai-authenticated-user-email":"admin@example.invalid"};
const student={"oai-authenticated-user-id":"s1","oai-authenticated-user-email":"s1@example.invalid"};
test("admin notifications page",async()=>{
 const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid"}});
 try{
  const db=await mf.getD1Database("DB");
  for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())
   for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
  const get=(p,h)=>scopedFetch(mf,O+p,{headers:h,redirect:"manual"});
  assert.equal((await get("/admin/notifications")).headers.get("location"),"/admin/login");
  assert.equal((await get("/admin/notifications",student)).headers.get("location"),"/admin/login");
  const empty=await (await get("/admin/notifications",admin)).text();
  assert.match(empty,/Nothing is waiting/);
  const now=new Date().toISOString();
  await db.prepare("INSERT INTO applications (id,token_hash,slug,batch,name,email,college,created_at,amount,payment_state) VALUES ('SCS-AAAAAAAAAAAAAAAAAAA1','h','c-by-horesh-sir','batch-1','Nina Test','n@example.invalid','C',?,100,'paid')").bind(now).run();
  await db.prepare("INSERT INTO applicant_support (id,application_id,type,message,status,response,created_at,updated_at) VALUES ('sp1','SCS-AAAAAAAAAAAAAAAAAAA1','payment','help','open','',?,?)").bind(now,now).run();
  const res=await get("/admin/notifications",admin);assert.equal(res.status,200);
  const html=await res.text();
  assert.match(html,/3 items need your attention/);
  assert.match(html,/New applications waiting for review/);
  assert.match(html,/Open student support requests/);
  assert.match(html,/Nina Test applied for c-by-horesh-sir \(paid\)/);
  const ot=await (await get("/admin",admin)).text();assert.match(ot,/Notifications(<!-- -->)? ?(<!-- -->)?\(3\)/);
 const post=(p,data,h)=>scopedFetch(mf,O+p,{method:"POST",headers:{...h,"Content-Type":"application/x-www-form-urlencoded",Origin:O},body:new URLSearchParams(data).toString(),redirect:"manual"});
  assert.match(html,/Applications to review/);assert.match(html,/Nina Test/);
  const rv=await post("/forms/admin/review",{id:"SCS-AAAAAAAAAAAAAAAAAAA1",slug:"c-by-horesh-sir",review:"accepted",return:"notifications"},admin);
  assert.match(rv.headers.get("location"),/^\/admin\/notifications\?result=ok/);
  assert.equal((await db.prepare("SELECT review_state FROM applications WHERE id='SCS-AAAAAAAAAAAAAAAAAAA1'").first()).review_state,"accepted");
  const after=await (await get("/admin/notifications?result=ok",admin)).text();
  assert.match(after,/Review saved/);assert.match(after,/No applications are waiting/);
  assert.match(await (await get("/admin?section=students",admin)).text(),/need your attention|item need/);
 }finally{await mf.dispose();}
});
