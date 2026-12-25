import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
const EXTRA={roll_no:"21CS1001",city:"Greater Noida",state:"Uttar Pradesh",pincode:"201310",address:"B-12, Sector Alpha, Greater Noida",college_address:"Plot 2, Knowledge Park III, Greater Noida",father_name:"Ramesh Kumar",mother_name:"Sunita Devi",alt_phone:"9123456780",leetcode_id:"leet_user",codechef_id:"chef_user",dob:"2004-05-17",gender:"male",graduation_year:"2028",career_goal:"Software developer",heard_from:"Friend or senior"};
const origin="https://site.test",root="dist/server";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid"}});
const request=(path,headers={},opts={})=>mf.dispatchFetch(origin+path,{redirect:"manual",...opts,headers:{...headers,...opts.headers}});
const form=(path,data,cookie="")=>request(path,{...(cookie?{cookie}:{})},{method:"POST",headers:{origin,"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams(data)});
const multipart=async(path,data,cookie)=>{const f=new FormData();for(const [k,v] of Object.entries(data))f.set(k,v);const native=new Request(origin+path,{method:"POST",headers:{origin,cookie},body:f});return request(path,Object.fromEntries(native.headers),{method:"POST",body:await native.arrayBuffer()});};
const get=(path,cookie="")=>request(path,cookie?{cookie}:{});
const loc=r=>r.headers.get("location");
const cookie=r=>r.headers.getSetCookie().find(v=>v.startsWith("__Host-scs-active-portal="))?.split(";")[0];
const sha=t=>createHash("sha256").update(t).digest("hex");
const acct={full_name:"Otp Student",email:"otp@example.invalid",username:"otp.student",password:"Ot9$pLongPw!x37"};
try{
 const db=await mf.getD1Database("DB");
 for(const file of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())
  for(const stmt of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(stmt.trim())await db.prepare(stmt.trim()).run();
 await seedFixtureCourses(db);
 const up=await form("/student/auth/signup",acct);const session=cookie(up);assert.ok(session);
 const id=(await db.prepare("SELECT id FROM student_accounts WHERE username=?").bind(acct.username).first()).id;
 // Duplicate email is refused; login works by username and by email.
 assert.match(loc(await form("/student/auth/signup",{...acct,username:"someone.else"})),/email-taken/);
 assert.ok(cookie(await form("/student/auth/signin",{username:acct.email.toUpperCase(),password:acct.password})));
 assert.ok(cookie(await form("/student/auth/signin",{username:acct.username,password:acct.password})));
 assert.match(loc(await form("/student/auth/signin",{username:acct.email,password:"wrong-password-1"})),/invalid-login/);
 // Username availability and the single merged college field.
 assert.deepEqual(await(await get("/profile/username?u=otp.student")).json(),{available:false,reason:"taken"});
 assert.deepEqual(await(await get("/profile/username?u=free.name")).json(),{available:true,reason:"ok"});
 assert.equal((await(await get("/profile/username?u=a")).json()).reason,"format");
 // Profile form: no intro paragraph, Greater Noida list, required mobile.
 const page=await(await get("/profile/complete?role=student&next=%2Fstudent",session)).text();
 assert.doesNotMatch(page,/These details help prefill course applications/);
 assert.match(page,/Galgotias University/);assert.match(page,/Sharda University/);assert.match(page,/Other — my college is not listed/);
assert.doesNotMatch(page,/College category/);
 assert.match(page,/GL Bajaj Institute of Technology and Management/);
 assert.match(page,/Mobile number (?:<!-- -->)?\*/);
 assert.match(page,/Username/);
 const base={...EXTRA,consent:"yes",privacy_version:"2026-12-02",role:"student",next:"/student",college_type:"other",college_pick:"Galgotias University",programme:"B.Tech CSE",academic_year:"2"};
 assert.match(loc(await multipart("/profile/complete/save",{...base,phone:""},session)),/error=phone/);
 assert.match(loc(await multipart("/profile/complete/save",{...base,phone:"12345",college_pick:"Galgotias University"},session)),/error=phone/);
 assert.match(loc(await multipart("/profile/complete/save",{...base,phone:"9876543210",college_pick:"Not A Real College"},session)),/error=academic/);
 assert.match(loc(await multipart("/profile/complete/save",{...base,phone:"98765 43210",consent:""},session)),/error=consent/);
 const saved=await multipart("/profile/complete/save",{...base,phone:"98765 43210"},session);
 assert.equal(saved.status,303);
 const row=await db.prepare("SELECT college_name,phone FROM student_onboarding WHERE student_id=?").bind(id).first();
 assert.equal(row.college_name,"Galgotias University");
 const bajaj=await multipart("/profile/complete/save",{...base,phone:"9876543210",college_pick:"__glbajaj",college_type:"other"},session);
 assert.equal(bajaj.status,303);
 assert.equal((await db.prepare("SELECT college_type FROM student_onboarding WHERE student_id=?").bind(id).first()).college_type,"glbajaj");
 await multipart("/profile/complete/save",{...base,phone:"98765 43210"},session);
 // Banner shows while incomplete only when delivery is configured; here neither channel is set up, so the profile counts as complete.
 const home=await(await get("/student",session)).text();
 assert.doesNotMatch(home,/Your profile is incomplete/);
 assert.match(home,/class="notify-nav" href="\/student\/notifications"/);
 assert.ok(home.indexOf('notify-nav')<home.indexOf('profile-nav'));
 // Sending a code without a provider reports it plainly.
 assert.match(loc(await form("/profile/otp/send",{channel:"email",next:"/student"},session)),/result=unavailable/);
 // Verifying: seed a known code, check wrong then right.
 const put=(channel,target,code)=>db.prepare("INSERT OR REPLACE INTO contact_otps(student_id,channel,target,code_hash,expires_at,attempts,sent_at) VALUES(?,?,?,?,?,0,?)").bind(id,channel,target,sha(id+":"+channel+":"+target+":"+code),Date.now()+600000,Date.now()).run();
 await put("email",acct.email,"123456");
 assert.match(loc(await form("/profile/otp/verify",{channel:"email",code:"000000",next:"/student"},session)),/result=wrong/);
 assert.match(loc(await form("/profile/otp/verify",{channel:"email",code:"123456",next:"/student"},session)),/result=verified/);
 assert.ok((await db.prepare("SELECT email_verified_at FROM student_onboarding WHERE student_id=?").bind(id).first()).email_verified_at);
 await put("phone","+919876543210","654321");
 for(let i=0;i<5;i++)await form("/profile/otp/verify",{channel:"phone",code:"111111",next:"/student"},session);
 assert.match(loc(await form("/profile/otp/verify",{channel:"phone",code:"654321",next:"/student"},session)),/result=locked/);
 await put("phone","+919876543210","654321");
 assert.match(loc(await form("/profile/otp/verify",{channel:"phone",code:"654321",next:"/student"},session)),/result=verified/);
 assert.equal((await db.prepare("SELECT verified_phone FROM student_onboarding WHERE student_id=?").bind(id).first()).verified_phone,"+919876543210");
 assert.equal((await form("/profile/otp/verify",{channel:"email",code:"123456"},session).then(r=>r.status)),303);
 assert.equal((await request("/profile/otp/verify",{},{method:"POST",headers:{origin,"content-type":"application/x-www-form-urlencoded"},body:"channel=email&code=1"})).status,401);
 // Notifications page: welcome, profile saved and verification notices, mark read.
 const notes=await(await get("/student/notifications",session)).text();
 assert.match(notes,/Welcome to Short Course Studio/);assert.match(notes,/Profile saved/);assert.match(notes,/Email verified/);assert.match(notes,/Mobile number verified/);
 assert.match(await(await get("/student",session)).text(),/aria-label="Notifications, 4 unread"/);
 assert.equal((await form("/student/notifications/read",{},session)).status,303);
 assert.match(await(await get("/student",session)).text(),/aria-label="Notifications"/);
 assert.equal((await get("/student/notifications")).status,307);
 console.log("PASS: email/username login, Greater Noida college list, required mobile, OTP verification, notifications.");
}finally{await mf.dispose();}
