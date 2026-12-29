import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
import assert from "node:assert/strict";
import {createHash,randomBytes} from "node:crypto";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare,FormData} from "miniflare";
// Course programme selection, approval workflow and the mandatory instructor gate, all through the real HTTP routes.
const root="dist/server",O="https://site.test";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid",ADMIN_PASSWORD:"test-admin-secret-0123456789"}});
const owner={"oai-authenticated-user-id":"test-owner","oai-authenticated-user-email":"owner@example.invalid"};
const other={authorization:"Bearer test-admin-secret-0123456789"};
const form=(path,data,headers)=>scopedFetch(mf,O+path,{method:"POST",redirect:"manual",headers:{...headers,"content-type":"application/x-www-form-urlencoded",origin:O},body:new URLSearchParams(data).toString()});
const loc=r=>decodeURIComponent((r.headers.get("location")||"").replace(/\+/g," "));
try{
 const db=await mf.getD1Database("DB");
 for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
 const one=async(sql,...a)=>db.prepare(sql).bind(...a).first();
 const now=new Date().toISOString();
 // Extra programmes: one inactive, one archived.
 for(const [slug,st] of [["p-inactive","inactive"],["p-archived","archived"]]){
  await db.prepare("INSERT INTO programs(slug,name,tagline,description,audience,stage_order,colour,glb,visible,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)").bind(slug,slug,"","","",60,"#123456",0,1,now).run();
  await db.prepare("INSERT INTO programme_profiles(slug,code,kind,status,certificate_authority,updated_at) VALUES (?,?,?,?,?,?)").bind(slug,"X","other",st,"SCS",now).run();
 }
 const body=(extra={})=>{const f=new FormData();const set=o=>Object.entries(o).forEach(([k,v])=>{if(v!==undefined)f.set(k,String(v));});
  set({submissionMode:"online",facultyName:"Ind Expert",email:"expert@example.invalid",qualification:"M.Tech",title:"Independent Cloud Studio",track:"Computer Science and Engineering",format:"regular",level:"None",hours:15,lectureCount:5,daysCount:5,delivery:"Online",summary:"Industry style delivery workflow from set up to deployment and monitoring.",tools:"Docker",outcome:"Deploy an app",signedBy:"Ind Expert",signedOn:"2026-12-15",...extra});
  for(let d=1;d<=5;d++)set({["co"+d]:"Outcome "+d,["topic"+d]:"Topic "+d,["practical"+d]:"Lab "+d,["theory"+d]:1,["lab"+d]:2});
  return f;};
 const add=(extra,headers=owner)=>scopedFetch(mf,O+"/admin/add-course/submit",{method:"POST",redirect:"manual",headers:{...headers,origin:O},body:body(extra)});
 const count=async t=>(await one("SELECT COUNT(*) n FROM "+t)).n;

 // ---- add-course requires an active programme, validated on the server ----
 for(const bad of [undefined,"","nope","p-inactive","p-archived"]){
  const r=await add({program:bad});assert.equal(r.status,303);assert.match(loc(r),/status=programme/,"programme "+bad);
 }
 assert.equal(await count("faculty_proposals"),0,"nothing saved when the programme is refused");
 // The page lists active programmes only.
 const page=await (await scopedFetch(mf,O+"/admin/add-course",{headers:owner})).text();
 assert.match(page,/Select Programme/);assert.match(page,/value="scs-independent"/);assert.match(page,/value="step"/);
 {const sel=page.match(/<select name="program".*?<\/select>/)[0];assert.doesNotMatch(sel,/p-inactive|p-archived/);}
 // Policy limits are checked server side (days).
 await db.prepare("UPDATE programme_policies SET json=json_set(json,'$.maxDays',3) WHERE slug='scs-independent'").run();
 let r=await add({program:"scs-independent",daysCount:5});assert.match(loc(r),/status=policy/);
 await db.prepare("UPDATE programme_policies SET json=json_set(json,'$.maxDays',0,'$.deliveryModes',json('[\"offline\"]')) WHERE slug='scs-independent'").run();
 r=await add({program:"scs-independent"});assert.match(loc(r),/status=policy/,"online not allowed");
 await db.prepare("UPDATE programme_policies SET json=json_set(json,'$.deliveryModes',json('[\"online\",\"offline\",\"hybrid\"]')) WHERE slug='scs-independent'").run();
 assert.equal(await count("faculty_proposals"),0);
 // A valid independent course: linked, approval row created at programme_selected, origin scs.
 r=await add({program:"scs-independent"});assert.equal(r.status,303);assert.match(loc(r),/^\/admin\?course=faculty-/);
 const slug=loc(r).match(/course=([^&]+)/)[1];
 assert.equal((await one("SELECT program FROM course_programs WHERE slug=?",slug)).program,"scs-independent");
 const ap=await one("SELECT * FROM course_approvals WHERE slug=?",slug);
 assert.equal(ap.origin,"scs");assert.equal(ap.stage,"programme_selected");
 const facultyId=ap.faculty_id;assert.ok(facultyId);
 // A STEP course: no link and no approval row (unchanged behaviour).
 r=await add({program:"step",email:"step@example.invalid",title:"Step Studio"});assert.equal(r.status,303);assert.match(loc(r),/^\/admin\?course=faculty-/);
 const stepSlug=loc(r).match(/course=([^&]+)/)[1];
 assert.equal(await one("SELECT 1 x FROM course_programs WHERE slug=?",stepSlug),null);assert.equal(await one("SELECT 1 x FROM course_approvals WHERE slug=?",stepSlug),null);

 // ---- the gate, via every opening path ----
 const bulk=(action,s=slug)=>form("/admin/courses/bulk",{action,slug:s},owner);
 const status=async s=>(await one("SELECT status FROM course_settings WHERE slug=?",s))?.status;
 const stage=async()=>(await one("SELECT stage FROM course_approvals WHERE slug=?",slug)).stage;
 const approve=(data,headers=owner)=>form("/admin/course-approval",{slug,...data},headers);
 const launchData={slug,batchAction:"new",deliveryMode:"online",closesAt:"2099-01-01T10:00",openApplications:"yes",fee:"1500"};
 const batchCode=(await one("SELECT batch FROM course_settings WHERE slug=?",slug))?.batch;
 // Make sure the course has a settings row in a closed state so every opener has something to open.
 await db.prepare("INSERT INTO course_settings(slug,batch,status,schedule,mode) VALUES (?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET status=excluded.status").bind(slug,batchCode||"batch-1","soon","","online").run();
 const batchNow=(await one("SELECT batch FROM course_settings WHERE slug=?",slug)).batch;
 launchData.batch=batchNow;
 const tryAllOpeners=async(expectOpen)=>{
  // 1. bulk open
  await bulk("open-applications");const a=await status(slug);
  if(a==="open")await db.prepare("UPDATE course_settings SET status='soon' WHERE slug=?").bind(slug).run();
  // 2. launch round (announce)
  const l=await form("/admin/batches/action",{op:"launch",...launchData},owner);const lok=/ok=1/.test(loc(l));
  await db.prepare("UPDATE course_settings SET status='soon',batch=? WHERE slug=?").bind(batchNow,slug).run();
  // 3. admin course intake form
  const i=await form("/forms/admin/intake",{slug,batch:batchNow,schedule:"",mode:"online",status:"open"},owner);
  const iok=(await status(slug))==="open";await db.prepare("UPDATE course_settings SET status='soon',batch=? WHERE slug=?").bind(batchNow,slug).run();
  assert.equal(a==="open",expectOpen,"bulk open");assert.equal(lok,expectOpen,"launch: "+loc(l));assert.equal(iok,expectOpen,"intake form");
  void i;
 };
 await tryAllOpeners(false);                      // no instructor, early stage
 const lm=loc(await form("/admin/batches/action",{op:"launch",...launchData},owner));assert.match(lm,/cannot start an application round/);
 // Walk the approval. Direct POST by someone who may not act is refused (UI hiding is not security).
 assert.equal((await approve({op:"advance"},{"oai-authenticated-user-id":"nobody","oai-authenticated-user-email":"n@example.invalid"})).status>=300,true);
 r=await approve({op:"advance"},other);assert.match(loc(r),/approval-blocked/);assert.equal(await stage(),"programme_selected","non-coordinator admin cannot advance");
 r=await approve({op:"advance"});assert.match(loc(r),/approval-saved/);assert.equal(await stage(),"curriculum_ready");
 await db.prepare("UPDATE course_approvals SET faculty_id='' WHERE slug=?").bind(slug).run();
 r=await approve({op:"advance"});assert.match(loc(r),/approval-blocked/);assert.equal(await stage(),"curriculum_ready","instructor needed");
 r=await approve({op:"advance",faculty:facultyId});assert.match(loc(r),/approval-saved/);assert.equal(await stage(),"instructor_identified");
 r=await approve({op:"advance"});assert.match(loc(r),/approval-blocked/,"unapproved expert");assert.equal(await stage(),"instructor_identified");
 // An expert with a pending review still cannot pass.
 await db.prepare("INSERT INTO expert_profiles(faculty_id,category,review_status,updated_at) VALUES (?,?,?,?)").bind(facultyId,"industry","submitted",now).run();
 r=await approve({op:"advance"});assert.match(loc(r),/approval-blocked/);
 await db.prepare("UPDATE expert_profiles SET review_status='approved' WHERE faculty_id=?").bind(facultyId).run();
 r=await approve({op:"advance"});assert.match(loc(r),/approval-saved/);assert.equal(await stage(),"expert_approved");
 r=await approve({op:"advance"});assert.match(loc(r),/approval-blocked/,"fee needed");
 await tryAllOpeners(false);                      // expert approved but terms not yet
 r=await approve({op:"advance",fee:"1500"},other);assert.match(loc(r),/approval-blocked/,"only owner confirms commercial terms");
 r=await approve({op:"advance",fee:"1500"});assert.match(loc(r),/approval-saved/);assert.equal(await stage(),"terms_approved");
 assert.equal((await one("SELECT approved_fee f FROM course_approvals WHERE slug=?",slug)).f,1500);
 await tryAllOpeners(true);                       // everything satisfied: all paths work
 assert.equal((await one("SELECT approved_fee f FROM course_approvals WHERE slug=?",slug)).f,1500,"announcement records the fee");

 // ---- instructor becomes unavailable: back to a restricted stage, audited ----
 await db.prepare("UPDATE faculty_profiles SET active=0 WHERE id=?").bind(facultyId).run();
 await tryAllOpeners(false);
 assert.equal(await stage(),"instructor_identified");
 assert.ok(await one("SELECT 1 x FROM admin_audit WHERE action='course approval returned to instructor_identified' AND target=?",slug));
 await db.prepare("UPDATE faculty_profiles SET active=1 WHERE id=?").bind(facultyId).run();
 await db.prepare("UPDATE course_approvals SET stage='terms_approved' WHERE slug=?").bind(slug).run();
 await db.prepare("UPDATE expert_profiles SET review_status='rejected' WHERE faculty_id=?").bind(facultyId).run();
 await tryAllOpeners(false);assert.equal(await stage(),"instructor_identified");
 await db.prepare("UPDATE expert_profiles SET review_status='suspended' WHERE faculty_id=?").bind(facultyId).run();
 await tryAllOpeners(false);
 // Not an approved category for the programme.
 await db.prepare("UPDATE expert_profiles SET review_status='approved',category='researcher' WHERE faculty_id=?").bind(facultyId).run();
 await db.prepare("UPDATE programme_policies SET json=json_set(json,'$.facultyCategories',json('[\"academic\"]')) WHERE slug='scs-independent'").run();
 await db.prepare("UPDATE course_approvals SET stage='terms_approved' WHERE slug=?").bind(slug).run();
 await tryAllOpeners(false);
 await db.prepare("UPDATE programme_policies SET json=json_set(json,'$.facultyCategories',json('[\"industry\",\"researcher\"]')) WHERE slug='scs-independent'").run();
 await db.prepare("UPDATE course_approvals SET stage='terms_approved' WHERE slug=?").bind(slug).run();
 await tryAllOpeners(true);
 // Going back needs a reason and is audited.
 r=await approve({op:"back",note:""});assert.match(loc(r),/approval-blocked/);
 r=await approve({op:"back",note:"expert asked to revise"});assert.match(loc(r),/approval-saved/);assert.equal(await stage(),"expert_approved");
 await db.prepare("UPDATE course_approvals SET stage='terms_approved' WHERE slug=?").bind(slug).run();

 // ---- apply route: a direct POST is rejected for an independent course when the gate fails; already-open rows are untouched ----
 const student={"oai-authenticated-user-id":"stu-1","oai-authenticated-user-email":"stu1@example.invalid"};
 const apply=(h=student)=>scopedFetch(mf,O+"/api/applications",{method:"POST",redirect:"manual",headers:{...h,"content-type":"application/json"},body:JSON.stringify({slug,name:"Stu One",email:h["oai-authenticated-user-email"],college:"Test College",consent:true})});
 await db.prepare("UPDATE course_settings SET status='open',schedule='Starts 1 January 2099',mode='online' WHERE slug=?").bind(slug).run();
 await db.prepare("UPDATE faculty_profiles SET active=0 WHERE id=?").bind(facultyId).run();
 const denied=await apply();assert.equal(denied.status,409);assert.match((await denied.json()).error??"",/still being approved/);
 assert.equal(await status(slug),"open","already-open round is not altered");
 assert.equal((await one("SELECT COUNT(*) n FROM applications WHERE slug=?",slug)).n,0);
 await db.prepare("UPDATE faculty_profiles SET active=1 WHERE id=?").bind(facultyId).run();
 await db.prepare("UPDATE course_approvals SET stage='terms_approved' WHERE slug=?").bind(slug).run();
const okApply=await apply();
 assert.equal(okApply.status,201,"gate passes, application accepted");

 // ---- programme reassignment: owner only, audited, blocked once applications exist ----
 const reassign=(program,headers=owner,s=slug)=>form("/forms/admin/control/course-program",{slug:s,program},headers);
 await reassign("step");assert.equal((await one("SELECT program FROM course_programs WHERE slug=?",slug)).program,"scs-independent","blocked by the application");
 // A fresh course without applications.
 r=await add({program:"scs-independent",email:"second@example.invalid",title:"Second Studio"});const slug2=loc(r).match(/course=([^&]+)/)[1];
 await reassign("step",other,slug2);assert.equal((await one("SELECT program FROM course_programs WHERE slug=?",slug2)).program,"scs-independent","non-owner refused");
 await reassign("p-inactive",owner,slug2);assert.equal((await one("SELECT program FROM course_programs WHERE slug=?",slug2)).program,"scs-independent","inactive programme refused");
 await db.prepare("INSERT INTO course_settings(slug,batch,status,schedule,mode) VALUES (?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET status='open'").bind(slug2,"batch-1","open","","online").run();
 await reassign("step",owner,slug2);assert.equal((await one("SELECT program FROM course_programs WHERE slug=?",slug2)).program,"scs-independent","blocked by an active batch");
 await db.prepare("UPDATE course_settings SET status='closed' WHERE slug=?").bind(slug2).run();
 await db.prepare("INSERT INTO programs(slug,name,tagline,description,audience,stage_order,colour,glb,visible,created_at) VALUES ('other-live','Other','','','',70,'#123456',0,1,?)").bind(now).run();
 await db.prepare("INSERT INTO programme_profiles(slug,code,kind,status,certificate_authority,updated_at) VALUES ('other-live','O','other','active','SCS',?)").bind(now).run();
 await db.prepare("UPDATE course_approvals SET stage='terms_approved' WHERE slug=?").bind(slug2).run();
 await reassign("other-live",owner,slug2);assert.equal((await one("SELECT program FROM course_programs WHERE slug=?",slug2)).program,"other-live");
 assert.ok(await one("SELECT 1 x FROM admin_audit WHERE action='course programme reassigned' AND target=? AND previous='scs-independent' AND next='other-live'",slug2));
 assert.equal((await one("SELECT stage FROM course_approvals WHERE slug=?",slug2)).stage,"programme_selected","approval restarts under the new programme");
 // Certificates and payments also lock it.
 await db.prepare("INSERT INTO course_settings(slug,batch,status,schedule,mode) VALUES (?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET status='closed'").bind(slug2,"batch-1","closed","","online").run();

 // ---- coordinator of the programme: may move non-commercial steps; commercial confirmation needs approved terms ----
 r=await add({program:"scs-independent",email:"third@example.invalid",title:"Third Studio"});const slug3=loc(r).match(/course=([^&]+)/)[1];
 const mkAdmin=async(email)=>{const id=crypto.randomUUID(),raw=randomBytes(32).toString("hex");
  await db.prepare("INSERT INTO delegated_admins(id,email,added_by,created_at,google_subject) VALUES (?,?,?,?,?)").bind(id,email,"owner@example.invalid",now,"sub-"+id).run();
  await db.prepare("INSERT INTO portal_sessions(key,role,account,expires_at) VALUES (?,?,?,?)").bind(createHash("sha256").update(raw).digest("hex"),"admin","delegated-admin:"+id,Date.now()+3600000).run();
  return {cookie:"__Host-scs-active-portal="+raw};};
 const coord=await mkAdmin("coord@example.invalid");
 const stage3=async()=>(await one("SELECT stage FROM course_approvals WHERE slug=?",slug3)).stage;
 r=await form("/admin/course-approval",{slug:slug3,op:"advance"},coord);assert.match(loc(r),/approval-blocked/,"not yet a coordinator");
 await db.prepare("INSERT INTO programme_staff(email,programme,role,active,updated_at) VALUES ('coord@example.invalid','scs-independent','coordinator',1,?)").bind(now).run();
 r=await form("/admin/course-approval",{slug:slug3,op:"advance"},coord);assert.match(loc(r),/approval-saved/);assert.equal(await stage3(),"curriculum_ready");
 await db.prepare("UPDATE course_approvals SET stage='expert_approved' WHERE slug=?").bind(slug3).run();
 r=await form("/admin/course-approval",{slug:slug3,op:"advance",fee:"900"},coord);assert.match(loc(r),/approval-blocked/,"no approved terms row");
 await db.prepare("INSERT INTO course_engagements(id,programme,slug,faculty_id,status,created_at) VALUES ('eng-1','scs-independent',?,?,'proposed',?)").bind(slug3,(await one("SELECT faculty_id f FROM course_approvals WHERE slug=?",slug3)).f,now).run();
 await db.prepare("INSERT INTO engagement_terms(engagement_id,version,method,amount,approval,created_at) VALUES ('eng-1',1,'percent',40,'approved',?)").bind(now).run();
 r=await form("/admin/course-approval",{slug:slug3,op:"advance",fee:"900"},coord);assert.match(loc(r),/approval-saved/);assert.equal(await stage3(),"terms_approved");
 // A coordinator of another programme gets nothing.
 await db.prepare("INSERT INTO programme_staff(email,programme,role,active,updated_at) VALUES ('elsewhere@example.invalid','other-live','coordinator',1,?)").bind(now).run();
 r=await form("/admin/course-approval",{slug:slug3,op:"back",note:"coordinator elsewhere"},await mkAdmin("elsewhere@example.invalid"));assert.match(loc(r),/approval-blocked/);assert.equal(await stage3(),"terms_approved");
 // STEP courses cannot enter the approval workflow at all.
 r=await form("/admin/course-approval",{slug:stepSlug,op:"advance"},owner);assert.match(loc(r),/approval-blocked/);assert.equal(await one("SELECT 1 x FROM course_approvals WHERE slug=?",stepSlug),null);

 // ---- admin course page shows programme + approval panel ----
 await db.prepare("INSERT INTO expert_profiles(faculty_id,category,review_status,updated_at) SELECT faculty_id,'industry','approved',? FROM course_approvals WHERE slug=?").bind(now,slug3).run();
 const panel=await (await scopedFetch(mf,O+"/admin?section=courses&view=catalogue&course="+slug3,{headers:owner})).text();
 assert.match(panel,/Approval/);assert.match(panel,/Terms approved/);assert.match(panel,/Applications can open for this course/);assert.match(panel,/Programme:/);
 const stepPanel=await (await scopedFetch(mf,O+"/admin?section=courses&view=catalogue&course="+stepSlug,{headers:owner})).text();
 assert.doesNotMatch(stepPanel,/id="course-approval"/);
 // A payment or certificate also locks the programme (not only applications).
 await db.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,payment_state) VALUES ('SCS-LOCK1','h1',?,?,'L','l@example.invalid','C',?,100,'paid')").bind(slug3,"batch-1",now).run();
 assert.match(await (await scopedFetch(mf,O+"/admin?section=courses&view=catalogue&course="+slug3,{headers:owner})).text(),/locked because the course has/);

 // ---- STEP is unaffected: no approval row, all openers work as before ----
 const step="python-for-data-analytics";
 await db.prepare("INSERT INTO course_settings(slug,batch,status,schedule,mode) VALUES (?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET status='closed'").bind(step,"batch-1","closed","","online").run();
 await bulk("open-applications",step);assert.equal(await status(step),"open");
 assert.equal(await one("SELECT 1 x FROM course_approvals WHERE slug=?",step),null);
 await bulk("close-applications",step);assert.equal(await status(step),"closed");
 await reassign("step",owner,step);// no-op or harmless for an unlinked STEP course without applications
 console.log("course-approval: all checks passed");
}finally{await mf.dispose();}
