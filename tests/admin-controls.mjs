import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
const root="dist/server";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid",SCS_INITIAL_C_BATCH_OPEN:"1"}});
const admin={"oai-authenticated-user-id":"admin","oai-authenticated-user-email":"admin@example.invalid"};
const student={"oai-authenticated-user-id":"student","oai-authenticated-user-email":"test@example.invalid"};
const req=(path,data,headers={})=>scopedFetch(mf,"https://site.test"+path,{method:data?"POST":"GET",headers:{...headers,...(data?{"Content-Type":"application/x-www-form-urlencoded",Origin:"https://site.test"}:{})},body:data?new URLSearchParams(data).toString():undefined,redirect:"manual"});
const html=async(path,identity=path==="/apply"||path===apply?student:undefined)=>{const r=await req(path,null,identity);assert.equal(r.status,200,path);return r.text();};
const slug="c-by-horesh-sir",batch="batch-1",form={slug,batch,name:"Control Tester",email:"test@example.invalid",college:"Example College",consent:"yes",privacy_version:"2026-12-02"};
const apply="/apply?course="+slug;
const op=async(action,data)=>{const r=await req("/forms/admin/control/"+action,{slug,...data},admin);assert.equal(r.status,303);return r.headers.get("Location");};
try{
 const db=await mf.getD1Database("DB");
 for(const file of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort()){
  for(const s of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 }
 await seedFixtureCourses(db);
 await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,'batch-1','open','Starts 26 November 2026 at 8:00 PM IST','Online') ON CONFLICT(slug) DO NOTHING").bind(slug).run();
 const original=await html(apply);
 assert.match(original,/aria-label="Course application"/);
 assert.match(original,/Choose a course/);
 assert.match(original,/<select name="slug"[^>]*>/);
 assert.match(original,/Submit application/);
 assert.doesNotMatch(original,/Load course form|<h2>Batch application<\/h2>/);
 const signedIn=await html(apply,student);
 const emailInput=signedIn.match(/<input[^>]+name="email"[^>]*>/)?.[0]??"";
 assert.ok(emailInput,"The original form includes an email input");
 assert.doesNotMatch(emailInput,/readonly|disabled/i);
  assert.match(emailInput,/value="test@example.invalid"/);
 assert.match(signedIn,/Manage profile photo/);
 assert.doesNotMatch(await html(apply,{}),/test@example\.invalid|Manage profile photo|name="email"/);
 assert.doesNotMatch(original,/action="\/forms\/status"|Private tracking code/);
 assert.match(await html("/application-status"),/Recover an application/);
 assert.match(original,/Contact details/);
 assert.match(original,/Academic details/);
 assert.doesNotMatch(original,/Learning goals|What would you like to learn|name="motivation"|Batch-specific questions|Submitting does not confirm a seat/);
 assert.match(original,/Ready to build a new skill/);
 for(const field of ["phone","programme","year","interests","skills","skillLevel"])assert.match(original,new RegExp('name="'+field+'"'));
 assert.doesNotMatch(original,/name="field1"/);
 assert.match(await html("/apply"),/Submit application/);
 assert.equal((await req("/forms/admin/control/content",{catalogue:"No admin"})).status,403);
 const panel=await html("/admin",admin);
 assert.match(panel,/Quick actions/);
 assert.match(panel,/Awaiting review/);
 assert.doesNotMatch(panel,/name="customFields"|name="classReminder"|name="bio"|name="returnQ"/);
 for(const [path,field] of [
  ["courses&view=batch","customFields"],["courses&view=catalogue","visibility"],["website&view=content","headline"],
  ["website&view=messages","classReminder"],["students&view=applications","reference"],["permissions&permissionAssign=faculty","department"],["classes","live1"],["permissions&permissionAssign=staff","role"],
 ])assert.match(await html("/admin?section="+path,admin),new RegExp('name="'+field+'"'));
 assert.match(await html("/admin?section=reports&view=audit",admin),/Recent admin changes/);
 for(const [view,re] of [["admissions",/Application status by course/],["batch",/Batch history/],["batch",/Seats &amp; deadline/],["catalogue",/All courses at a glance/],["catalogue",/aria-label="Summary of /],["syllabus",/Course details/],["syllabus",/admin-fieldset admin-day/]])assert.match(await html("/admin?section=courses&view="+view,admin),re,view);
 {
  const ov=await html("/admin",admin);
  for(const t of [/Needs your attention/,/Classes/,/Tests and performance/,/Recent activity/,/Latest admin changes/,/Quick actions/])assert.match(ov,t);
 }
 const launch=await html("/admin?section=reports&view=launch",admin);
 assert.match(launch,/Launch readiness/);
 assert.match(launch,/Razorpay checkout/);
 assert.match(launch,/Not configured/);
 assert.match(launch,/aria-label="Open batch setup"/);
 assert.match(launch,/0\/5 sessions scheduled/);
 assert.match(launch,/0\/5 live links/);
 assert.match(launch,/0\/5 recordings added/);
 assert.match(launch,/Horesh Sir/);
 assert.match(launch,/₹2,500/);
 const timetable=await req("/forms/admin/sessions",{slug,batch,start1:"2026-11-26T21:00",end1:"2026-11-27T00:00",live1:"https://classes.example.invalid/private-day-1"},admin);
 assert.match(timetable.headers.get("Location"),/classes-saved/);
 const scheduled=await html("/admin?section=reports&view=launch",admin);
 assert.match(scheduled,/1\/5 sessions scheduled/);
 assert.match(scheduled,/1\/5 live links/);
 assert.match(scheduled,/Day 1 time differs/);
 assert.doesNotMatch(scheduled,/classes\.example\.invalid/);
 assert.equal((await req("/admin?section=reports&view=launch",null,student)).headers.get("location"),"/admin/login");
 assert.doesNotMatch(await html("/admin?section=faculty",admin),/name="live1"|name="customFields"|name="siteAnnouncement"/);
 for(const [v,re] of [["content",/Branding and header[\s\S]*Student dashboard[\s\S]*Save website content/],["messages",/Application accepted[\s\S]*Save on-site messages/],["banners",/Schedule and visibility[\s\S]*Save homepage banner/],["controls",/New applications[\s\S]*Online checkout[\s\S]*Save site-wide settings/]]){assert.match(await html("/admin?section=website&view="+v,admin),re,"website tab "+v)}
 assert.match(await op("content",{catalogue:"Training Catalogue QA",slides:slug,recommendations:slug,tagline:"Verified tagline",faq:"Contact course support"}),/controlMessage=saved/);
 assert.match(await html("/courses"),/Training Catalogue QA/);
 assert.match(await html("/student",student),/Verified tagline/);
 assert.match(await op("content",{catalogue:"Training Catalogue QA",slides:slug,recommendations:slug,tagline:"Verified tagline",faq:"Contact course support",notices:"Orientation moved | 2026-12-05 | https://example.com/orientation\nPlain notice | 2026-12-01",partners:"Acme Labs | Lab partner | | https://example.com"}),/controlMessage=saved/);
 { const home=await html("/");
   assert.match(home,/Orientation moved/);assert.match(home,/href="https:\/\/example.com\/orientation"/);assert.match(home,/Plain notice/);{const stepHome=await html("/programs/step");assert.match(stepHome,/Acme Labs/);assert.doesNotMatch(stepHome,/partner-mark">Cisco Webex/);}
   assert.equal((await op("content",{notices:"Bad link | 2026-12-01 | http://insecure.example",partners:""})).includes("controlMessage=saved"),false);
   assert.match(await op("content",{catalogue:"Training Catalogue QA",slides:slug,recommendations:slug,tagline:"Verified tagline",faq:"Contact course support",notices:"Undated notice\nScheduled later | 2999-01-01"}),/controlMessage=saved/);
   const dated=await html("/");assert.match(dated,/Undated notice/);assert.doesNotMatch(dated,/Scheduled later/);
   const adminPage=(await html("/admin?section=website&view=content",admin)).replaceAll("<!-- -->","");assert.match(adminPage,/Add a notice/); }
 { const none=await html("/");assert.doesNotMatch(none,/What students say/);const stepPage=await html("/programs/step");assert.match(stepPage,/What you take home/);assert.match(stepPage,/sample-certificate\.webp/);assert.doesNotMatch(none,/What you take home/);assert.match(none,/Programs on Short Course Studio/);assert.doesNotMatch(none,/class="institution-strip"/);assert.doesNotMatch(none,/About GL Bajaj/);assert.match(stepPage,/class="institution-strip"/);assert.match(stepPage,/STEP at GL Bajaj/);assert.match(none,/programs-menu/);assert.match(none,/href="\/programs\/step"/);
 { const host=await html("/host");assert.match(host,/Send an enquiry/);const bad=await req("/host/submit",{institution:"X",person:"Y",email:"nope",message:"short"});assert.equal(bad.status,303);assert.match(bad.headers.get("Location"),/status=invalid/);const ok=await req("/host/submit",{institution:"Example Institute",kind:"School",person:"Asha Rao",email:"asha@example.invalid",message:"We want to run a robotics program for Class 9 to 12."});assert.match(ok.headers.get("Location"),/status=sent/);const list=await (await req("/admin/host-enquiries",null,admin)).text();assert.match(list,/Example Institute/);assert.match(list,/Asha Rao/);const anon=await req("/admin/host-enquiries");assert.notEqual(anon.status,200); }
 { const idx=await html("/programs");assert.match(idx,/Programs for every stage/);assert.match(idx,/href="\/programs\/step"/);assert.equal((await req("/programs/does-not-exist")).status,404);const filt=await html("/courses?program=step");assert.match(filt,/Course catalogue/); }
   assert.match(await op("content",{catalogue:"Training Catalogue QA",slides:slug,recommendations:slug,tagline:"Verified tagline",faq:"Contact course support",reviews:"Test Student | Data Analytics | Clear daily practice and a helpful instructor."}),/controlMessage=saved/);
   const withReview=await html("/");assert.match(withReview,/What students say/);assert.match(withReview,/Clear daily practice and a helpful instructor\./);
   assert.equal((await op("content",{reviews:"Bad | Course | short"})).includes("controlMessage=saved"),false); }
 assert.match(await op("content",{catalogue:"Training Catalogue QA",slides:slug,recommendations:slug,tagline:"Verified tagline",faq:"Contact course support"}),/controlMessage=saved/);
 assert.match(await op("batch-rules",{batch,applicationLimit:"1",paymentPaused:"no",fee:"1750.50",customFields:"*Year of study"}),/controlMessage=saved/);
 const enhanced=await html(apply);
 assert.match(enhanced,/Batch-specific questions/);
 assert.match(enhanced.match(/<input[^>]*name="field1"[^>]*>/)?.[0]??"",/required/);
 assert.match(enhanced,/Year of study/);
 assert.match(enhanced,/₹1,750.50/);
 assert.match((await req("/forms/apply",form,student)).headers.get("Location"),/form-changed/);
 assert.match((await req("/forms/apply",{...form,formVersion:"1"},student)).headers.get("Location"),/invalid/);
 const detailed={detailed:"yes",phone:"+91 90000 00000",programme:"B.Tech CSE (AI)",year:"3",motivation:"Learn structured programming.",interests:"Computer Networks",skills:"Networking, Wireshark",skillLevel:"professional"};
 assert.match((await req("/forms/apply",{...form,...detailed,phone:"wrong",formVersion:"1",field1:"Third year"},student)).headers.get("Location"),/invalid/);
 assert.match((await req("/forms/apply",{...form,detailed:"yes",formVersion:"1",field1:"Third year"},student)).headers.get("Location"),/invalid/);
 const success=await req("/forms/apply",{...form,...detailed,formVersion:"1",field1:"Third year"},student);
 const receipt=success.headers.get("Location").replace("/apply/billing?","/apply?"),id=new URL(receipt,"https://site.test").searchParams.get("ref");
 assert.ok(id);
 assert.equal((await db.prepare("SELECT amount FROM applications WHERE id=?").bind(id).first()).amount,175050);
 assert.doesNotMatch(await html(apply),/Submit application/);
 assert.match((await req("/forms/apply",{...form,email:"other@example.invalid",formVersion:"1",field1:"Second year"},student)).headers.get("Location"),/not-open/);
 assert.match(await op("batch-rules",{batch,applicationLimit:"0",paymentPaused:"yes",fee:"2900",closesAt:"2020-01-01T10:00"}),/controlMessage=saved/);
 assert.match(await html(apply),/application deadline has passed/);
 const filtered=await html("/admin?q=Control%20Tester&batch=batch-1&application="+id,admin);
 assert.match(filtered,/Third year/);
 assert.match(filtered,/B.Tech CSE/);
 assert.doesNotMatch(filtered,/Learn structured programming/);
 await db.prepare("UPDATE applications SET form_answers=json_set(form_answers,'$.details.motivation',?) WHERE id=?").bind("Legacy learning goal",id).run();
 assert.match(await html("/admin?q=Control%20Tester&application="+id,admin),/Legacy learning goal/);
 assert.match(filtered,/Networking, Wireshark/);
 assert.match(filtered,/Working professional/);
 const matches=await html("/student?view=explore",student);
 assert.match(matches,/Interest: Computer Networks/);
 assert.match(matches,/Connects with your skills: Networking/);
 assert.doesNotMatch(matches.split('id="recommended"')[1],/<h4>C Programming<\/h4>|Python for Data Analytics/);
 const csv=await html("/forms/admin/export?q=Control%20Tester",admin);
 assert.match(csv,/Control Tester/);
 assert.doesNotMatch(await html("/forms/admin/export?q=missing",admin),/Control Tester/);
 assert.match(await op("note",{id,note:"Internal only note"}),/controlMessage=saved/);
 assert.match(await html("/admin?q=Control%20Tester&application="+id,admin),/Internal only note/);
 assert.doesNotMatch(await html("/student",student),/Internal only note/);
 assert.match(await op("materials",{batch,resourceTitle1:"Private lab handout",resourceUrl1:"https://example.invalid/class",recordingFields:"yes",recordingUrl1:"https://webex.example.invalid/rec1"}),/controlMessage=saved/);
 assert.match(await op("materials",{batch,resourceTitle1:"Half",resourceUrl1:""}),/controlMessage=invalid/);
 for(const day of [1,2])await db.prepare("UPDATE batch_learning_material SET slides_title=?,slides_url=? WHERE slug=? AND batch=? AND day=?").bind("Day "+day+" deck","/api/class-slides?slug="+slug+"&batch="+batch+"&day="+day,slug,batch,day).run();
 assert.doesNotMatch(await html("/student?view=courses",student),/Private lab handout/);
 assert.match(await op("learning",{id,result:"passed"}),/controlMessage=invalid/);
 assert.match(await op("offline-payment",{id,reference:"TEST-01",amount:"2900"}),/controlMessage=invalid/);
 assert.match(await op("offline-payment",{id,reference:"TEST-01",amount:"1750.50"}),/controlMessage=saved/);
 const verified=await db.prepare("SELECT payment_state,class_access FROM applications WHERE id=?").bind(id).first();
 assert.equal(verified.payment_state,"paid");
 // A verified offline fee enrolls the student, the same as an online capture.
 assert.equal(verified.class_access,1);
 await req("/forms/admin/review",{id,slug,review:"accepted"},admin);
 await req("/forms/admin/class-access",{id,slug,grant:"yes"},admin);
 assert.match(await op("learning",{id,present1:"yes",present3:"yes",score:"89",result:"passed"}),/controlMessage=saved/);
 assert.match(await op("certificate",{id,operation:"issue"}),/controlMessage=saved/);
 const cert=await db.prepare("SELECT certificate_id FROM learning_records WHERE application_id=?").bind(id).first();
 assert.match(cert.certificate_id,/^SCS-[A-Z0-9]{2,6}-\d{4}-B\d+-0001$/);
 assert.match(await html("/certificate?id="+cert.certificate_id),/Control Tester/);
 assert.match(await html("/certificate?id="+cert.certificate_id),/Batch ID/);
 assert.match(await html("/student?view=courses&course="+id,student),/Private lab handout/);
 {
  const past=new Date(Date.now()-3600e3).toISOString().slice(0,16),start=new Date(Date.now()-2*3600e3).toISOString().slice(0,16),future=new Date(Date.now()+86400e3).toISOString().slice(0,16);
  const ist=(iso)=>new Date(new Date(iso+"Z").getTime()+330*60e3).toISOString().slice(0,16);
  await db.prepare("INSERT OR REPLACE INTO class_sessions(slug,batch,day,starts_at,ends_at,live_url,replay_url) VALUES(?,?,1,?,?,'','')").bind(slug,batch,ist(future),ist(new Date(Date.now()+90000e3).toISOString().slice(0,16))).run();
  const before=await html("/student?view=courses&course="+id,student);
  assert.match(before,/Course timeline/);
  assert.doesNotMatch(before,/Download slides/);
  await db.prepare("INSERT OR REPLACE INTO class_sessions(slug,batch,day,starts_at,ends_at,live_url,replay_url) VALUES(?,?,1,?,?,'','https://example.invalid/replay1'),(?,?,2,?,?,'','')").bind(slug,batch,ist(start),ist(past),slug,batch,ist(future),ist(new Date(Date.now()+90000e3).toISOString().slice(0,16))).run();
  const after=await html("/student?view=courses&course="+id,student);
  const flat=after.replaceAll("<!-- -->","");assert.match(flat,/Download slides: Day 1 deck/);assert.match(flat,/Watch Webex recording/);
  assert.doesNotMatch(flat,/Day 2 deck/);
  assert.match(after,/Slides unlock after this class ends/);
  assert.match(after,/20(?:<!-- -->)?% complete/);
 }
 {
  // Day tests: authored by admin, taken once by the student on the website after class, auto-graded, tracked.
  const good="Q: What is 2+2?\nA) 3\nB) 4\nC) 5\nAnswer: B\n\nQ: Capital of India?\nA) Delhi\nB) Pune\nAnswer: A";
  assert.match(await op("assessment",{batch,day:"1",title:"Broken",questions:"Q: no options\nAnswer: A",pass:"50"}),/controlMessage=invalid/);
  assert.match(await op("assessment",{batch,day:"1",title:"Day 1 quiz",questions:good,pass:"50"}),/controlMessage=saved/);
  assert.match(await op("assessment",{batch,day:"2",title:"Day 2 quiz",questions:good,pass:"60"}),/controlMessage=saved/);
  const course=await html("/student?view=courses&course="+id,student);
  assert.match(course,/Start test/);assert.match(course,/target="_blank"/);assert.match(course,/opens after this class ends/);
  assert.doesNotMatch(course,/Answer: B/);
  const testPage=await html("/student/assessment?course="+id+"&day=1",student);
  assert.match(testPage,/Before you start/);assert.match(testPage,/proctored|Proctored/i);assert.doesNotMatch(testPage,/Correct answer|"answer"/);
  const api=(path,body,headers=student)=>scopedFetch(mf,"https://site.test/student/assessment/"+path,{method:"POST",headers:{...headers,"Content-Type":"application/json",Origin:"https://site.test"},body:JSON.stringify({course:id,...body})});
  assert.equal((await api("start",{day:2})).status,403); // Day 2 class has not ended.
  assert.equal((await api("start",{day:1},{})).status,401);
  assert.equal((await scopedFetch(mf,"https://site.test/student/assessment/start",{method:"POST",headers:{...student,"Content-Type":"application/json",Origin:"https://evil.invalid"},body:JSON.stringify({course:id,day:1})})).status,403);
  const started=await(await api("start",{day:1})).json();
  assert.equal(started.state,"started");assert.equal(started.questions.length,2);assert.ok(!JSON.stringify(started).includes('"answer"'));
  assert.ok(started.deadline>Date.now());
  // Autosave is not a violation; leaving the tab is.
  assert.deepEqual(await(await api("event",{day:1,kind:"save",answers:[1,-1]})).json(),{violations:0,ended:false});
  assert.deepEqual(await(await api("event",{day:1,kind:"tab-hidden",answers:[1,-1]})).json(),{violations:1,ended:false});
  assert.equal((await(await api("start",{day:1})).json()).answers[0],1); // resume keeps saved answers
  assert.equal((await(await api("event",{day:1,kind:"fullscreen-exit",answers:[1,0]})).json()).violations,2);
  const result1=await(await api("submit",{day:1,answers:[1,0]})).json();
  assert.equal(result1.result,"submitted");
  assert.equal((await(await api("submit",{day:1,answers:[1,0]})).json()).result,"none");
  assert.equal((await(await api("start",{day:1})).json()).state,"already");
  const row=await db.prepare("SELECT correct,total,score_percent,status,violations FROM assessment_attempts WHERE application_id=? AND day=1").bind(id).first();
  assert.deepEqual({...row},{correct:2,total:2,score_percent:100,status:"submitted",violations:2});
  // Third violation ends the test automatically, graded on the last autosave.
  await db.prepare("DELETE FROM assessment_attempts WHERE application_id=?").bind(id).run();
  await api("start",{day:1});
  await api("event",{day:1,kind:"save",answers:[0,0]});
  await api("event",{day:1,kind:"tab-hidden"});await api("event",{day:1,kind:"window-blur"});
  assert.equal((await(await api("event",{day:1,kind:"camera-off"})).json()).ended,true);
  assert.deepEqual({...await db.prepare("SELECT correct,status,violations FROM assessment_attempts WHERE application_id=? AND day=1").bind(id).first()},{correct:1,status:"terminated",violations:3});
  // A session past its deadline is graded from the autosave when the page is next opened.
  await db.prepare("DELETE FROM assessment_attempts WHERE application_id=?").bind(id).run();
  await api("start",{day:1});await api("event",{day:1,kind:"save",answers:[1,0]});
  await db.prepare("UPDATE assessment_sessions SET deadline=? WHERE application_id=?").bind(Date.now()-120000,id).run();
  assert.match(await html("/student/assessment?course="+id+"&day=1",student),/The time limit ended/);
  assert.equal((await db.prepare("SELECT status FROM assessment_attempts WHERE application_id=? AND day=1").bind(id).first()).status,"expired");
  const result=await html("/student/assessment?course="+id+"&day=1",student);
  assert.match(result,/2(?:<!-- -->)?\/(?:<!-- -->)?2/);assert.match(result,/Your result/);
  const perf=await html("/student?view=courses&course="+id,student);
  assert.match(perf,/Your performance/);assert.match(perf,/Average score (?:<!-- -->)?100(?:<!-- -->)?%/);
  assert.match(await html("/admin?section=classes&course="+slug,admin),/Student performance/);
  assert.match((await req("/forms/admin/control/assessment-reset",{slug,id,day:"1"},admin)).headers.get("Location"),/controlMessage=saved/);
  assert.equal(await db.prepare("SELECT 1 FROM assessment_attempts WHERE application_id=?").bind(id).first(),null);
  assert.match(await op("assessment",{batch,day:"1",title:"",questions:"",pass:"50"}),/controlMessage=saved/);
 }
 assert.match(await html("/student?view=courses&course="+id,student),/Attendance:.*?2.*?5/s);
 assert.match(await op("certificate",{id,operation:"revoke"}),/controlMessage=saved/);
 assert.match(await html("/certificate?id="+cert.certificate_id),/No valid certificate/);
 assert.match(await op("notices",{accepted:"Review notice QA"}),/controlMessage=saved/);
 const cookie=success.headers.get("Set-Cookie").split(";")[0];
 assert.match(await html(receipt,{cookie}),/Review notice QA/);
 assert.match(await op("catalogue",{visibility:"archived"}),/controlMessage=saved/);
 assert.equal((await req("/courses/"+slug)).status,404);
 assert.doesNotMatch(await html("/"),/Landed jobs with Horesh Sir/);
 assert.match(await html("/student",student),/Enrolled courses/);
 assert.match(await op("catalogue",{visibility:"published"}),/controlMessage=saved/);
 assert.doesNotMatch(await html(apply),/Submit application/);
 assert.match(await op("batch-switch",{batch,nextBatch:"batch-2",batchAction:"new",opensAt:"2099-12-01T10:00",closesAt:"2099-12-31T10:00"}),/controlMessage=saved/);
 assert.match(await op("batch-switch",{batch:"batch-2",nextBatch:batch,batchAction:"restore"}),/controlMessage=saved/);
 // A blank Batch ID is generated (course ID + YYMM + serial) and the optional start and delivery are kept.
 assert.match(await op("batch-switch",{batch,nextBatch:"",batchAction:"new",schedule:"Starts 5 January 2027 at 6:00 PM IST",deliveryMode:"Online",opensAt:"2099-12-01T10:00",closesAt:"2099-12-31T10:00"}),/controlMessage=saved/);
 const made=await db.prepare("SELECT batch,schedule,mode,status FROM course_settings WHERE slug=?").bind(slug).first();
 assert.match(made.batch,/^[a-z0-9]{2,6}-b01$/);assert.equal(made.schedule,"Starts 5 January 2027 at 6:00 PM IST");assert.equal(made.mode,"Online");assert.equal(made.status,"soon");
 assert.match(await op("batch-switch",{batch:made.batch,nextBatch:batch,batchAction:"restore"}),/controlMessage=saved/);
 assert.doesNotMatch(await op("batch-switch",{batch,nextBatch:"",batchAction:"new",schedule:"x".repeat(81)}),/controlMessage=saved/);
 assert.equal((await db.prepare("SELECT batch FROM applications WHERE id=?").bind(id).first()).batch,"batch-1");
 const admissions={"oai-authenticated-user-id":"admissions","oai-authenticated-user-email":"admissions@example.invalid"};
 assert.match(await op("staff",{email:"admissions@example.invalid",role:"admissions",active:"yes"}),/controlMessage=saved/);
 assert.match(await html("/staff",admissions),/Update review/);
 assert.equal((await req("/admin?section=courses&view=batch",null,admissions)).headers.get("location"),"/admin/login");
 assert.equal((await req("/forms/admin/control/content",{catalogue:"Wrong role"},admissions)).status,403);
 assert.equal((await req("/forms/admin/control/offline-payment",{id,amount:"1750.50",reference:"TEST-X"},admissions)).status,403);
 assert.match((await req("/forms/student/support",{id,type:"correction",message:"Please correct my record."},student)).headers.get("Location"),/support-saved/);
 assert.match((await req("/forms/student/support",{id,type:"correction",message:"Another correction."},student)).headers.get("Location"),/support-duplicate/);
 assert.match((await req("/forms/student/support",{id,type:"payment",message:"Please check my payment."},student)).headers.get("Location"),/support-saved/);
 const support=await db.prepare("SELECT id FROM applicant_support WHERE application_id=? AND type='correction'").bind(id).first();
 assert.equal((await req("/forms/admin/control/support",{id:support.id,response:"Correction reviewed.",status:"resolved",staff:"yes"},admissions)).headers.get("Location"),"/staff?message=saved#support-requests");
 assert.match(await html("/student?view=support",student),/Correction reviewed/);
 assert.doesNotMatch(await html("/student?view=support",admissions),/Correction reviewed/);
 const staffPage="/admin?section=staff";
 const staffDirectory=await html(staffPage,admin);
 assert.match(staffDirectory,/Staff directory table/);
 assert.match(staffDirectory,/Add staff access/);
 assert.match(staffDirectory,/admissions@example[.]invalid/);
 assert.equal((await req("/admin?section=reports&view=access",null,admin)).headers.get("Location"),staffPage+"#staff-access");
 assert.match((await req(staffPage+"&staffEdit=admissions%40example.invalid",null,admin)).headers.get("Location"),/section=permissions&permissionAssign=staff/);
 assert.doesNotMatch(staffDirectory,/Save staff access|Enable staff access|Disable staff access/);
 assert.match(await op("staff",{operation:"access",email:"admissions@example.invalid",role:"finance",active:"no",returnStaffRole:"admissions"}),/section=staff&controlMessage=saved&staffRole=admissions/);
 const staffEntry=await db.prepare("SELECT role,active FROM admin_staff WHERE email=?").bind("admissions@example.invalid").first();
 assert.deepEqual(staffEntry,{role:"admissions",active:0});
 assert.equal((await db.prepare("SELECT next FROM admin_audit WHERE target=? ORDER BY id DESC LIMIT 1").bind("admissions@example.invalid").first()).next,"admissions:no");
 assert.doesNotMatch(await html(staffPage+"&staffRole=admissions&staffStatus=enabled",admin),/admissions@example[.]invalid/);
 assert.match(await html(staffPage+"&staffRole=admissions&staffStatus=disabled",admin),/admissions@example[.]invalid/);
 assert.equal((await req("/forms/admin/review",{id,review:"declined"},admissions)).status,403);
 const permissionsPage="/admin?section=permissions";
 const facultyId="af8c4d84-77b5-4e2d-ad6a-7cb907cc8521";
 await db.prepare("INSERT INTO faculty_profiles (id,email,name,department,designation,active,created_at) VALUES (?,?,?,?,?,?,?)")
  .bind(facultyId,"admissions@example.invalid","Shared Access","Engineering","Instructor",1,"2026-12-02T00:00:00Z").run();
 await db.prepare("INSERT INTO faculty_accounts (id,username,email,first_name,last_name,verified_at,created_at) VALUES (?,?,?,?,?,?,?)")
  .bind("permission-account","sharedaccess","admissions@example.invalid","Shared","Access",Date.now(),Date.now()).run();
 await db.prepare("INSERT INTO faculty_accounts (id,username,email,first_name,last_name,created_at) VALUES (?,?,?,?,?,?)")
  .bind("837cfb74-c085-4385-a7db-0b231419eae7","pendingaccess","pending@example.invalid","Pending","Access",Date.now()).run();
 { const fac=await html("/admin?section=faculty&view=directory",admin);assert.match(fac,/Pending payout/);assert.match(fac,/id="faculty-list"/);assert.match(fac,/data-status="active"/);assert.match(fac,/Shared Access/);assert.match(fac,/role="search"/);assert.match(fac,/Edit instructor profile/); }
 const permissions=await html(permissionsPage+"&permissionQ=Engineering",admin);
 assert.match(permissions,/Portal permissions table/);
 assert.match(permissions,/Shared Access/);
 assert.match(permissions,/Disable instructor access/);
 assert.match(permissions,/Enable staff access/);
 assert.doesNotMatch(permissions,/pending@example[.]invalid/);
 assert.match(await html(permissionsPage+"&permissionStatus=pending",admin),/pending@example[.]invalid/);
 const assignStaff=await op("staff",{email:"pending@example.invalid",role:"reports",active:"yes",returnPermissions:"yes"});
 assert.match(assignStaff,/section=permissions&controlMessage=saved/);
 assert.deepEqual(await db.prepare("SELECT role,active FROM admin_staff WHERE email=?").bind("pending@example.invalid").first(),{role:"reports",active:1});
 assert.equal((await db.prepare("SELECT verified_at FROM faculty_accounts WHERE id=?").bind("837cfb74-c085-4385-a7db-0b231419eae7").first()).verified_at,null);
 const facultyGrant=await req("/forms/admin/faculty",{
  email:"pending@example.invalid",name:"Pending Access",department:"Engineering",designation:"Instructor",
  returnPermissions:"yes",identityConfirmed:"yes",confirmAccountId:"837cfb74-c085-4385-a7db-0b231419eae7"
 },admin);
 assert.match(facultyGrant.headers.get("Location"),/section=permissions&portalMessage=faculty-added/);
 assert.ok((await db.prepare("SELECT verified_at FROM faculty_accounts WHERE email=?").bind("pending@example.invalid").first()).verified_at);
 assert.equal((await db.prepare("SELECT active FROM faculty_profiles WHERE email=?").bind("pending@example.invalid").first()).active,1);

 const disableFaculty=await req("/forms/admin/faculty-active",{id:facultyId,active:"no",returnPermissions:"yes",returnPermissionPortal:"faculty"},admin);
 assert.match(disableFaculty.headers.get("Location"),/section=permissions&permissionPortal=faculty&portalMessage=faculty-updated/);
 assert.equal((await db.prepare("SELECT active FROM faculty_profiles WHERE id=?").bind(facultyId).first()).active,0);
 assert.match(await op("staff",{operation:"access",email:"admissions@example.invalid",active:"yes",returnPermissions:"yes",returnPermissionRole:"admissions"}),/section=permissions&permissionRole=admissions&controlMessage=saved/);
 assert.equal((await db.prepare("SELECT active FROM faculty_profiles WHERE id=?").bind(facultyId).first()).active,0);
 assert.match(await html(permissionsPage+"&permissionPortal=staff&permissionStatus=enabled",admin),/Disable staff access/);
 assert.equal((await req("/forms/admin/control/staff",{operation:"access",email:"admissions@example.invalid",active:"no",returnPermissions:"yes"},admissions)).status,403);
 const draft={slug:"studio-test-draft",visibility:"draft",create:"yes",title:"Draft QA course",track:"C Programming",format:"regular",summary:"Course description",outcome:"Course outcome"};
 for(let i=0;i<5;i++){draft["topic"+i]="Topic "+i;draft["practical"+i]="Practical "+i;}
 assert.match(await op("catalogue",draft),/controlMessage=saved/);
 assert.equal((await req("/courses/studio-test-draft")).status,404);
 assert.match(await op("catalogue",{slug:draft.slug,visibility:"published"}),/controlMessage=saved/);
 assert.match(await html("/courses/studio-test-draft"),/Draft QA course/);
 const financeEmail="finance-reviewer@example.invalid";
 const financeUser={"oai-authenticated-user-id":"finance-staff","oai-authenticated-user-email":financeEmail};
 assert.match(await op("staff",{email:financeEmail,role:"finance",active:"yes"}),/controlMessage=saved/);
 const queuedId="SCS-AAAAAAAAAAAAAAAAAAAA", testId="SCS-BBBBBBBBBBBBBBBBBBBB";
 const registerFinance=(ref,payment,amount,order,paymentRef)=>db.prepare(`INSERT INTO applications
  (id,token_hash,slug,batch,name,email,college,created_at,amount,payment_state,order_id,payment_id)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
  .bind(ref,"private-hash",slug,"finance-test","Private Finance Student",ref.toLowerCase()+"@example.invalid","Private College",new Date().toISOString(),amount,payment,order,paymentRef).run();
 await registerFinance(queuedId,"unpaid",250000,"order_FinanceAwait",null);
 await registerFinance(testId,"test_paid",123456,"order_FinanceTest","pay_FinanceTest");
 const finance="/admin?section=finance";
 const overview=await html(finance+"&financeBatch=finance-test",admin);
 assert.match(overview,/Verified fees[\s\S]*₹0[\s\S]*Unpaid fees[\s\S]*₹2,500/);
 assert.match(overview,/Test payments[\s\S]*₹1,234.56/);
 assert.match(overview,/Assign Finance role/);
 assert.match(await html("/admin?section=permissions&permissionAssign=staff&permissionRole=finance",admin),/<option value="finance" selected=""/);
 const ledger=await html(finance+"&view=finance-ledger&financeBatch=finance-test&financeCheck=awaiting",admin);
 assert.match(ledger,/order_FinanceAwait/);
 assert.doesNotMatch(ledger,/pay_FinanceTest|Private Finance Student|private-hash/);
 assert.match(await html(finance+"&view=finance-batches&financeBatch=finance-test",admin),/Batch reconciliation[\s\S]*finance-test/);
 const financeExport="/forms/admin/finance-export?financeQ=order_FinanceAwait";
 assert.equal((await req(financeExport,null,admissions)).status,403);
 assert.match(await html(financeExport,financeUser),/order_FinanceAwait/);
 assert.doesNotMatch(await html(financeExport,financeUser),/Private Finance Student|example[.]invalid|private-hash/);
 assert.match(await html("/staff?financeView=finance-ledger&financeQ=order_FinanceAwait",financeUser),/Save verified payment/);
 const financeSaved=await req("/forms/admin/control/offline-payment",{
  staff:"yes",returnFinance:"yes",id:queuedId,amount:"2500",reference:"FINANCE-QA",financeQ:"order_FinanceAwait",
 },financeUser);
 assert.match(financeSaved.headers.get("Location"),/\/staff\?[^#]*financeMessage=saved[^#]*#finance-workspace/);
 assert.equal((await db.prepare("SELECT payment_state FROM applications WHERE id=?").bind(queuedId).first()).payment_state,"paid");
 const event=await db.prepare("SELECT id FROM admin_audit WHERE action='save content' ORDER BY id LIMIT 1").first();
 assert.match(await op("restore",{event:String(event.id)}),/controlMessage=saved/);
 assert.doesNotMatch(await html("/"),/Training Catalogue QA/);
 assert.match(await html("/admin?section=reports&view=audit",admin),/record verified offline payment|revoke certificate/);
 {
  const all=await html("/admin?section=reports&view=audit",admin);
  assert.match(all,/name="actor"/);assert.match(all,/name="from"/);assert.match(all,/changes?(<!-- -->)? found/);
  await db.prepare("INSERT INTO admin_audit(actor,action,target,created_at) VALUES ('filter.actor@example.invalid','filter probe','Probe Target One','2026-01-10T06:00:00.000Z')").run();
  await db.prepare("INSERT INTO admin_audit(actor,action,target,created_at) VALUES ('other.actor@example.invalid','other probe','Probe Target Two','2026-03-05T06:00:00.000Z')").run();
  const base="/admin?section=reports&view=audit";
  const byActor=await html(base+"&actor=filter.actor%40example.invalid",admin);
  assert.match(byActor,/Probe Target One/);assert.doesNotMatch(byActor,/Probe Target Two/);
  const byAction=await html(base+"&action=other%20probe",admin);
  assert.match(byAction,/Probe Target Two/);assert.doesNotMatch(byAction,/Probe Target One/);
  const byText=await html(base+"&q=target%20one",admin);
  assert.match(byText,/Probe Target One/);assert.doesNotMatch(byText,/Probe Target Two/);
  const byDate=await html(base+"&from=2026-03-01&to=2026-03-31",admin);
  assert.match(byDate,/Probe Target Two/);assert.doesNotMatch(byDate,/Probe Target One/);
  assert.match(await html(base+"&q=no-such-change-xyz",admin),/No changes match these filters/);
  assert.match(await html(base+"&q=%25%27%22&from=bad&page=-3",admin),/No changes match|changes? found/);
 }
 assert.doesNotMatch(await html("/admin?section=students&review=pending",admin),/Control Tester/);
 const back=await req("/forms/admin/review",{id,slug,review:"under_review",returnQ:"Control Tester",returnReview:"pending",returnBatch:batch},admin);
 const target=new URL(back.headers.get("Location"),"https://site.test");
 assert.equal(target.searchParams.get("section"),"students");
 assert.equal(target.searchParams.get("view"),"applications");
 assert.equal(target.searchParams.get("q"),"Control Tester");
 assert.equal(target.searchParams.get("review"),"pending");
 assert.match(await html("/admin?section=students&review=pending",admin),/Control Tester/);
 console.log("PASS: restored default form, admin authorization, publishing, batch history, intake limits, custom fields, fee snapshots, filtered export, offline payment, private notes, attendance, certificates, messages, rollback and Finance authorization, reporting, export and reconciliation.");
}finally{await mf.dispose();}
