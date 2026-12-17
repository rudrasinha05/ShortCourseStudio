import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";

const origin="https://site.test",root="dist/server";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")].map(f=>({type:"ESModule",path:root+"/"+f}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid"}});
const admin={"oai-authenticated-user-id":"admin","oai-authenticated-user-email":"admin@example.invalid"};
const student={"oai-authenticated-user-id":"student","oai-authenticated-user-email":"test@example.invalid","scs-active-portal":"student"};
const req=(path,headers,data)=>scopedFetch(mf,origin+path,{method:data?"POST":"GET",redirect:"manual",headers:{...headers,...(data?{"Content-Type":"application/x-www-form-urlencoded",Origin:origin}:{})},body:data?new URLSearchParams(data).toString():undefined});
const slug="c-by-horesh-sir",batch="batch-1";
const good="Q: One?\nA) a\nB) b\nAnswer: A";
try{
 const d=await mf.getD1Database("DB");
 for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await d.prepare(s.trim()).run();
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
 console.log("course-days ok");
}finally{await mf.dispose();}
