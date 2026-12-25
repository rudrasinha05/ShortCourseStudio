import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";

const origin="https://site.test",root="dist/server";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")].map(f=>({type:"ESModule",path:root+"/"+f}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid"}});
const admin={"oai-authenticated-user-id":"test-owner","oai-authenticated-user-email":"owner@example.invalid"};
const other={"oai-authenticated-user-id":"other","oai-authenticated-user-email":"other@example.invalid"};
const req=(path,headers=admin,opts={})=>scopedFetch(mf,origin+path,{redirect:"manual",...opts,headers:{...headers,...opts.headers}});
const form=(fields,headers=admin,source=origin)=>req("/admin/students/delete/confirm",headers,{method:"POST",headers:{origin:source,"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams(fields)});
const body=async(path,headers=admin)=>(await req(path,headers)).text();
const reference=n=>"SCS-"+n.toString(16).toUpperCase().padStart(20,"0");
const id="cb07a47e-486d-4199-84d0-7febf4eaf10a";
try{
 const d=await mf.getD1Database("DB");
 for(const file of (await readdir("drizzle")).filter(p=>p.endsWith(".sql")).sort())
  for(const stmt of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(stmt.trim())await d.prepare(stmt.trim()).run();
 await seedFixtureCourses(d);
 const app=async(n,email,payment="unpaid",access=0)=>
  d.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,payment_state,class_access) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
   .bind(reference(n),"private-hash","dbms","batch-1","Test Learner",email,"Test College","2026-11-29",250000,payment,access).run();
 await app(1,"DELETE.ME@example.invalid");
 await app(2,"delete.me@example.invalid");
 await app(3,"paid@example.invalid","paid",1);
 const accountPage=await body("/admin?section=students&view=roster");
 assert.match(accountPage,/Delete student/);
 const detail=await body("/admin/students/delete?application="+reference(1));
 assert.match(detail,/Permanently delete student/);
 assert.match(detail,/delete\.me@example\.invalid/);
 assert.doesNotMatch(await body("/admin/students/delete?application="+reference(1),other),/Permanently delete student/);
 const unauthorized=await form({application:reference(1),confirm_email:"delete.me@example.invalid",confirm_word:"DELETE"},other);
 assert.equal(unauthorized.status,403);
 const csrf=await form({application:reference(1),confirm_email:"delete.me@example.invalid",confirm_word:"DELETE"},admin,"https://evil.test");
 assert.equal(csrf.status,403);
 assert.equal((await form({application:reference(1),confirm_email:"wrong@example.invalid",confirm_word:"DELETE"})).status,400);
 assert.equal((await d.prepare("SELECT COUNT(*) AS n FROM applications").first()).n,3);
 const removed=await form({application:reference(1),confirm_email:"DELETE.ME@EXAMPLE.INVALID",confirm_word:"DELETE"});
 assert.equal(removed.status,303,await removed.clone().text());
 assert.match(removed.headers.get("location"),/student-deleted/);
 assert.equal((await d.prepare("SELECT COUNT(*) AS n FROM applications WHERE lower(email)='delete.me@example.invalid'").first()).n,0);
 assert.equal((await d.prepare("SELECT COUNT(*) AS n FROM applications WHERE email='paid@example.invalid'").first()).n,1);
 const paidDetail=await body("/admin/students/delete?application="+reference(3));
 assert.match(paidDetail,/Permanent deletion unavailable/);assert.match(paidDetail,/paid, refunded or waived payment record|accepted application|enrolled course/);
 assert.doesNotMatch(paidDetail,/Permanently delete student/);
 const paidAttempt=await form({application:reference(3),confirm_email:"paid@example.invalid",confirm_word:"DELETE"});
 assert.match(paidAttempt.headers.get("location"),/error=protected/);
 assert.equal((await d.prepare("SELECT COUNT(*) AS n FROM applications WHERE id=?").bind(reference(3)).first()).n,1);
 await d.prepare("INSERT INTO student_accounts(id,username,email,full_name,password,created_at) VALUES(?,?,?,?,?,?)")
  .bind(id,"account-only","account-only@example.invalid","Account Only","hashed",Date.now()).run();
 await d.prepare("INSERT INTO student_wishlist(student_id,slug,created_at) VALUES (?,?,?)").bind("student:"+id,"dbms",Date.now()).run();
 await d.prepare("INSERT INTO student_learning_profiles(user_id,preferences,updated_at) VALUES(?,?,?)").bind("student:"+id,"{}",new Date().toISOString()).run();
 const key="college-ids/"+id+"/test-file";
 const bucket=await mf.getR2Bucket("BUCKET");
 await bucket.put(key,"sample");
 await d.prepare("INSERT INTO student_onboarding(student_id,college_type,college_name,programme,academic_year,college_id_key,id_status,completed_at) VALUES (?,?,?,?,?,?,?,?)")
  .bind(id,"glbajaj","GL Bajaj","CSE-AI","3",key,"pending",new Date().toISOString()).run();
 assert.match(await body("/admin?section=students&view=roster"),/account-only@example\.invalid/);
 const accountDelete=await form({account:id,confirm_email:"account-only@example.invalid",confirm_word:"DELETE"});
 assert.equal(accountDelete.status,303,await accountDelete.clone().text());
 assert.equal((await d.prepare("SELECT COUNT(*) AS n FROM student_accounts WHERE id=?").bind(id).first()).n,0);
 assert.equal((await d.prepare("SELECT COUNT(*) AS n FROM student_wishlist WHERE student_id=?").bind("student:"+id).first()).n,0);
 assert.equal((await d.prepare("SELECT COUNT(*) AS n FROM student_learning_profiles WHERE user_id=?").bind("student:"+id).first()).n,0);
 assert.equal(await bucket.get(key),null);
 const audits=(await d.prepare("SELECT target FROM admin_audit WHERE action='delete student account and unpaid applications'").all()).results;
 assert.equal(audits.length,2);
 for(const a of audits)assert.match(a.target,/^[a-f0-9]{64}$/);
 console.log("PASS: admin-only student delete with exact confirmation, grouped unpaid records, registered-only accounts, FK cleanup, ID deletion, audit and paid-record protection.");
}finally{await mf.dispose();}
