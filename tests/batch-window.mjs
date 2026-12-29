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
const slug="python-for-data-analytics",batch="batch-1";
const ist=ms=>new Date(ms+330*60000).toISOString().slice(0,16);
try{
 const db=await mf.getD1Database("DB");
 for(const file of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
 await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,?,'soon','','') ON CONFLICT(slug) DO UPDATE SET status='soon',schedule='',mode=''").bind(slug,batch).run();
 const days=Object.fromEntries(Array.from({length:5},(_,i)=>["topic"+i,"Topic "+(i+1)]).concat(Array.from({length:5},(_,i)=>["practical"+i,"Practical work "+(i+1)])));
 const base={slug,batch,title:"Python for Data Analytics",blurb:"A short practical course on data analysis.",outcome:"Analyse data with Python.",dayTotal:"5",...days,structuredSchedule:"1",batchStart:"",deliveryMode:"",venue:"",windowForm:"1",status:"soon"};
 const page=await (await req("/admin?section=courses&view=syllabus&course="+slug,null,admin)).text();
 assert.match(page,/aria-label="Batch flow"/);assert.match(page,/Students enrolled/);assert.match(page,/Batch ID: /);
 assert.match(page,/Applications open from \(IST\)/);assert.match(page,/Applications close on \(IST\)/);
 // 1. Dates are saved without a class start date or delivery mode.
 const now=Date.now();
 let r=await req("/forms/admin/course",{...base,opensAt:ist(now+3*86400000),closesAtWindow:ist(now+10*86400000)},admin);
 assert.doesNotMatch(r.headers.get("Location"),/window-|invalid|schedule/);
 assert.equal((await db.prepare("SELECT closes_at FROM batch_rules WHERE slug=? AND batch=?").bind(slug,batch).first()).closes_at.slice(0,10),new Date(now+10*86400000).toISOString().slice(0,10));
 // 2. Closing must come after opening.
 r=await req("/forms/admin/course",{...base,opensAt:ist(now+5*86400000),closesAtWindow:ist(now+4*86400000)},admin);
 assert.match(r.headers.get("Location"),/window-order/);
 // 3. Opening without a class start date or mode works, and the open time opens it by itself.
 r=await req("/forms/admin/course",{...base,opensAt:ist(now-3600000),closesAtWindow:ist(now+30*3600000)},admin);
 assert.doesNotMatch(r.headers.get("Location"),/window-|invalid/);
 const course=await (await req("/courses/"+slug)).text();
 assert.equal((await db.prepare("SELECT status FROM course_settings WHERE slug=?").bind(slug).first()).status,"open");
 assert.match(course,/Start application/);
 assert.match(course,/To be announced after applications close/);
 // 4. In the last 2 days a countdown to the deadline shows.
 assert.match(course,/Applications close in/);
 // 5. With more than 2 days left there is no countdown.
 await req("/forms/admin/course",{...base,status:"open",opensAt:"",closesAtWindow:ist(now+9*86400000)},admin);
 assert.doesNotMatch(await (await req("/courses/"+slug)).text(),/Applications close in/);
 // 6. A new batch can be launched without a class start date; its ID is generated from the course ID.
 await db.prepare("UPDATE course_settings SET status='closed' WHERE slug=?").bind(slug).run();
 r=await req("/admin/batches/action",{op:"launch",slug,batch,batchAction:"new",nextBatch:"",structuredSchedule:"1",batchStart:"",deliveryMode:"",venue:"",fee:"",applicationLimit:"0",closesAt:"",paymentPaused:"no",faculty:"",openApplications:"no"},admin);
 assert.equal(r.status,303);
 assert.equal((await db.prepare("SELECT batch FROM course_settings WHERE slug=?").bind(slug).first()).batch,batch,"a batch without an application window is refused");
 r=await req("/admin/batches/action",{op:"launch",slug,batch,batchAction:"new",nextBatch:"",structuredSchedule:"1",batchStart:"",deliveryMode:"",venue:"",fee:"",applicationLimit:"0",opensAt:"2099-12-01T10:00",closesAt:"2099-12-31T10:00",paymentPaused:"no",faculty:"",openApplications:"no"},admin);
 assert.equal((await db.prepare("SELECT batch FROM course_settings WHERE slug=?").bind(slug).first()).batch,batch,"a course announced without online/offline mode is refused");
 r=await req("/admin/batches/action",{op:"launch",slug,batch,batchAction:"new",nextBatch:"",structuredSchedule:"1",batchStart:"",deliveryMode:"online",venue:"",fee:"",applicationLimit:"0",opensAt:"2099-12-01T10:00",closesAt:"2099-12-31T10:00",paymentPaused:"no",faculty:"",openApplications:"no"},admin);
 assert.equal(r.status,303);
 const fresh=await db.prepare("SELECT batch,schedule,status FROM course_settings WHERE slug=?").bind(slug).first();
 assert.match(fresh.batch,/^[a-z0-9]+-b\d{2}$/);assert.equal(fresh.schedule,"");assert.equal(fresh.status,"soon");
 console.log("PASS: batch window dates, optional class start, auto open, 2-day deadline countdown, launch without class date");
}finally{await mf.dispose();}
