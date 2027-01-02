import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
const root="dist/server";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid"}});
const admin={"oai-authenticated-user-id":"admin","oai-authenticated-user-email":"admin@example.invalid"};
const req=(path,data,headers={})=>scopedFetch(mf,"https://site.test"+path,{method:data?"POST":"GET",headers:{...headers,...(data?{"Content-Type":"application/x-www-form-urlencoded",Origin:"https://site.test"}:{})},body:data?new URLSearchParams(data).toString():undefined,redirect:"manual"});
const slug="python-for-data-analytics";
try{
 const db=await mf.getD1Database("DB");
 for(const file of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
 await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,?,'open','','online') ON CONFLICT(slug) DO UPDATE SET batch=excluded.batch,status='open',mode='online'").bind(slug,"batch-1").run();
 const app=(id,name,college,pay)=>db.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,payment_state,order_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)").bind(id,"h"+id,slug,"batch-1",name,id+"@example.com",college,new Date().toISOString(),100000,"verified",pay,"o"+id).run();
 await app("SCS-A1","Asha One","College X","paid");await app("SCS-A2","Bala Two","College X","paid");await app("SCS-A3","Chitra Three","College Y","paid");await app("SCS-A4","Dev Four","College Y","pending");
 // Only paid students show; filters work.
 let page=await (await req("/admin/batches?course="+slug,null,admin)).text();
 assert.match(page,/Create a batch from applicants/);assert.match(page,/Asha One/);assert.match(page,/Chitra Three/);assert.doesNotMatch(page,/Dev Four/);
 page=await (await req("/admin/batches?course="+slug+"&bcollege=College+Y",null,admin)).text();
 assert.match(page,/Chitra Three/);assert.doesNotMatch(page,/Asha One/);
 // Create batch 1 from two students.
 const make=(ids,extra={})=>scopedFetch(mf,"https://site.test/admin/batches/action",{method:"POST",headers:{...admin,"Content-Type":"application/x-www-form-urlencoded",Origin:"https://site.test"},body:new URLSearchParams([["op","createBatch"],["slug",slug],["start",""],["faculty",""],...ids.map(i=>["application",i])]).toString(),redirect:"manual"});
 let r=await make([]);assert.match(decodeURIComponent(r.headers.get("Location").replace(/\+/g," ")),/ok=0.*Select at least one/);
 r=await make(["SCS-A4"]);assert.match(decodeURIComponent(r.headers.get("Location").replace(/\+/g," ")),/ok=0/);
 r=await make(["SCS-A1","SCS-A2"]);assert.match(decodeURIComponent(r.headers.get("Location").replace(/\+/g," ")),/ok=1.*created with 2 students/);
 const b1=(await db.prepare("SELECT batch FROM applications WHERE id='SCS-A1'").first()).batch;
 assert.match(b1,/^[a-z0-9]+-b01$/);assert.equal((await db.prepare("SELECT batch FROM applications WHERE id='SCS-A2'").first()).batch,b1);
 assert.equal((await db.prepare("SELECT batch FROM applications WHERE id='SCS-A3'").first()).batch,"batch-1");
 assert.equal((await db.prepare("SELECT status FROM batch_archive WHERE slug=? AND batch=?").bind(slug,b1).first()).status,"running");
 // Already-assigned students cannot be put into a second batch; the left-out student makes batch 2.
 r=await make(["SCS-A1"]);assert.match(decodeURIComponent(r.headers.get("Location").replace(/\+/g," ")),/ok=0/);
 r=await make(["SCS-A3"]);assert.match(decodeURIComponent(r.headers.get("Location").replace(/\+/g," ")),/ok=1/);
 const b2=(await db.prepare("SELECT batch FROM applications WHERE id='SCS-A3'").first()).batch;
 assert.match(b2,/^[a-z0-9]+-b02$/);assert.notEqual(b1,b2);
 // The course keeps its own open intake batch.
 assert.equal((await db.prepare("SELECT batch FROM course_settings WHERE slug=?").bind(slug).first()).batch,"batch-1");
 page=await (await req("/admin/batches?course="+slug,null,admin)).text();
 assert.match(page,/Batches already running/);assert.match(page,new RegExp(b1.toUpperCase()));assert.match(page,new RegExp(b2.toUpperCase()));

 // Batch room: schedule, resources and certificates belong to the batch.
 const room=async(data)=>scopedFetch(mf,"https://site.test/admin/batches/room/action",{method:"POST",headers:{...admin,"Content-Type":"application/x-www-form-urlencoded",Origin:"https://site.test"},body:new URLSearchParams(data).toString(),redirect:"manual"});
 const roomPage=await (await req("/admin/batches/room?course="+slug+"&batch="+b1,null,admin)).text();
 assert.match(roomPage,/Batch room/);assert.match(roomPage,/Asha One/);assert.doesNotMatch(roomPage,/Chitra Three/);assert.match(roomPage,/Class schedule/);assert.match(roomPage,/Resources, slides and recordings/);
 assert.equal((await req("/admin/batches/room?course="+slug+"&batch=nope",null,admin)).status,404);
 const dec=r=>decodeURIComponent(r.headers.get("Location").replace(/\+/g," "));
 r=await room({op:"sessions",slug,batch:b1,sharedLive:"https://meet.example.com/room1",start1:"2099-01-10T18:00",end1:"2099-01-10T19:00",live1:"",replay1:""});
 assert.match(dec(r),/ok=1.*schedule saved/i);
 assert.equal((await db.prepare("SELECT starts_at FROM class_sessions WHERE slug=? AND batch=? AND day=1").bind(slug,b1).first()).starts_at,"2099-01-10T18:00");
 assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM class_sessions WHERE slug=? AND batch=?").bind(slug,"batch-1").first()).n,0,"the other batch is untouched");
 r=await room({op:"sessions",slug,batch:b1,start1:"2099-01-10T19:00",end1:"2099-01-10T18:00"});
 assert.match(dec(r),/ok=0/);
 r=await room({op:"materials",slug,batch:b1,recordingFields:"yes",resourceTitle1:"Notes",resourceUrl1:"https://example.com/notes",recordingUrl1:"https://example.com/rec1"});
 assert.match(dec(r),/ok=1.*Resources saved/);
 assert.equal((await db.prepare("SELECT resource_url FROM batch_learning_material WHERE slug=? AND batch=? AND day=1").bind(slug,b1).first()).resource_url,"https://example.com/notes");
 assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM batch_learning_material WHERE slug=? AND batch=?").bind(slug,b2).first()).n,0);
 r=await room({op:"certificates",slug,batch:b1});assert.match(dec(r),/ok=1.*0 certificates issued/);
 await db.prepare("INSERT INTO faculty_profiles(id,email,name,department,designation,active,created_at) VALUES (?,?,?,?,?,1,?)").bind("11111111-1111-4111-8111-111111111111","fac@example.com","Room Faculty","CSE","Assistant Professor",new Date().toISOString()).run();
 r=await room({op:"faculty",slug,batch:b1,faculty:"11111111-1111-4111-8111-111111111111"});assert.match(dec(r),/ok=1.*Instructor assigned/);
 assert.equal((await db.prepare("SELECT faculty_id FROM faculty_assignments WHERE slug=? AND batch=?").bind(slug,b1).first()).faculty_id,"11111111-1111-4111-8111-111111111111");
 assert.match(await (await req("/admin/batches/room?course="+slug+"&batch="+b1,null,admin)).text(),/Room Faculty/);
 assert.match(await (await req("/admin/batches/room?course="+slug+"&batch="+b1,null,admin)).text(),/Day tests/);
 r=await scopedFetch(mf,"https://site.test/forms/admin/control/assessment",{method:"POST",redirect:"manual",headers:{...admin,"Content-Type":"application/x-www-form-urlencoded",Origin:"https://site.test"},body:new URLSearchParams({slug,batch:b1,day:"1",title:"Day 1 quiz",questions:"Q: One?\nA) a\nB) b\nAnswer: A",pass:"50",minutes:"20"}).toString()});
 assert.match(r.headers.get("Location")||"",/saved/);
 assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM assessments WHERE slug=? AND batch=?").bind(slug,b1).first()).n,1,"a day test can be saved for a created batch");
 r=await room({op:"complete",slug,batch:b1});assert.match(dec(r),/ok=1.*completed/);
 assert.equal((await db.prepare("SELECT status FROM batch_archive WHERE slug=? AND batch=?").bind(slug,b1).first()).status,"completed");
 r=await room({op:"complete",slug,batch:b1});assert.match(dec(r),/ok=0/);
 assert.doesNotMatch(await (await req("/admin/batches?course="+slug,null,admin)).text(),/Asha One/,"students of a completed batch are not offered again");
 r=await room({op:"sessions",slug,batch:"batch-9"});assert.equal(r.status,404);
 console.log("PASS: create batches from applicants, many batches per course");
}finally{await mf.dispose();}
