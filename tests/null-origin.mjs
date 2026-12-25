import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";

// Pages served with Referrer-Policy: no-referrer (/faculty, /profile) make Chrome send the text
// "null" as Origin on same-origin form posts. Every form endpoint must accept that when
// Sec-Fetch-Site is same-origin, and still reject cross-site or foreign origins.
const root="dist/server",origin="https://site.test";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid"}});
const post=(path,headers)=>mf.dispatchFetch(origin+path,{method:"POST",redirect:"manual",headers:{"content-type":"application/x-www-form-urlencoded",...headers},body:new URLSearchParams({username:"nobody",email:"nobody@example.invalid",password:"wrong-password-synthetic"})});
const paths=["/session/logout","/student/auth/signin","/faculty/auth/signin","/admin/auth/password"];
try{
 const db=await mf.getD1Database("DB");
 for(const file of (await readdir("drizzle")).filter(name=>name.endsWith(".sql")).sort())
  for(const sql of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(sql.trim())await db.prepare(sql.trim()).run();
 await seedFixtureCourses(db);
 for(const path of paths){
  const ok=await post(path,{origin:"null","sec-fetch-site":"same-origin"});
  assert.notEqual(ok.status,403,path+" must accept Origin: null from the same site");
  assert.equal((await post(path,{origin:"null","sec-fetch-site":"cross-site"})).status,403,path+" cross-site");
  assert.equal((await post(path,{origin:"https://evil.invalid","sec-fetch-site":"same-site"})).status,403,path+" foreign origin");
 }
 console.log("PASS: same-site form posts with Origin: null are accepted; cross-site and foreign origins are rejected.");
}finally{await mf.dispose();}
