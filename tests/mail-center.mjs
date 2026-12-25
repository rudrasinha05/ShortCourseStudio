import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
// Staff mail centre: flag gate, auth, recipients, Resend batch payload, Reply-To, log.
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
import {Miniflare,createFetchMock} from "miniflare";
import {readFile,readdir} from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";
const root="dist/server",O="https://site.test",json={"content-type":"application/json"};
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(x=>/\.m?js$/.test(x)&&x!=="index.js")].map(x=>({type:"ESModule",path:root+"/"+x}));
const admin={"oai-authenticated-user-id":"admin","oai-authenticated-user-email":"admin@example.invalid"};
const student={"oai-authenticated-user-id":"s1","oai-authenticated-user-email":"s1@example.invalid"};

test("mail centre sends templated mail to chosen students",async()=>{
 const fm=createFetchMock();fm.disableNetConnect();
 const bodies=[],pending=[];
 fm.get("https://api.resend.com").intercept({path:"/emails/batch",method:"POST"}).reply(o=>{pending.push(new Response(o.body).text().then(r=>bodies.push(JSON.parse(r))));return {statusCode:200,data:{data:[]},responseOptions:{headers:json}};}).persist();
 const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],fetchMock:fm,
  bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid",RESEND_API_KEY:"k",TRANSACTIONAL_EMAIL_FROM:"Short Course Studio <support@notify.example.invalid>"}});
 try{
  const db=await mf.getD1Database("DB");
  for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())
   for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
  const now=new Date().toISOString();
  for(const [i,pay] of [[1,"paid"],[2,"unpaid"]])
   await db.prepare("INSERT INTO applications (id,token_hash,slug,batch,name,email,college,created_at,amount,payment_state) VALUES (?,?,?,?,?,?,?,?,?,?)").bind("SCS-T"+i,"h"+i,"c-by-horesh-sir","batch-1","Student "+i,"stu"+i+"@example.invalid","C",now,100,pay).run();
  const req=(p,data,h={})=>scopedFetch(mf,O+p,{method:data?"POST":"GET",headers:{...h,...(data?{"Content-Type":"application/x-www-form-urlencoded",Origin:O}:{})},body:data?new URLSearchParams(data).toString():undefined,redirect:"manual"});
  const setFlag=on=>db.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify({mail_center:on}),now).run();
  const form={template:"class",course:"c-by-horesh-sir",batch:"batch-1",audience:"paid",message:"Class moves to 8 pm.",from_name:"Rudra Sinha",reply_to:"rudra@glbitm.example",count:"1",confirm:"yes"};
  assert.equal((await req("/admin/mail/send",form,admin)).status,404,"flag off");
  await setFlag(true);
  assert.equal((await req("/admin/mail/send",form,student)).status,403,"student blocked");
  assert.match((await req("/admin/mail/send",{...form,confirm:""},admin)).headers.get("location"),/notice=confirm/);
  assert.match((await req("/admin/mail/send",{...form,count:"2"},admin)).headers.get("location"),/notice=confirm/,"count must match");
  assert.equal(bodies.length,0);
  const ok=await req("/admin/mail/send",form,admin);
  assert.match(ok.headers.get("location"),/notice=sent/);
  await Promise.all(pending);
  assert.equal(bodies.length,1);
  assert.equal(bodies[0].length,1,"only the paid student");
  const m=bodies[0][0];
  assert.deepEqual(m.to,["stu1@example.invalid"]);
  assert.equal(m.reply_to,"rudra@glbitm.example");
  assert.match(m.from,/^Rudra Sinha <support@notify\.example\.invalid>$/);
  assert.match(m.text,/Hello Student 1/);assert.match(m.text,/Class moves to 8 pm\./);
  const log=await db.prepare("SELECT sender,sent,recipients FROM mail_log").first();
  assert.deepEqual([log.sender,log.sent,log.recipients],["admin@example.invalid",1,1]);
  // Extra pasted emails on top of a filter: count still refers to the matching students.
  bodies.length=0;
  const extraRun=await req("/admin/mail/send",{...form,template:"notice",audience:"paid",emails:"me@example.invalid, bad-address",count:"1"},admin);
  assert.match(extraRun.headers.get("location"),/notice=sent/);
  await Promise.all(pending);
  assert.deepEqual(bodies[0].map(x=>x.to[0]).sort(),["me@example.invalid","stu1@example.invalid"]);
  // Only pasted emails, no course.
  bodies.length=0;
  const only=await req("/admin/mail/send",{template:"notice",message:"Test mail.",emails:"me@example.invalid",count:"0",confirm:"yes"},admin);
  assert.match(only.headers.get("location"),/notice=sent/);
  await Promise.all(pending);
  assert.deepEqual(bodies[0].map(x=>x.to[0]),["me@example.invalid"]);
  assert.equal((await req("/admin/mail",null,admin)).status,200);
 }finally{await mf.dispose();}
});
