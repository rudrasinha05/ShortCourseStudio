import test from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {seedFixtureCourses} from "./helpers/seed-courses.mjs";

// Ops-readiness regression tests: health endpoint, error pages and graceful degradation
// when every optional secret is missing. No credentials, no real notifications.
const root="dist/server",origin="https://site.test";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const make=(withDb)=>new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],...(withDb?{d1Databases:["DB"]}:{}),bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid"}});
async function migrate(mf){
 const db=await mf.getD1Database("DB");
 for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
}
const get=(mf,path,init={})=>mf.dispatchFetch(origin+path,{redirect:"manual",...init});
const leaks=/stack|node_modules|SQLITE|D1_ERROR|Missing data binding|\.ts:\d|at async|RAZORPAY|rzp_|secret/i;

test("health endpoint reports ok with a database and leaks nothing",async()=>{
 const mf=make(true);
 try{
  await migrate(mf);
  const r=await get(mf,"/api/health");
  assert.equal(r.status,200);
  assert.match(r.headers.get("cache-control")??"",/no-store/);
  assert.deepEqual(await r.json(),{status:"ok"});
  // Cross-site fetch metadata must not block an uptime probe.
  const r2=await get(mf,"/api/health",{headers:{"sec-fetch-site":"cross-site"}});
  assert.equal(r2.status,200);
 }finally{await mf.dispose();}
});

test("health endpoint degrades to 503 without a database and exposes no detail",async()=>{
 const mf=make(false);
 try{
  const r=await get(mf,"/api/health");
  assert.equal(r.status,503);
  const text=await r.text();
  assert.deepEqual(JSON.parse(text),{status:"degraded"});
  assert.doesNotMatch(text,leaks);
 }finally{await mf.dispose();}
});

test("404 and API error responses do not leak internals",async()=>{
 const mf=make(true);
 try{
  await migrate(mf);
  const nf=await get(mf,"/definitely-not-a-page-xyz");
  assert.equal(nf.status,404);
  const html=await nf.text();
  assert.match(html,/Page not found/);
  assert.doesNotMatch(html,leaks);
  const api=await get(mf,"/api/not-a-route");
  assert.equal(api.status,404);
  assert.doesNotMatch(await api.text(),leaks);
 }finally{await mf.dispose();}
});

test("public pages and secret-gated endpoints degrade gracefully with no optional secrets set",async()=>{
 const mf=make(true);
 try{
  await migrate(mf);
  for(const p of ["/","/courses","/status","/faq","/help","/privacy","/terms","/contact","/sitemap.xml","/robots.txt"]){
   const r=await get(mf,p);
   assert.ok(r.status<500,p+" returned "+r.status);
   await r.arrayBuffer();
  }
  // Webhook and reminder job refuse (never crash) when their secrets are not configured.
  const hook=await get(mf,"/api/payments/webhook",{method:"POST",headers:{"content-type":"application/json"},body:"{}"});
  assert.ok([401,503].includes(hook.status),"webhook "+hook.status);
  const job=await get(mf,"/jobs/class-reminders",{method:"POST"});
  assert.ok(job.status>=400&&job.status<500||job.status===503,"reminder job "+job.status);
  // Admin API stays closed without ADMIN_PASSWORD.
  const admin=await get(mf,"/api/admin");
  assert.equal(admin.status,401);
 }finally{await mf.dispose();}
});

test("global and route error boundaries exist and show only a reference digest",async()=>{
 const g=await readFile("app/global-error.tsx","utf8"),e=await readFile("app/error.tsx","utf8"),n=await readFile("app/not-found.tsx","utf8");
 for(const src of [g,e]){assert.doesNotMatch(src,/error\.(message|stack)/);}
 assert.match(e,/error\?\.digest/);
 assert.match(n,/Page not found/);
});

test("server logging never prints request bodies, emails or secrets",async()=>{
 const files=["app/api/[...path]/route.ts","app/forms/[...action]/route.ts","lib/passwords.ts"];
 for(const f of files){
  const src=await readFile(f,"utf8");
  for(const m of src.matchAll(/console\.(?:log|error|warn)\(([^\n]*)\)/g))assert.doesNotMatch(m[1].replace(/"[^"]*"/g,""),/\b(?:body|raw|email|password|token|secret|data)\b/i,f+": "+m[0]);
 }
});

test("every env binding the code reads is listed in the ops inventory",async()=>{
 const doc=await readFile("docs/audit/ops-readiness.md","utf8");
 const names=new Set();
 for(const f of (await readdir("lib")).filter(x=>/\.tsx?$/.test(x)))
  for(const m of (await readFile("lib/"+f,"utf8")).matchAll(/(?:cfg|settings|env|\bs)(?:\(\))?\??\.([A-Z][A-Z0-9]+(?:_[A-Z0-9]+)+)/g))names.add(m[1]);
 for(const n of names)assert.ok(doc.includes("`"+n+"`"),"missing from docs/audit/ops-readiness.md: "+n);
});
