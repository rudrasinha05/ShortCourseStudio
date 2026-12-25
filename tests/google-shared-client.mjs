import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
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
 await seedFixtureCourses(db);
  await check(mf);
 }finally{await mf.dispose();}
}
const text=async(mf,path)=>(await (await mf.dispatchFetch(O+path)).text()).replace(/<!--.*?-->/g,"");
const startUrl=async(mf,path)=>{const r=await mf.dispatchFetch(O+path,{redirect:"manual"});return new URL(r.headers.get("location"),O);};
const startWithCookie=async(mf,path)=>{
 const r=await mf.dispatchFetch(O+path,{redirect:"manual"});
 const url=new URL(r.headers.get("location"),O),cookie=r.headers.getSetCookie().map(c=>c.split(";")[0]).join("; ");
 return {url,cookie,state:url.searchParams.get("state")};
};

// Nothing configured: no Google on either portal.
await run({},async mf=>{
 assert.doesNotMatch(await text(mf,"/faculty/login"),/Sign in with Google/);
 assert.match(await text(mf,"/admin/login"),/Google sign-in is not configured yet/);
});
// Only the student client (with pasted whitespace): both portals use it, and return to the callback that client already has registered.
await run({STUDENT_GOOGLE_CLIENT_ID:" student-id \n",STUDENT_GOOGLE_CLIENT_SECRET:"student-secret\n"},async mf=>{
 assert.match(await text(mf,"/faculty/login"),/Sign in with Google/);
 assert.doesNotMatch(await text(mf,"/admin/login"),/Google sign-in is not configured yet/);
 const faculty=await startUrl(mf,"/faculty/auth/google/start?view=signin");
 assert.equal(faculty.hostname,"accounts.google.com");
 assert.equal(faculty.searchParams.get("client_id"),"student-id");
 assert.equal(faculty.searchParams.get("redirect_uri"),O+"/student/auth/google/callback");
 const admin=await startUrl(mf,"/admin/auth/google/start");
 assert.equal(admin.hostname,"accounts.google.com");
 assert.equal(admin.searchParams.get("client_id"),"student-id");
 assert.equal(admin.searchParams.get("redirect_uri"),O+"/student/auth/google/callback");
});
// The shared callback hands each portal's sign-in on to that portal, and an unknown state stays with the student flow.
await run({STUDENT_GOOGLE_CLIENT_ID:"student-id",STUDENT_GOOGLE_CLIENT_SECRET:"student-secret"},async mf=>{
 const callback=(state,cookie)=>mf.dispatchFetch(O+"/student/auth/google/callback?code=abc&state="+state,{redirect:"manual",headers:cookie?{cookie}:{}});
 const f=await startWithCookie(mf,"/faculty/auth/google/start?view=signin");
 const toFaculty=await callback(f.state,f.cookie);
 assert.equal(toFaculty.status,303);
 assert.equal(toFaculty.headers.get("location"),"/faculty/auth/google/callback?code=abc&state="+f.state);
 const a=await startWithCookie(mf,"/admin/auth/google/start");
 const toAdmin=await callback(a.state,a.cookie);
 assert.equal(toAdmin.status,303);
 assert.equal(toAdmin.headers.get("location"),"/admin/auth/google/callback?code=abc&state="+a.state);
 // Same state without the browser's own cookie is not handed on.
 const stray=await callback(f.state,"");
 assert.match(stray.headers.get("location")||"",/^\/login\?.*google-expired/);
 // A student flow still works as before.
 const st=await mf.dispatchFetch(O+"/student/auth/google/start",{redirect:"manual",method:"POST",headers:{origin:O,"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({return_to:"/student"})});
 assert.equal(new URL(st.headers.get("location"),O).searchParams.get("redirect_uri"),O+"/student/auth/google/callback");
});
// Dedicated credentials win over the student client; a half-set pair is ignored.
await run({STUDENT_GOOGLE_CLIENT_ID:"student-id",STUDENT_GOOGLE_CLIENT_SECRET:"student-secret",FACULTY_GOOGLE_CLIENT_ID:"faculty-id",FACULTY_GOOGLE_CLIENT_SECRET:"faculty-secret",ADMIN_GOOGLE_CLIENT_ID:"admin-id"},async mf=>{
 const own=await startUrl(mf,"/faculty/auth/google/start?view=signin");
 assert.equal(own.searchParams.get("client_id"),"faculty-id");
 assert.equal(own.searchParams.get("redirect_uri"),O+"/faculty/auth/google/callback");
 assert.equal((await startUrl(mf,"/admin/auth/google/start")).searchParams.get("client_id"),"student-id");
});
console.log("shared google client: ok");
