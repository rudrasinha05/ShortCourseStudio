// Audit area D: deploy-order safety. If the new code is live before the new migrations (or a migration is
// still pending), the main pages must keep working on a database that is still at the 0047 schema.
import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
const root="dist/server",O="https://site.test";
const owner={"oai-authenticated-user-id":"admin","oai-authenticated-user-email":"admin@example.invalid"};
test("new code on a database still at 0047: public, student and admin pages do not crash",async()=>{
 const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
 const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid"}});
 try{
  const db=await mf.getD1Database("DB");
  for(const f of (await readdir("drizzle")).filter(x=>/^\d{4}_/.test(x)&&x.slice(0,4)<="0047"&&x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
  await seedFixtureCourses(db);
  await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES ('python-for-data-analytics','batch-1','open','x','Online')").run();
  const bad=[];
  for(const path of ["/","/courses","/courses/python-for-data-analytics","/apply?course=python-for-data-analytics","/sitemap.xml","/faq","/refund-policy","/admin","/admin/batches","/admin/programmes","/admin/payments/flags","/admin?section=courses&view=catalogue","/student","/faculty"]){
   const r=await scopedFetch(mf,O+path,{redirect:"manual",headers:owner});
   if(r.status>=500)bad.push(path+" "+r.status);
  }
  console.log("SKEW-RESULT "+JSON.stringify(bad));
  assert.deepEqual(bad,[],"pages that fail on an un-migrated database");
 }finally{await mf.dispose();}
});
