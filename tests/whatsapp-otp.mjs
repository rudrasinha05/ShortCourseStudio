import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
const EXTRA={roll_no:"21CS1001",city:"Greater Noida",state:"Uttar Pradesh",pincode:"201310",address:"B-12, Sector Alpha, Greater Noida",college_address:"Plot 2, Knowledge Park III, Greater Noida",father_name:"Ramesh Kumar",mother_name:"Sunita Devi",alt_phone:"9123456780",leetcode_id:"leet_user",codechef_id:"chef_user",dob:"2004-05-17",gender:"male",graduation_year:"2028",career_goal:"Software developer",heard_from:"Friend or senior"};
const seen=[];let fail=true;
const origin="https://site.test",root="dist/server";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid",FAST2SMS_API_KEY:"test-key",FAST2SMS_WA_MESSAGE_ID:"9",FAST2SMS_WA_PHONE_NUMBER_ID:"555"},outboundService:async r=>{seen.push({url:r.url,auth:r.headers.get("authorization")});return new Response(JSON.stringify({status:fail,message:"x",request_id:"r1"}),{headers:{"content-type":"application/json"}});}});
const request=(path,headers={},opts={})=>mf.dispatchFetch(origin+path,{redirect:"manual",...opts,headers:{...headers,...opts.headers}});
const form=(path,data,cookie="")=>request(path,{...(cookie?{cookie}:{})},{method:"POST",headers:{origin,"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams(data)});
const multipart=async(path,data,cookie)=>{const f=new FormData();for(const [k,v] of Object.entries(data))f.set(k,v);const native=new Request(origin+path,{method:"POST",headers:{origin,cookie},body:f});return request(path,Object.fromEntries(native.headers),{method:"POST",body:await native.arrayBuffer()});};
const get=(path,cookie="")=>request(path,cookie?{cookie}:{});
const loc=r=>r.headers.get("location");
const cookie=r=>r.headers.getSetCookie().find(v=>v.startsWith("__Host-scs-active-portal="))?.split(";")[0];
const sha=t=>createHash("sha256").update(t).digest("hex");
const acct={full_name:"Wa Student",email:"wa@example.invalid",username:"wa.student",password:"Wa6$ngLongPw!x58"};
try{
 const db=await mf.getD1Database("DB");
 for(const file of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())
  for(const stmt of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(stmt.trim())await db.prepare(stmt.trim()).run();
 await seedFixtureCourses(db);
 const session=cookie(await form("/student/auth/signup",acct));assert.ok(session);
 const base={...EXTRA,consent:"yes",privacy_version:"2026-12-02",role:"student",next:"/student",college_type:"other",college_pick:"Galgotias University",programme:"B.Tech CSE",academic_year:"2"};
 await multipart("/profile/complete/save",{...base,phone:"98765 43210"},session);
 const id=(await db.prepare("SELECT id FROM student_accounts WHERE username=?").bind(acct.username).first()).id;
 assert.match(loc(await form("/profile/otp/send",{channel:"phone",next:"/student"},session)),/result=sent/);
 const u=new URL(seen.at(-1).url);
 assert.equal(u.hostname,"www.fast2sms.com");assert.equal(u.pathname,"/dev/whatsapp");
 assert.equal(u.searchParams.get("numbers"),"9876543210");assert.equal(u.searchParams.get("message_id"),"9");assert.equal(u.searchParams.get("phone_number_id"),"555");
 assert.match(u.searchParams.get("variables_values"),/^\d{6}$/);assert.equal(seen.at(-1).auth,"test-key");
 assert.ok(await db.prepare("SELECT 1 x FROM contact_otps WHERE student_id=? AND channel='phone'").bind(id).first());
 // Provider says status:false -> failed, and the stored code is removed.
 fail=false;await db.prepare("DELETE FROM contact_otps WHERE student_id=?").bind(id).run();
 assert.match(loc(await form("/profile/otp/send",{channel:"phone",next:"/student"},session)),/result=failed/);
 assert.equal(await db.prepare("SELECT 1 x FROM contact_otps WHERE student_id=? AND channel='phone'").bind(id).first(),null);
 console.log("PASS: Fast2SMS WhatsApp OTP send, failure handling.");
}finally{await mf.dispose();}
