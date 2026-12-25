import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";

const origin="https://site.test",root="dist/server";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")].map(f=>({type:"ESModule",path:root+"/"+f}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid"}});
const admin={"oai-authenticated-user-id":"admin","oai-authenticated-user-email":"admin@example.invalid"};
const student={"oai-authenticated-user-id":"student","oai-authenticated-user-email":"test@example.invalid","scs-active-portal":"student"};
const req=(path,headers,data)=>scopedFetch(mf,origin+path,{method:data?"POST":"GET",redirect:"manual",headers:{...headers,...(data?{"Content-Type":"application/x-www-form-urlencoded",Origin:origin}:{})},body:data?new URLSearchParams(data).toString():undefined});
const slug="c-by-horesh-sir",batch="batch-1";
const good="Q: One?\nA) a\nB) b\nAnswer: A";
try{
 const d=await mf.getD1Database("DB");
 for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await d.prepare(s.trim()).run();
 await seedFixtureCourses(d);
 await d.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES(?,?,'x')").bind("course-teaching-details:"+slug,JSON.stringify({hours:12,lectures:8})).run();
 await d.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,?,'open','Starts soon','Online') ON CONFLICT(slug) DO NOTHING").bind(slug,batch).run();
 const page=(await (await req("/admin?section=classes&view=resources&course="+slug,admin)).text()).replaceAll("<!-- -->","");
 assert.match(page,/8 class days/);assert.match(page,/Day 8/);assert.doesNotMatch(page,/Day 9[^0-9]/);
 assert.match(page,/name="assignmentUrl99"/);assert.doesNotMatch(page,/name="assignmentUrl9"/);
 const saved=await req("/forms/admin/control/materials",admin,{slug,batch,resourceTitle8:"Notes",resourceUrl8:"https://example.invalid/notes",assignmentTitle99:"Final",assignmentUrl99:"https://www.codechef.com/START1"});
 assert.match(saved.headers.get("Location"),/controlMessage=saved/);
 const rows=(await d.prepare("SELECT day FROM batch_learning_material WHERE slug=? ORDER BY day").bind(slug).all()).results.map(r=>r.day);
 assert.deepEqual(rows,[1,2,3,4,5,6,7,8,99]);
 const t=await req("/forms/admin/control/assessment",admin,{slug,batch,day:"8",title:"Day 8 quiz",questions:good,pass:"50",minutes:"20"});
 assert.match(t.headers.get("Location"),/controlMessage=saved/);
 assert.equal((await d.prepare("SELECT title FROM assessments WHERE slug=? AND day=8").bind(slug).first()).title,"Day 8 quiz");
 // Slides are uploaded (not linked), the recording link is a field, and the day card has no assignment field.
 assert.doesNotMatch(page,/name="assignmentUrl1"/);assert.match(page,/name="slidesFile1"/);assert.match(page,/name="recordingUrl1"/);
 const up=async(file,extra={})=>{const fd=new FormData();for(const [k,v] of Object.entries({slug,batch,recordingFields:"yes",onlyDay:"1",recordingUrl1:"https://webex.example.invalid/r1",...extra}))fd.set(k,v);if(file)fd.set("slidesFile1",file);const r=new Request(origin+"/forms/admin/control/materials",{method:"POST",body:fd});return scopedFetch(mf,r.url,{method:"POST",redirect:"manual",headers:{...admin,Origin:origin,"Content-Type":r.headers.get("Content-Type")},body:await r.arrayBuffer()});};
 assert.match((await up(new File([new Uint8Array([0x50,0x4b,3,4,1,2,3,4,5,6])],"day1.pptx"),{slidesTitle1:"Day 1 deck"})).headers.get("Location"),/controlMessage=saved/);
 assert.match((await up(new File([new Uint8Array([1,2,3,4,5,6,7,8,9])],"evil.pptx"))).headers.get("Location"),/controlMessage=invalid/);
 const row=await d.prepare("SELECT slides_title,slides_url FROM batch_learning_material WHERE slug=? AND day=1").bind(slug).first();
 assert.equal(row.slides_title,"Day 1 deck");assert.match(row.slides_url,/^\/api\/class-slides\?/);
 assert.equal((await d.prepare("SELECT replay_url FROM class_sessions WHERE slug=? AND day=1").bind(slug).first()).replay_url,"https://webex.example.invalid/r1");
 const dl=await req(row.slides_url,admin);assert.equal(dl.status,200);assert.equal(new Uint8Array(await dl.arrayBuffer())[0],0x50);
 assert.equal((await req(row.slides_url,student)).status,404);
 assert.equal((await req(row.slides_url,{})).status,404);
 // A saved file is kept when the form is saved again without a new upload; "remove" clears it.
 await up(undefined);assert.match((await d.prepare("SELECT slides_url FROM batch_learning_material WHERE slug=? AND day=1").bind(slug).first()).slides_url,/class-slides/);
 await up(undefined,{slidesRemove1:"yes"});assert.equal((await d.prepare("SELECT slides_url FROM batch_learning_material WHERE slug=? AND day=1").bind(slug).first()).slides_url,"");
 // Day tabs: one panel per day with its own Save button; saving one day leaves the others alone.
 assert.match(page,/role="tablist"/);assert.match(page,/Save Day 8/);assert.match(page,/Save final assessment/);
 await up(new File([new Uint8Array([0x50,0x4b,3,4,1,2,3,4,5,6])],"d1.pptx"),{slidesTitle1:"Keep me"});
 const only=await req("/forms/admin/control/materials",admin,{slug,batch,onlyDay:"2",resourceTitle2:"Only day 2",resourceUrl2:"https://example.invalid/two"});
 assert.match(only.headers.get("Location"),/controlMessage=saved/);
 assert.equal((await d.prepare("SELECT resource_title FROM batch_learning_material WHERE slug=? AND day=2").bind(slug).first()).resource_title,"Only day 2");
 assert.equal((await d.prepare("SELECT slides_title FROM batch_learning_material WHERE slug=? AND day=1").bind(slug).first()).slides_title,"Keep me");
 assert.equal((await d.prepare("SELECT resource_title FROM batch_learning_material WHERE slug=? AND day=8").bind(slug).first()).resource_title,"Notes");
 console.log("course-days ok");
}finally{await mf.dispose();}
