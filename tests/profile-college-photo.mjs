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
 const su=await urlForm("/student/auth/signup",{full_name:"Photo Student",email:"photo@example.invalid",username:"photo.student",password:"Nv5#tiveStrongP!w8",return_to:"/student"});
 const cookie=studentCookie(su);assert.ok(cookie);
 const base={role:"student",...EXTRA,consent:"yes",privacy_version:"2026-12-02",next:"/student",phone:"+91 9876501234",college_type:"other",college_pick:"__other",college_name:"Some College",programme:"B.Tech CSE",academic_year:"3"};
 // college address is required
 const {college_address,...noAddr}=base;
 assert.match(loc(await multipart("/profile/complete/save",noAddr,cookie)),/error=location/);
 assert.match(loc(await multipart("/profile/complete/save",{...base,college_address:"short"},cookie)),/error=location/);
 const ok=await multipart("/profile/complete/save",{...base,college_address:"Plot 2, Knowledge Park III, Greater Noida, UP 201306"},cookie);
 assert.doesNotMatch(loc(ok)??"",/error=/);
 const row=await db.prepare("SELECT college_address FROM student_onboarding").first();
 assert.equal(row.college_address,"Plot 2, Knowledge Park III, Greater Noida, UP 201306");
 // fetch mode: a mistake keeps the page, names the field, and does not redirect
 const jm=(data)=>send("/profile/complete/save",{cookie},{method:"POST",headers:{origin:O,"x-requested-with":"fetch","content-type":"multipart/form-data; boundary=zz"},body:Object.entries(data).map(([k,v])=>"--zz\r\nContent-Disposition: form-data; name=\""+k+"\"\r\n\r\n"+v+"\r\n").join("")+"--zz--\r\n"});
 const badPin=await jm({...base,pincode:"12"});
 assert.equal(badPin.status,422);const bj=await badPin.json();assert.equal(bj.ok,false);assert.equal(bj.field,"pincode");
 const noLeet=await jm({...base,college_address:"Plot 2, Knowledge Park III, Greater Noida, UP 201306",leetcode_id:""});
 assert.equal(noLeet.status,200);assert.equal((await noLeet.json()).ok,true);
 // wizard shows the college address and the photo block
 const page=await html(await send("/profile/complete?role=student&next=%2Fstudent",{cookie}));
 assert.match(page,/name="college_address"/);assert.match(page,/Profile photo/);assert.doesNotMatch(page,/Father/);assert.match(page,/Home address/);assert.match(page,/Save &amp; next/);assert.match(page,/Select your college/);assert.match(page,/Manipal Institute of Technology/);
 // photo upload from the wizard goes to the same private store
 const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==","base64");
 const up=await send("/profile/photo",{cookie},{method:"POST",headers:{origin:O,"content-type":"image/png"},body:png});
 assert.equal(up.status,204);
 const got=await send("/profile/photo",{cookie});
 assert.equal(got.headers.get("content-type"),"image/png");
 // duplicate mobile: a second account is warned while typing and blocked on save; the owner is not
 const su2=await urlForm("/student/auth/signup",{full_name:"Second Student",email:"second@example.invalid",username:"second.student",password:"Nv5#tiveStrongP!w8",return_to:"/student"});
 const cookie2=studentCookie(su2);assert.ok(cookie2);
 assert.equal((await send("/profile/phone?p=9876501234")).status,401);
 assert.equal((await (await send("/profile/phone?p=%2B91%2098765%2001234",{cookie:cookie2})).json()).taken,true);
 assert.equal((await (await send("/profile/phone?p=9876501234",{cookie})).json()).taken,false);
 assert.equal((await (await send("/profile/phone?p=9123456789",{cookie:cookie2})).json()).taken,false);
 const jm2=(data)=>send("/profile/complete/save",{cookie:cookie2},{method:"POST",headers:{origin:O,"x-requested-with":"fetch","content-type":"multipart/form-data; boundary=zz"},body:Object.entries(data).map(([k,v])=>"--zz\r\nContent-Disposition: form-data; name=\""+k+"\"\r\n\r\n"+v+"\r\n").join("")+"--zz--\r\n"});
 const dup=await jm2({...base,college_address:"Plot 2, Knowledge Park III, Greater Noida, UP 201306"});
 assert.equal(dup.status,422);const dj=await dup.json();assert.equal(dj.field,"phone");assert.match(dj.message,/already registered/);
 assert.equal((await send("/profile/codechef?u=chef_user")).status,401);
 assert.equal((await (await send("/profile/codechef?u=1bad",{cookie})).json()).status,"format");
 assert.ok(["found","missing","unknown"].includes((await (await send("/profile/codechef?u=chef_user",{cookie})).json()).status));
 assert.match(await html(await send("/profile/complete?role=student&next=%2Fstudent",{cookie})),/CodeChef username/);
 console.log("profile-college-photo ok");
}finally{await mf.dispose();}
