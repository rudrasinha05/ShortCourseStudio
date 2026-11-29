// Faculty and admin Google sign-in reuse the student Google client until they get dedicated credentials.
import {Miniflare} from "miniflare";
import {readFile,readdir} from "node:fs/promises";
import assert from "node:assert/strict";

const O="https://site.test",root="dist/server";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
async function run(bindings,check){
 const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid",...bindings}});
 try{
  const db=await mf.getD1Database("DB");
  for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())
   for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
  await check(mf);
 }finally{await mf.dispose();}
}
const text=async(mf,path)=>(await (await mf.dispatchFetch(O+path)).text()).replace(/<!--.*?-->/g,"");
const startUrl=async(mf,path)=>{const r=await mf.dispatchFetch(O+path,{redirect:"manual"});return new URL(r.headers.get("location"),O);};

// Nothing configured: no Google on either portal.
await run({},async mf=>{
 assert.doesNotMatch(await text(mf,"/faculty/login"),/Sign in with Google/);
 assert.match(await text(mf,"/admin/login"),/Google sign-in is not configured yet/);
});
// Only the student client (with pasted whitespace): both portals use it with their own redirect URI.
await run({STUDENT_GOOGLE_CLIENT_ID:" student-id \n",STUDENT_GOOGLE_CLIENT_SECRET:"student-secret\n"},async mf=>{
 assert.match(await text(mf,"/faculty/login"),/Sign in with Google/);
 assert.doesNotMatch(await text(mf,"/admin/login"),/Google sign-in is not configured yet/);
 const faculty=await startUrl(mf,"/faculty/auth/google/start?view=signin");
 assert.equal(faculty.hostname,"accounts.google.com");
 assert.equal(faculty.searchParams.get("client_id"),"student-id");
 assert.equal(faculty.searchParams.get("redirect_uri"),O+"/faculty/auth/google/callback");
 const admin=await startUrl(mf,"/admin/auth/google/start");
 assert.equal(admin.hostname,"accounts.google.com");
 assert.equal(admin.searchParams.get("client_id"),"student-id");
 assert.equal(admin.searchParams.get("redirect_uri"),O+"/admin/auth/google/callback");
});
// Dedicated credentials win over the student client; a half-set pair is ignored.
await run({STUDENT_GOOGLE_CLIENT_ID:"student-id",STUDENT_GOOGLE_CLIENT_SECRET:"student-secret",FACULTY_GOOGLE_CLIENT_ID:"faculty-id",FACULTY_GOOGLE_CLIENT_SECRET:"faculty-secret",ADMIN_GOOGLE_CLIENT_ID:"admin-id"},async mf=>{
 assert.equal((await startUrl(mf,"/faculty/auth/google/start?view=signin")).searchParams.get("client_id"),"faculty-id");
 assert.equal((await startUrl(mf,"/admin/auth/google/start")).searchParams.get("client_id"),"student-id");
});
console.log("shared google client: ok");
