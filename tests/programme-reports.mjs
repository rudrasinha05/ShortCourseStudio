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
const owner=who("admin","admin@example.invalid"),finance=who("fin-1","fin@example.invalid"),coordInd=who("coord-1","coord.ind@example.invalid"),coordStep=who("coord-2","coord.step@example.invalid"),nobody=who("nb-1","nobody@example.invalid");
const get=(path,headers)=>scopedFetch(mf,origin+path,{headers,redirect:"manual"});
const csvMap=t=>{const m={};for(const l of t.replace(/^\ufeff/,"").split("\r\n")){const c=l.match(/^"([^"]*)","([^"]*)"$/);if(c)m[c[1]]=c[2];}return m;};
const report=async(headers,q="",base="/staff/programme-reports")=>{const r=await get(base+"/export"+(q?"?"+q:""),headers);assert.equal(r.status,200,"export status "+r.status+" for "+q);assert.match(r.headers.get("content-type"),/text\/csv/);return csvMap(await r.text());};
try{
 const db=await mf.getD1Database("DB");
 for(const file of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
 const now=new Date().toISOString();
 await db.prepare("INSERT INTO course_programs(slug,program) VALUES('dbms','scs-independent')").run();
 await db.prepare("INSERT INTO course_settings(slug,title,batch,status) VALUES('dbms','Database Design','b01','open') ON CONFLICT(slug) DO UPDATE SET status='open',title='Database Design'").run();
 const app=(id,slug,state,amount,created,review="accepted",access=1)=>db.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,class_access,payment_state,order_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(id,"h"+id,slug,"b01","N "+id,id+"@example.com","C",created,amount,review,access,state,"o"+id).run();
 await app("SCS-P1","python-for-data-analytics","paid",100000,"2026-12-20T05:00:00.000Z");
 await app("SCS-P2","python-for-data-analytics","paid",100000,"2026-12-20T05:00:00.000Z");
 await app("SCS-P3","python-for-data-analytics","unpaid",100000,"2026-12-20T05:00:00.000Z","submitted",0);
 await app("SCS-I1","dbms","paid",50000,"2026-12-10T05:00:00.000Z");
 await app("SCS-I2","dbms","refunded",50000,"2026-12-20T05:00:00.000Z");
 await app("SCS-I3","dbms","waived",50000,"2026-12-20T05:00:00.000Z");
 const refund=(id,app,amt,status)=>db.prepare("INSERT INTO payment_refunds(id,application_id,amount,status,requested_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?)").bind(id,app,amt,status,"admin",now,now).run();
 await refund("r1","SCS-P2",20000,"processed");await refund("r2","SCS-I2",50000,"processed");await refund("r3","SCS-I1",9999,"requested");
 const learn=(id,result,cert)=>db.prepare("INSERT INTO learning_records(application_id,result,certificate_id,issued_at,issued_name,issued_course) VALUES(?,?,?,?,?,?)").bind(id,result,cert,cert?now:null,cert?"N":null,cert?"C":null).run();
 await learn("SCS-I1","passed","SCS-DBM-2026-B01-0001");await learn("SCS-P1","passed",null);
 await db.prepare("INSERT INTO batch_archive(slug,batch,schedule,mode,status) VALUES('dbms','b01','','online','running'),('dbms','b02','','online','completed'),('python-for-data-analytics','b01','','online','running')").run();
 await db.prepare("INSERT INTO faculty_profiles(id,email,name,department,designation,created_at) VALUES('fa-1','ex1@example.invalid','Expert One','Ind','Expert',?),('fa-2','ex2@example.invalid','Expert Two','Ind','Expert',?)").bind(now,now).run();
 await db.prepare("INSERT INTO expert_profiles(faculty_id,review_status,updated_at) VALUES('fa-1','approved',?),('fa-2','submitted',?)").bind(now,now).run();
 await db.prepare("INSERT INTO faculty_assignments(slug,batch,faculty_id,earned,paid) VALUES('dbms','b01','fa-1',30000,10000)").run();
 await db.prepare("INSERT INTO course_engagements(id,programme,slug,batch,faculty_id,created_at) VALUES('e1','scs-independent','dbms','b01','fa-1',?)").bind(now).run();
 await db.prepare("INSERT INTO engagement_terms(engagement_id,version,method,amount,approval,created_at) VALUES('e1',1,'fixed',20000,'approved',?),('e1',2,'percent',3000,'draft',?)").bind(now,now).run();
 await db.prepare("INSERT INTO engagement_adjustments(engagement_id,kind,amount,actor,created_at) VALUES('e1','bonus',5000,'admin',?)").bind(now).run();
 await db.prepare("INSERT INTO admin_staff(email,role,active,updated_at) VALUES('fin@example.invalid','finance',1,?)").bind(now).run();
 await db.prepare("INSERT INTO programme_staff(email,programme,role,active,updated_at) VALUES('coord.ind@example.invalid','scs-independent','coordinator',1,?),('coord.step@example.invalid','step','coordinator',1,?)").bind(now,now).run();

 // ---- Access, enforced by the backend ----
 assert.notEqual((await get("/staff/programme-reports/export",{})).status,200,"anonymous");
 assert.equal((await get("/staff/programme-reports/export",nobody)).status,403,"signed-in person without a role");
 assert.equal((await get("/admin/programme-reports/export",nobody)).status,403);
 assert.equal((await get("/admin/programme-reports",owner)).status,200);
 assert.equal((await get("/staff/programme-reports",coordInd)).status,200);
 assert.notEqual((await get("/staff/programme-reports",nobody)).status,200);

 // ---- Independent coordinator: own programme only ----
 let c=await report(coordInd,"");
 assert.equal(c["Applications"],"3");assert.equal(c["Paid enrollments"],"1");assert.equal(c["Programmes total"],"1");assert.equal(c["Programmes active"],"1");
 assert.equal(c["Courses total"],"1");assert.equal(c["Courses active"],"1");
 assert.equal(c["Gross collections (Rs)"],"1000.00","gross = paid + refunded amounts");
 assert.equal(c["Refunds processed (Rs)"],"500.00","only processed refunds");
 assert.equal(c["Net collections (Rs)"],"500.00","net is gross minus refunds, not the same as gross");
 assert.notEqual(c["Gross collections (Rs)"],c["Net collections (Rs)"]);
 assert.equal(c["Active batches"],"1");assert.equal(c["Completed batches"],"1");
 assert.equal(c["Registered experts"],"2");assert.equal(c["Approved experts"],"1");
 assert.equal(c["Course completion percent"],"33","1 passed of 3 enrolled");assert.equal(c["Certificates issued"],"1");
 assert.equal(c["Expert remuneration agreed, fixed terms (Rs)"],"200.00");assert.equal(c["Expert adjustments (Rs)"],"50.00");
 assert.equal(c["Expert earned (Rs)"],"300.00");assert.equal(c["Expert payouts completed (Rs)"],"100.00");assert.equal(c["Expert payouts outstanding (Rs)"],"200.00");
 // Asking for another programme returns nothing from it.
 c=await report(coordInd,"programme=step");
 assert.equal(c["Applications"],"0");assert.equal(c["Gross collections (Rs)"],"0.00");assert.equal(c["Courses total"],"0");
 const html=await (await get("/staff/programme-reports?programme=step",coordInd)).text();
 assert.doesNotMatch(html,/python-for-data-analytics/);
 const csv=await (await get("/staff/programme-reports/export?programme=step",coordInd)).text();
 assert.doesNotMatch(csv,/python-for-data-analytics/);
 // STEP coordinator cannot see independent numbers.
 c=await report(coordStep,"programme=scs-independent");assert.equal(c["Applications"],"0");assert.equal(c["Gross collections (Rs)"],"0.00");
 c=await report(coordStep,"");assert.equal(c["Registered experts"],"n/a");assert.equal(c["Programmes total"],"1");
 assert.ok(Number(c["Applications"])>=3);
 // ---- Owner and finance see everything ----
 for(const who of [owner,finance]){
  c=await report(who,"",who===owner?"/admin/programme-reports":"/staff/programme-reports");
  assert.equal(c["Programmes total"],"2");assert.equal(c["Applications"],"6");assert.equal(c["Gross collections (Rs)"],"3000.00");assert.equal(c["Refunds processed (Rs)"],"700.00");assert.equal(c["Net collections (Rs)"],"2300.00");
 }
 // ---- Filters ----
 c=await report(owner,"programme=step",  "/admin/programme-reports");assert.equal(c["Applications"],"3");assert.equal(c["Gross collections (Rs)"],"2000.00");assert.equal(c["Net collections (Rs)"],"1800.00");assert.equal(c["Registered experts"],"n/a");
 c=await report(owner,"programme=scs-independent&pay=refunded","/admin/programme-reports");assert.equal(c["Applications"],"1");assert.equal(c["Net collections (Rs)"],"0.00");
 c=await report(owner,"programme=scs-independent&pay=waived","/admin/programme-reports");assert.equal(c["Applications"],"1");assert.equal(c["Gross collections (Rs)"],"0.00");
 c=await report(owner,"programme=scs-independent&pay=paid","/admin/programme-reports");assert.equal(c["Applications"],"1");
 c=await report(owner,"programme=scs-independent&from=2026-12-15","/admin/programme-reports");assert.equal(c["Applications"],"2");
 c=await report(owner,"programme=scs-independent&to=2026-12-15","/admin/programme-reports");assert.equal(c["Applications"],"1");
 c=await report(owner,"instructor=fa-1","/admin/programme-reports");assert.equal(c["Applications"],"3");
 c=await report(owner,"course=dbms&batch=b01","/admin/programme-reports");assert.equal(c["Applications"],"3");
 c=await report(owner,"course=dbms&batch=zzz","/admin/programme-reports");assert.equal(c["Applications"],"0");
 c=await report(owner,"programme=scs-independent&courseStatus=soon","/admin/programme-reports");assert.equal(c["Applications"],"0");
 c=await report(owner,"programme=scs-independent&courseStatus=open","/admin/programme-reports");assert.equal(c["Applications"],"3");
 // Hostile filter values are ignored, not executed.
 c=await report(owner,"programme=x'%20OR%201=1--&course=%27;DROP%20TABLE%20applications;--","/admin/programme-reports");assert.equal(c["Applications"],"6");
 // Page renders with both money lines.
 const page=await (await get("/admin/programme-reports?programme=scs-independent",owner)).text();
 assert.match(page,/Gross collections/);assert.match(page,/Net collections/);assert.match(page,/Download CSV/);
 // Missing area D tables must not break the report.
 await db.prepare("DROP TABLE engagement_terms").run();await db.prepare("DROP TABLE engagement_adjustments").run();
 c=await report(coordInd,"");assert.equal(c["Applications"],"3");assert.equal(c["Expert remuneration agreed, fixed terms (Rs)"],"0.00");
 console.log("programme-reports: ok");
}finally{await mf.dispose();}
