import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";

const origin="https://site.test",root="dist/server";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")].map(f=>({type:"ESModule",path:root+"/"+f}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid",SCS_INITIAL_C_BATCH_OPEN:"1"}});
const admin={"oai-authenticated-user-id":"test-owner","oai-authenticated-user-email":"owner@example.invalid"};
const other={"oai-authenticated-user-id":"other","oai-authenticated-user-email":"other@example.invalid"};
const req=(path,headers=admin,opts={})=>scopedFetch(mf,origin+path,{redirect:"manual",...opts,headers:{...headers,...opts.headers}});
const body=async(path,headers=admin)=>(await req(path,headers)).text();
const post=(fields,headers=admin,source=origin)=>{const p=new URLSearchParams();for(const [k,v] of fields)p.append(k,v);return req("/admin/courses/bulk",headers,{method:"POST",headers:{origin:source,"content-type":"application/x-www-form-urlencoded"},body:p});};
try{
 const d=await mf.getD1Database("DB");
 for(const file of (await readdir("drizzle")).filter(p=>p.endsWith(".sql")).sort())
  for(const stmt of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(stmt.trim())await d.prepare(stmt.trim()).run();
 await seedFixtureCourses(d);
 for(const view of ["catalogue","admissions"]){
  const page=await body("/admin?section=courses&view="+view+(view==="admissions"?"&course=c-by-horesh-sir":""));
  assert.match(page,/data-bulk-all="courses"/,view);assert.match(page,/data-bulk-row="courses" data-slug="c-by-horesh-sir"/,view);
  assert.match(page,/data-title="C Programming"/,view);assert.match(page,/data-course-id="CP"/,view);
  assert.match(page,/Course ID: <code>CP<\/code>/,view);
 }
 const vis=async s=>(await d.prepare("SELECT visibility FROM course_catalogue WHERE slug=?").bind(s).first())?.visibility;
 const status=async s=>(await d.prepare("SELECT status FROM course_settings WHERE slug=?").bind(s).first())?.status;
 assert.equal((await post([["action","archived"],["slug","dbms"]],other)).status,403);
 assert.equal((await post([["action","archived"],["slug","dbms"]],admin,"https://evil.test")).status,403);
 const none=await post([["action","archived"],["slug","not a slug!"]]);assert.match(none.headers.get("location"),/courses-bulk-invalid/);
 const bad=await post([["action","delete-everything"],["slug","dbms"]]);assert.match(bad.headers.get("location"),/courses-bulk-invalid/);
 assert.equal(await status("c-by-horesh-sir"),"open");
 const close=await post([["action","close-applications"],["slug","c-by-horesh-sir"],["slug","dbms"]]);
 assert.match(close.headers.get("location"),/courses-bulk-saved&count=1/);
 assert.equal(await status("c-by-horesh-sir"),"closed");
 const reopen=await post([["action","open-applications"],["slug","c-by-horesh-sir"]]);
 assert.match(reopen.headers.get("location"),/courses-bulk-saved&count=1/);
 assert.equal(await status("c-by-horesh-sir"),"open");
 await post([["action","close-applications"],["slug","c-by-horesh-sir"]]);
 assert.equal(await status("c-by-horesh-sir"),"closed");
 const arch=await post([["action","archived"],["slug","dbms"],["slug","dbms"]]);
 assert.match(arch.headers.get("location"),/courses-bulk-saved&count=1/);
 assert.equal(await vis("dbms"),"archived");
 const pub=await post([["action","published"],["slug","dbms"]]);assert.match(pub.headers.get("location"),/courses-bulk-saved/);
 assert.equal(await vis("dbms"),"published");
 // Delete hides a course everywhere but keeps its records; restore brings it back as a draft.
 const del=await post([["action","deleted"],["slug","dbms"]]);assert.match(del.headers.get("location"),/courses-bulk-deleted&count=1/);
 assert.equal(await vis("dbms"),"deleted");
 assert.equal((await req("/courses/dbms",{})).status,404);
 assert.doesNotMatch(await (await req("/courses",{})).text(),/href="\/courses\/dbms"/);
 const gone=await body("/admin?section=courses&view=catalogue");assert.match(gone,/Deleted courses \((<!-- -->)?1/);assert.match(gone,/Restore as draft/);assert.doesNotMatch(gone,/data-bulk-row="courses" data-slug="dbms"/);
 assert.equal((await post([["action","deleted"],["slug","dbms"]],other)).status,403);
 const back=await post([["action","restore"],["slug","dbms"]]);assert.match(back.headers.get("location"),/courses-bulk-restored&count=1/);
 assert.equal(await vis("dbms"),"draft");
 await post([["action","published"],["slug","dbms"]]);
 assert.equal((await d.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE action='delete course'").first()).n,1);
 assert.equal((await d.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE action IN ('close applications','set catalogue visibility')").first()).n>=3,true);
}finally{await mf.dispose();}
