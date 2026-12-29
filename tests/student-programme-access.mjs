import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
const root="dist/server";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid"}});
const origin="https://site.test";
const who=(id,email)=>({"oai-authenticated-user-id":id,"oai-authenticated-user-email":email});
const stepOnly=who("stu-1","step.only@example.invalid"),indOnly=who("stu-2","ind.only@example.invalid"),both=who("stu-3","both@example.invalid");
const get=(path,headers)=>scopedFetch(mf,origin+path,{headers,redirect:"manual"});
const STEP_MAT="STEP-ONLY-HANDOUT-7Q",IND_MAT="INDEPENDENT-ONLY-HANDOUT-9Z";
try{
 const db=await mf.getD1Database("DB");
 for(const file of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
 await db.prepare("INSERT INTO course_programs(slug,program) VALUES('dbms','scs-independent')").run();
 const now=new Date().toISOString();
 const app=(id,slug,user,email)=>db.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,class_access,payment_state,order_id,student_user_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(id,"h"+id,slug,"b01","Stu "+id,email,"C",now,100000,"accepted",1,"paid","o"+id,user).run();
 await app("SCS-S1","python-for-data-analytics","stu-1","step.only@example.invalid");
 await app("SCS-S2","dbms","stu-2","ind.only@example.invalid");
 await app("SCS-S3A","python-for-data-analytics","stu-3","both@example.invalid");
 await app("SCS-S3B","dbms","stu-3","both@example.invalid");
 await db.prepare("INSERT INTO batch_archive(slug,batch,schedule,mode,status) VALUES('python-for-data-analytics','b01','','online','running'),('dbms','b01','','online','running')").run();
 const mat=(slug,title)=>db.prepare("INSERT INTO batch_learning_material(slug,batch,day,resource_title,resource_url,slides_title,slides_url) VALUES(?,?,1,?,?,'','')").bind(slug,"b01",title,"https://materials.example.invalid/"+title).run();
 await mat("python-for-data-analytics",STEP_MAT);await mat("dbms",IND_MAT);
 const page=async(path,h)=>{const r=await get(path,h);return {status:r.status,text:await r.text(),location:r.headers.get("location")};};

 // Own course shows own materials only.
 let r=await page("/student?view=courses&course=SCS-S1",stepOnly);
 assert.equal(r.status,200);assert.match(r.text,new RegExp(STEP_MAT));assert.doesNotMatch(r.text,new RegExp(IND_MAT));
 r=await page("/student?view=courses&course=SCS-S2",indOnly);
 assert.equal(r.status,200);assert.match(r.text,new RegExp(IND_MAT));assert.doesNotMatch(r.text,new RegExp(STEP_MAT));
 // A STEP-only student cannot open the independent course (by application id) and never sees its materials, and the reverse.
 for(const [h,id,leak] of [[stepOnly,"SCS-S2",IND_MAT],[indOnly,"SCS-S1",STEP_MAT],[stepOnly,"SCS-S3B",IND_MAT],[indOnly,"SCS-S3A",STEP_MAT]]){
  r=await page("/student?view=courses&course="+id,h);
  assert.ok(r.status>=300&&r.status<400,"redirected away for "+id);assert.doesNotMatch(r.text,new RegExp(leak));
 }
 // The course list never carries another programme's materials.
 r=await page("/student?view=courses",stepOnly);assert.doesNotMatch(r.text,new RegExp(IND_MAT));
 r=await page("/student?view=courses",indOnly);assert.doesNotMatch(r.text,new RegExp(STEP_MAT));
 // Material files are keyed per (slug,batch): the slide download needs an enrolment in that exact course.
 for(const [h,slug] of [[stepOnly,"dbms"],[indOnly,"python-for-data-analytics"]]){
  const s=await get("/api/class-slides?slug="+slug+"&batch=b01&day=1",h);assert.notEqual(s.status,200,"slides of another programme's course");
 }
 // One student, courses from both programmes: each course page shows only its own materials.
 r=await page("/student?view=courses",both);assert.equal(r.status,200);assert.match(r.text,/SCS-S3A/);assert.match(r.text,/SCS-S3B/);
 r=await page("/student?view=courses&course=SCS-S3A",both);assert.match(r.text,new RegExp(STEP_MAT));assert.doesNotMatch(r.text,new RegExp(IND_MAT));
 r=await page("/student?view=courses&course=SCS-S3B",both);assert.match(r.text,new RegExp(IND_MAT));assert.doesNotMatch(r.text,new RegExp(STEP_MAT));
 console.log("student-programme-access: ok");
}finally{await mf.dispose();}
