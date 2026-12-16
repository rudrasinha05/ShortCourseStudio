// End-to-end: private GL Bajaj ID -> pending review -> admin verification -> ₹0 enrollment.
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
const EXTRA={roll_no:"21CS1001",city:"Greater Noida",state:"Uttar Pradesh",pincode:"201310",address:"B-12, Sector Alpha, Greater Noida",college_address:"Plot 2, Knowledge Park III, Greater Noida",father_name:"Ramesh Kumar",mother_name:"Sunita Devi",alt_phone:"9123456780",leetcode_id:"leet_user",codechef_id:"chef_user",dob:"2004-05-17",gender:"male",graduation_year:"2028",career_goal:"Software developer",heard_from:"Friend or senior"};

const O="https://site.test",root="dist/server",owner={"oai-authenticated-user-id":"test-owner","oai-authenticated-user-email":"owner@example.invalid"};
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid"}});
const req=(path,headers={},opts={})=>scopedFetch(mf,O+path,{redirect:"manual",...opts,headers:{...headers,...opts.headers}});
const location=r=>r.headers.get("location");
const cookie=r=>r.headers.getSetCookie().find(x=>x.startsWith("__Host-scs-active-portal="))?.split(";")[0];
const form=(path,fields,headers={})=>req(path,headers,{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded",origin:O},body:new URLSearchParams(fields)});
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7wAAAABJRU5ErkJggg==","base64");
try{
 const db=await mf.getD1Database("DB");
 for(const file of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())
  for(const sql of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))
   if(sql.trim())await db.prepare(sql.trim()).run();
 for(const slug of ["dbms","python-for-data-analytics","computer-networks"])
  await db.prepare("INSERT INTO course_settings(slug,batch,status,schedule,mode) VALUES(?,'batch-1','open','Session dates will be announced','Online')").bind(slug).run();
 const signed=await form("/student/auth/signup",{full_name:"Sample Student",email:"sample@glbajaj.invalid",username:"sample.student",password:"Tq8$wLp3!zN7x",return_to:"/student"});
 assert.match(location(signed),/\/profile\/complete\?role=student/);
 const session=cookie(signed);assert.ok(session);
 const student=await db.prepare("SELECT id FROM student_accounts WHERE username='sample.student'").first();
 const studentId=student.id;
 const uploadProfile=async(fields)=>{
  // Miniflare's synthetic fetch helper does not attach the multipart boundary
  // when FormData is passed through its custom header normalization.
  for(const [k,v] of Object.entries(EXTRA))if(!fields.has(k))fields.set(k,v);
  const native=new Request(O+"/profile/complete/save",{method:"POST",headers:{origin:O,cookie:session},body:fields});
  const headers=Object.fromEntries(native.headers);
  return req("/profile/complete/save",{}, {method:"POST",headers,body:await native.arrayBuffer()});
 };
 const document=new FormData();
 for(const [k,v] of Object.entries({role:"student",consent:"yes",privacy_version:"2026-12-02",next:"/student",college_type:"glbajaj",programme:"B.Tech CSE AI",academic_year:"3",phone:"+91 9876500099"}))document.set(k,v);
 document.set("college_id",new File([png],"student-id.png",{type:"image/png"}));
 const upload=await uploadProfile(document);
 assert.equal(upload.status,303,await upload.clone().text());
 assert.equal(location(upload),"/student");
 const initial=await db.prepare("SELECT id_status,college_id_key FROM student_onboarding WHERE student_id=?").bind(studentId).first();
 assert.equal(initial.id_status,"pending");assert.ok(initial.college_id_key.startsWith("college-ids/"));
 assert.equal((await req("/admin/college-ids/"+studentId,{cookie:session})).status,403);
 async function apply(slug,headers={cookie:session}){
  const r=await req("/api/applications",headers,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({slug,name:"Sample Student",email:"sample@glbajaj.invalid",college:"GL Bajaj Institute of Technology",consent:true})});
  assert.equal(r.status,201,await r.clone().text());
  return (await r.json()).id;
 }
 const pending=await apply("dbms");
 const pendingRow=await db.prepare("SELECT payment_state,class_access,amount FROM applications WHERE id=?").bind(pending).first();
 assert.equal(pendingRow.payment_state,"unpaid");assert.equal(pendingRow.class_access,0);assert.ok(pendingRow.amount>0);
 const adminView=await req("/admin/college-ids",owner);
 assert.equal(adminView.status,200);assert.match(await adminView.text(),/Sample Student/);
 const reviewedDocument=await req("/admin/college-ids/"+studentId,owner);
 assert.equal(reviewedDocument.status,200);assert.equal(reviewedDocument.headers.get("content-type"),"image/png");
 assert.deepEqual(Buffer.from(await reviewedDocument.arrayBuffer()),png);
 assert.equal((await form("/admin/college-ids/"+studentId,{decision:"verify"},{cookie:session})).status,403);
 const approval=await form("/admin/college-ids/"+studentId,{decision:"verify"},owner);
 assert.equal(approval.status,303,await approval.clone().text());
 assert.equal((await db.prepare("SELECT id_status FROM student_onboarding WHERE student_id=?").bind(studentId).first()).id_status,"verified");
 const free=await apply("python-for-data-analytics");
 const freeRow=await db.prepare("SELECT payment_state,class_access,amount,review_state FROM applications WHERE id=?").bind(free).first();
 assert.deepEqual(freeRow,{payment_state:"waived",class_access:1,amount:0,review_state:"accepted"});
 const receipt=await(await req("/apply?ref="+free,{cookie:session})).text();
 assert.match(receipt,/Fee waived|₹0/);
 assert.match(receipt,/Open my enrolled course/);
 const portal=await(await req("/student?view=courses",{cookie:session})).text();
 assert.match(portal,/Python for Data Analytics/);
 // A replaced ID must be re-reviewed; no more free enrollments in the meantime.
 const replacement=new FormData();
 for(const [k,v] of Object.entries({role:"student",consent:"yes",privacy_version:"2026-12-02",next:"/student",college_type:"glbajaj",programme:"B.Tech CSE AI",academic_year:"3",phone:"+91 9876500099"}))replacement.set(k,v);
 replacement.set("college_id",new File([png],"new-id.png",{type:"image/png"}));
 assert.equal((await uploadProfile(replacement)).status,303);
 assert.equal((await db.prepare("SELECT id_status FROM student_onboarding WHERE student_id=?").bind(studentId).first()).id_status,"pending");
 const afterReplace=await apply("computer-networks");
 assert.equal((await db.prepare("SELECT payment_state FROM applications WHERE id=?").bind(afterReplace).first()).payment_state,"unpaid");
 console.log("PASS: private student ID, pending state, admin-only approval, verified ₹0 enrollment, ID replacement suspension and student course access.");
}finally{await mf.dispose()}
