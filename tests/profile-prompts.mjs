import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
// The profile form: honest labels, problems shown on the form (not a plain-text dead end),
// the college ID is optional, and only a new sign-up is asked - signing in again never is.
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
const EXTRA={roll_no:"21CS1001",city:"Greater Noida",state:"Uttar Pradesh",pincode:"201310",address:"B-12, Sector Alpha, Greater Noida",college_address:"Plot 2, Knowledge Park III, Greater Noida",father_name:"Ramesh Kumar",mother_name:"Sunita Devi",alt_phone:"9123456780",leetcode_id:"leet_user",codechef_id:"chef_user",dob:"2004-05-17",gender:"male",graduation_year:"2028",career_goal:"Software developer",heard_from:"Friend or senior"};

const O="https://site.test",root="dist/server";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid"}});
const send=(path,headers={},opts={})=>mf.dispatchFetch(O+path,{redirect:"manual",...opts,headers:{...headers,...opts.headers}});
const urlForm=(path,data,cookie="")=>send(path,cookie?{cookie}:{},{method:"POST",headers:{origin:O,"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams(data)});
const multipart=(path,data,cookie)=>{
 const boundary="----scsprofile"+Math.random().toString(16).slice(2);
 const body=Object.entries(data).map(([k,v])=>"--"+boundary+'\r\nContent-Disposition: form-data; name="'+k+'"\r\n\r\n'+v+"\r\n").join("")+"--"+boundary+"--\r\n";
 return send(path,{cookie},{method:"POST",headers:{origin:O,"content-type":"multipart/form-data; boundary="+boundary},body});
};
const loc=r=>r.headers.get("location");
const studentCookie=r=>r.headers.getSetCookie().find(v=>v.startsWith("__Host-scs-active-portal="))?.split(";")[0];
const facultyCookie=r=>r.headers.getSetCookie().find(v=>v.startsWith("__Host-scs-faculty="))?.split(";")[0];
const html=async(r)=>(await r.text()).replace(/<!--.*?-->/g,"");
try{
 const db=await mf.getD1Database("DB");
 for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())
  for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);

 // ---- Student ----
 const account={full_name:"Prompt Student",email:"prompt@example.invalid",username:"prompt.student",password:"Nv5#tiveStrongP!w8"};
 const signedUp=await urlForm("/student/auth/signup",{...account,return_to:"/student"});
 let cookie=studentCookie(signedUp);
 const form=await html(await send(loc(signedUp),{cookie}));
 // A typed, unverified email is not called verified.
 assert.match(form,/Sign-in email/);
 assert.doesNotMatch(form,/Verified sign-in email/);
 assert.match(form,/<input readOnly="" tabindex="-1"|<input readonly="" tabindex="-1"|tabindex="-1"/i);

 // Problems come back to the form with a message.
 const bad=await multipart("/profile/complete/save",{role:"student",...EXTRA,consent:"yes",privacy_version:"2026-12-02",next:"/student",phone:"call me",college_type:"other",college_pick:"__other",college_name:"Some College",programme:"B.Tech CSE",academic_year:"3"},cookie);
 assert.equal(bad.status,303);
 assert.equal(loc(bad),"/profile/complete?role=student&next=%2Fstudent&error=phone");
 assert.match(await html(await send(loc(bad),{cookie})),/<p class="error" role="alert">Enter a valid mobile number\. It is required\.<\/p>/);
 const incomplete=await multipart("/profile/complete/save",{role:"student",...EXTRA,consent:"yes",privacy_version:"2026-12-02",next:"/student",phone:"+91 9876501234",college_type:"other",college_pick:"__other",college_name:"Some College",programme:"",academic_year:"3"},cookie);
 assert.match(loc(incomplete),/error=academic$/);
 // Alternate mobile is optional, but if given it must be valid and different from the main number.
 const altBad=await multipart("/profile/complete/save",{role:"student",...EXTRA,alt_phone:"+91 9876501234",consent:"yes",privacy_version:"2026-12-02",next:"/student",phone:"+91 9876501234",college_type:"other",college_pick:"__other",college_name:"Some College",programme:"B.Tech CSE",academic_year:"3"},cookie);
 assert.match(loc(altBad),/error=alt$/);
 const altNone=await multipart("/profile/complete/save",{role:"student",...EXTRA,alt_phone:"",consent:"yes",privacy_version:"2026-12-02",next:"/student",phone:"+91 9876501234",college_type:"other",college_pick:"__other",college_name:"Some College",programme:"B.Tech CSE",academic_year:"3"},cookie);
 assert.doesNotMatch(loc(altNone),/error=/);
 // The GL Bajaj college ID is optional: the profile saves without it.
 const glForm=await html(await send("/profile/complete?role=student&next=%2Fstudent",{cookie}));
 assert.doesNotMatch(glForm,/Upload your GL Bajaj college ID/);
 // An unknown error code shows nothing.
 assert.doesNotMatch(await html(await send("/profile/complete?role=student&next=%2Fstudent&error=zzz",{cookie})),/role="alert"/);

 // Signup goes to the questionnaire; signing in later goes straight to the destination, even if it was skipped.
 assert.match(loc(signedUp),/^\/profile\/complete\?role=student/);
 const target="/student?view=wishlist";
 const again=await urlForm("/student/auth/signin",{username:account.username,password:account.password,return_to:target});
 assert.equal(loc(again),target);
 // GL Bajaj without an ID saves fine.
 const saved=await multipart("/profile/complete/save",{role:"student",...EXTRA,consent:"yes",privacy_version:"2026-12-02",next:"/student",phone:"+91 9876501234",college_type:"glbajaj",programme:"B.Tech CSE",academic_year:"3"},studentCookie(again));
 assert.equal(loc(saved),"/student");
 const row=await db.prepare("SELECT college_type,id_status,college_id_key FROM student_onboarding").first();
 assert.deepEqual({...row},{college_type:"glbajaj",id_status:"none",college_id_key:""});

 // ---- Faculty ----
 const fac={first_name:"Prompt",last_name:"Faculty",username:"prompt.faculty",phone:"+91 98765 43210",email:"prompt.faculty@example.invalid",password:"correct horse battery",view:""};
 const facSignup=await urlForm("/faculty/auth/signup",fac);
 const fCookie=facultyCookie(facSignup);
 const fForm=await html(await send(loc(facSignup),{cookie:fCookie}));
 assert.match(fForm,/Tell us about your teaching background/);
 assert.doesNotMatch(fForm,/make future applications easier/);
 assert.doesNotMatch(fForm,/Verified sign-in email/);
 const fBad=await multipart("/profile/complete/save",{role:"faculty",next:"/faculty",department:"CSE AI",designation:"Assistant Professor",qualification:""},fCookie);
 assert.equal(loc(fBad),"/profile/complete?role=faculty&next=%2Ffaculty&error=faculty");
 assert.match(await html(await send(loc(fBad),{cookie:fCookie})),/Complete your instructor details, including qualification\./);
 assert.match(loc(facSignup),/^\/profile\/complete\?role=faculty/);
 const fAgain=await urlForm("/faculty/auth/signin",{username:fac.username,password:fac.password,view:""});
 assert.equal(loc(fAgain),"/faculty");
 const fSaved=await multipart("/profile/complete/save",{role:"faculty",next:"/faculty",department:"CSE AI",designation:"Assistant Professor",qualification:"M.Tech"},facultyCookie(fAgain));
 assert.equal(loc(fSaved),"/faculty");
 const fDone=await urlForm("/faculty/auth/signin",{username:fac.username,password:fac.password,view:""});
 assert.equal(loc(fDone),"/faculty");
 console.log("profile prompts: ok");
}finally{await mf.dispose();}
