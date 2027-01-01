// The "Powered by GL Bajaj" institution strip under the navbar is removed on student dashboard pages and kept everywhere else (e.g. STEP pages).
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
import {seedFixtureCourses} from "./helpers/seed-courses.mjs";

const root="dist/server",origin="https://site.test";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid"}});
const student={"oai-authenticated-user-id":"stu-strip","oai-authenticated-user-email":"strip.student@example.invalid"};
const get=(path,headers={})=>scopedFetch(mf,origin+path,{headers,redirect:"manual"});
const headerOf=html=>html.match(/<header class="top">.*?<\/header>/s)?.[0]??"";
try{
 const db=await mf.getD1Database("DB");
 for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
 await db.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,class_access,payment_state,order_id,student_user_id) VALUES ('SCS-STRIP1','h','python-for-data-analytics','batch-1','Strip Student','strip.student@example.invalid','Sample College',?,100000,'accepted',1,'paid','o1','stu-strip')").bind(new Date().toISOString()).run();

 // Student dashboard pages: the navbar stays, the strip is gone.
 let checked=0;
 for(const path of ["/student","/student?view=courses","/student/notifications","/student/data"]){
  const r=await get(path,student);
  // Sub-pages that need a finished profile redirect a bare test student; the dashboard itself must render.
  if(r.status!==200){assert.ok(path.startsWith("/student/"),path+" status "+r.status);continue;}
  checked++;
  const header=headerOf(await r.text());
  assert.match(header,/class="brand"/,path+" still has the navbar");
  assert.doesNotMatch(header,/institution-strip|Powered by|gl-bajaj-emblem/,path+" must not show the GL Bajaj strip");
 }
 assert.ok(checked>=2,"dashboard pages were actually rendered");
 // Everywhere else the strip is unchanged: public catalogue, a course page, the STEP programme page, about.
 for(const path of ["/courses","/courses/python-for-data-analytics","/programs/step","/about"]){
  const r=await get(path);
  assert.equal(r.status,200,path+" status");
  const header=headerOf(await r.text());
  assert.match(header,/class="institution-strip"/,path+" keeps the GL Bajaj strip");
  assert.match(header,/Powered by<\/span><strong>GL Bajaj/,path+" keeps the GL Bajaj mark");
 }
 console.log("PASS: GL Bajaj strip hidden on student dashboard pages, kept on public and STEP pages");
}finally{await mf.dispose();}
