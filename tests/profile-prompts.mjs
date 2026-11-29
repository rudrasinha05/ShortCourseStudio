// The profile form: honest labels, problems shown on the form (not a plain-text dead end),
// and a returning student or faculty member is asked once per sign-in until the profile is done.
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";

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

 // ---- Student ----
 const account={full_name:"Prompt Student",email:"prompt@example.invalid",username:"prompt.student",password:"native-student-long-password"};
 const signedUp=await urlForm("/student/auth/signup",{...account,return_to:"/student"});
 let cookie=studentCookie(signedUp);
 const form=await html(await send(loc(signedUp),{cookie}));
 // A typed, unverified email is not called verified.
 assert.match(form,/Sign-in email/);
 assert.doesNotMatch(form,/Verified sign-in email/);
 assert.match(form,/<input readOnly="" tabindex="-1"|<input readonly="" tabindex="-1"|tabindex="-1"/i);

 // Problems come back to the form with a message.
 const bad=await multipart("/profile/complete/save",{role:"student",next:"/student",phone:"call me",college_type:"other",college_name:"Some College",programme:"B.Tech CSE",academic_year:"3"},cookie);
 assert.equal(bad.status,303);
 assert.equal(loc(bad),"/profile/complete?role=student&next=%2Fstudent&error=phone");
 assert.match(await html(await send(loc(bad),{cookie})),/<p class="error" role="alert">Check the mobile number\.<\/p>/);
 const incomplete=await multipart("/profile/complete/save",{role:"student",next:"/student",college_type:"other",college_name:"Some College",programme:"",academic_year:"3"},cookie);
 assert.match(loc(incomplete),/error=academic$/);
 const noId=await multipart("/profile/complete/save",{role:"student",next:"/student",college_type:"glbajaj",programme:"B.Tech CSE",academic_year:"3"},cookie);
 assert.match(loc(noId),/error=id$/);
 assert.match(await html(await send(loc(noId),{cookie})),/Upload your GL Bajaj college ID/);
 // An unknown error code shows nothing.
 assert.doesNotMatch(await html(await send("/profile/complete?role=student&next=%2Fstudent&error=zzz",{cookie})),/role="alert"/);

 // Still unfinished: signing in again asks for the profile, and keeps where the student was going.
 const target="/student?view=wishlist";
 const again=await urlForm("/student/auth/signin",{username:account.username,password:account.password,return_to:target});
 assert.equal(loc(again),"/profile/complete?role=student&next="+encodeURIComponent(target));
 // Finish it; the next sign-in goes straight to the destination.
 const saved=await multipart("/profile/complete/save",{role:"student",next:"/student",phone:"",college_type:"other",college_name:"Some College",programme:"B.Tech CSE",academic_year:"3"},studentCookie(again));
 assert.equal(loc(saved),"/student");
 const done=await urlForm("/student/auth/signin",{username:account.username,password:account.password,return_to:target});
 assert.equal(loc(done),target);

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
 assert.match(await html(await send(loc(fBad),{cookie:fCookie})),/Complete your faculty details, including qualification\./);
 const fAgain=await urlForm("/faculty/auth/signin",{username:fac.username,password:fac.password,view:""});
 assert.equal(loc(fAgain),"/profile/complete?role=faculty&next=%2Ffaculty");
 const fSaved=await multipart("/profile/complete/save",{role:"faculty",next:"/faculty",department:"CSE AI",designation:"Assistant Professor",qualification:"M.Tech"},facultyCookie(fAgain));
 assert.equal(loc(fSaved),"/faculty");
 const fDone=await urlForm("/faculty/auth/signin",{username:fac.username,password:fac.password,view:""});
 assert.equal(loc(fDone),"/faculty");
 console.log("profile prompts: ok");
}finally{await mf.dispose();}
