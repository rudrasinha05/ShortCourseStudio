import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";

const O="https://site.test";
const root="dist/server";
const admin={"oai-authenticated-user-id":"test-owner","oai-authenticated-user-email":"owner@example.invalid"};

test("admin UX: overview queues, course/batch IDs, unified launch-a-batch + both faculty dropdowns, tab persistence, filter survival, and bulk scope",async()=>{
 const modules=["index.js",...(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")].map(f=>({type:"ESModule",path:root+"/"+f}));
 const mf=new Miniflare({
  modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],
  d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid"},
 });
 const req=(path,data=null,headers=admin)=>scopedFetch(mf,O+path,{
  method:data?"POST":"GET",
  headers:{...headers,...(data?{"content-type":"application/x-www-form-urlencoded",origin:O}:{})},
  body:data?new URLSearchParams(data).toString():undefined,
  redirect:"manual",
 });
 const html=async(path,headers=admin)=>{const r=await req(path,null,headers);assert.equal(r.status,200,path);return r.text();};
 try{
  const db=await mf.getD1Database("DB");
  for(const file of (await readdir("drizzle")).filter(p=>p.endsWith(".sql")).sort())
   for(const stmt of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(stmt.trim())await db.prepare(stmt.trim()).run();
 await seedFixtureCourses(db);

  // 1. Overview actionable queues: pending reviews, upcoming classes, payment exceptions, support requests.
  const futureIst=(hours)=>{
   const d=new Date(Date.now()+hours*3600000+19800000);
   return d.toISOString().slice(0,16);
  };
  await db.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,payment_state,order_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")
   .bind("SCS-11111111111111111111","h1","dbms","batch-1","Pending Queue Student","pending@example.invalid","Test College","2026-12-01T10:00:00Z",250000,"submitted","unpaid","order_Awaiting1").run();
  await db.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,payment_state,order_id,payment_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)")
   .bind("SCS-22222222222222222222","h2","dbms","batch-1","Refund Queue Student","refund@example.invalid","Test College","2026-12-01T11:00:00Z",250000,"declined","paid","order_PaidDeclined","pay_PaidDeclined").run();
  await db.prepare("INSERT INTO applicant_support(id,application_id,type,message,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?)")
   .bind("sup-1","SCS-11111111111111111111","payment","Check payment","open","2026-12-01T12:00:00Z","2026-12-01T12:00:00Z").run();
  await db.prepare("INSERT INTO class_sessions(slug,batch,day,starts_at,ends_at,live_url,replay_url) VALUES (?,?,?,?,?,?,?)")
   .bind("dbms","batch-1",1,futureIst(24),futureIst(27),"https://meet.example.invalid/1","").run();

  const overview=await html("/admin");
  assert.match(overview,/Actionable queues/);
  assert.match(overview,/href="\/admin\?section=students&amp;view=applications&amp;review=pending#applications"[^>]*><span>Pending reviews<\/span><strong>(?:<!-- -->)?1/);
  assert.match(overview,/href="\/admin\?section=classes&amp;view=schedule&amp;course=dbms#class-schedule"[^>]*><span>Upcoming classes<\/span><strong>(?:<!-- -->)?1/);
  assert.match(overview,/href="\/admin\?section=finance&amp;view=finance-ledger&amp;financeCheck=awaiting&amp;financeState=unpaid&amp;financeChannel=online#finance-workspace"[^>]*><span>Payment exceptions<\/span><strong>(?:<!-- -->)?2/);
  assert.match(overview,/href="\/admin\?section=students&amp;view=support#support-requests"[^>]*><span>Support requests<\/span><strong>(?:<!-- -->)?1/);

  // 2. Auto-create collision-safe uppercase Course IDs when creating new courses.
  const draftBase={visibility:"draft",create:"yes",track:"C Programming",format:"regular",summary:"Course summary text",outcome:"Course outcome text"};
  for(let i=0;i<5;i++){draftBase["topic"+i]="Topic "+i;draftBase["practical"+i]="Practical "+i;}
  const c1=await req("/forms/admin/control/catalogue",{...draftBase,slug:"studio-cpf-one",title:"C Programming Foundations"});
  assert.match(c1.headers.get("location"),/controlMessage=saved/);
  const c2=await req("/forms/admin/control/catalogue",{...draftBase,slug:"studio-cpf-two",title:"Cloud Python Fundamentals"});
  assert.match(c2.headers.get("location"),/controlMessage=saved/);

  const code1=await db.prepare("SELECT code FROM course_codes WHERE slug=?").bind("studio-cpf-one").first();
  const code2=await db.prepare("SELECT code FROM course_codes WHERE slug=?").bind("studio-cpf-two").first();
  assert.equal(code1?.code,"CPF");
  assert.equal(code2?.code,"CPF1");

  const catalogueHtml=await html("/admin?section=courses&view=catalogue");
  assert.match(catalogueHtml,/Course ID: <code>CPF<\/code>/);
  assert.match(catalogueHtml,/Course ID: <code>CPF1<\/code>/);
  assert.match(catalogueHtml,/data-course-id="CPF"/);
  assert.match(catalogueHtml,/data-title="C Programming Foundations"/);

  // 3. Unified "Launch a batch" journey + BOTH live-only faculty dropdowns.
  const fActiveId="11111111-1111-4111-8111-111111111111";
  const fActive2Id="22222222-2222-4222-8222-222222222222";
  const fInactiveId="33333333-3333-4333-8333-333333333333";
  await db.prepare("INSERT INTO faculty_profiles(id,email,name,department,designation,active,created_at) VALUES (?,?,?,?,?,?,?)")
   .bind(fActiveId,"live1@example.invalid","Live Faculty One","CSE","Prof",1,"2026-12-01T00:00:00Z").run();
  await db.prepare("INSERT INTO faculty_profiles(id,email,name,department,designation,active,created_at) VALUES (?,?,?,?,?,?,?)")
   .bind(fActive2Id,"live2@example.invalid","Live Faculty Two","CSE","Prof",1,"2026-12-01T00:00:00Z").run();
  await db.prepare("INSERT INTO faculty_profiles(id,email,name,department,designation,active,created_at) VALUES (?,?,?,?,?,?,?)")
   .bind(fInactiveId,"inactive@example.invalid","Inactive Faculty","CSE","Prof",0,"2026-12-01T00:00:00Z").run();

  const launchPage=await html("/admin/batches?course=dbms");
  assert.match(launchPage,/id="launch-wizard"/);
  assert.match(launchPage,/name="op" value="launch"/);
  assert.match((await html("/admin?section=courses&view=batch&course=dbms")),/Open Batches to launch/);
  assert.match(launchPage,/Live Faculty One/);
  assert.doesNotMatch(launchPage,/Inactive Faculty/);
  assert.match(launchPage,/name="fee"/);
  assert.match(launchPage,/name="applicationLimit"/);
  assert.match(launchPage,/name="closesAt"/);
  assert.match(launchPage,/name="faculty"/);
  assert.match(launchPage,/name="openApplications"/);

  // Reject inactive faculty in Launch a batch.
  const badFaculty=await req("/forms/admin/control/batch-switch",{
   slug:"dbms",batch:"batch-1",batchAction:"new",nextBatch:"",
   structuredSchedule:"1",batchStart:"2027-01-15T18:30",deliveryMode:"online",
   faculty:fInactiveId,
  });
  assert.match(badFaculty.headers.get("location"),/controlMessage=invalid/);
  assert.equal((await db.prepare("SELECT batch FROM course_settings WHERE slug='dbms'").first())?.batch??"batch-1","batch-1");

  // Launch batch with schedule, fee, seats, deadline, live faculty #1, and open applications immediately.
  const launched=await req("/forms/admin/control/batch-switch",{
   slug:"dbms",batch:"batch-1",batchAction:"new",nextBatch:"",
   structuredSchedule:"1",batchStart:"2027-01-15T18:30",deliveryMode:"hybrid",venue:"Hall B",
   fee:"1999.50",applicationLimit:"45",closesAt:"2027-01-14T23:59",paymentPaused:"no",
   faculty:fActiveId,openApplications:"yes",
  });
  assert.match(launched.headers.get("location"),/controlMessage=saved/);

  const settings=await db.prepare("SELECT batch,schedule,mode,status FROM course_settings WHERE slug='dbms'").first();
  assert.match(settings.batch,/^dds-\d{4}-01$/);
  assert.equal(settings.schedule,"Starts 15 January 2027 at 6:30 PM IST");
  assert.equal(settings.mode,"Online and offline · Hall B");
  assert.equal(settings.status,"open");

  const rules=await db.prepare("SELECT application_limit,fee_paise,closes_at,payment_paused FROM batch_rules WHERE slug='dbms' AND batch=?").bind(settings.batch).first();
  assert.equal(rules.application_limit,45);
  assert.equal(rules.fee_paise,199950);
  assert.equal(rules.payment_paused,0);
  assert.ok(rules.closes_at.startsWith("2027-01-14T18:29"));

  const assign1=await db.prepare("SELECT faculty_id FROM faculty_assignments WHERE slug='dbms' AND batch=?").bind(settings.batch).first();
  assert.equal(assign1?.faculty_id,fActiveId);

  // Public apply page reflects the launched batch & custom fee.
  const applyHtml=await html("/apply?course=dbms",{"oai-authenticated-user-id":"stu","oai-authenticated-user-email":"stu@example.invalid"});
  assert.match(applyHtml,/₹1,999\.50/);
  assert.match(applyHtml,/Hall B/);

  // Separate "Faculty for this batch" dropdown on admissions form (intake-panel.tsx) ALSO saves faculty assignment.
  const admissionsHtml=await html("/admin?section=courses&view=admissions&course=dbms");
  assert.match(admissionsHtml,/Faculty for this batch/);
  assert.match(admissionsHtml,new RegExp(`Course ID: <code>DDS<\\/code> · Batch ID: <code>${settings.batch.toUpperCase()}<\\/code>`));
  assert.doesNotMatch(admissionsHtml,/Inactive Faculty/);

  const reassigned=await req("/forms/admin/intake",{
   slug:"dbms",batch:settings.batch,structuredSchedule:"1",
   batchStart:"2027-01-15T18:30",deliveryMode:"hybrid",venue:"Hall B",
   faculty:fActive2Id,status:"open",
  });
  assert.match(reassigned.headers.get("location"),/intakeMessage=intake-faculty-saved/);
  const assign2=await db.prepare("SELECT faculty_id FROM faculty_assignments WHERE slug='dbms' AND batch=?").bind(settings.batch).first();
  assert.equal(assign2?.faculty_id,fActive2Id);

  // Close current batch, launch a second draft batch, then restore the previous batch.
  await req("/forms/admin/intake",{slug:"dbms",batch:settings.batch,structuredSchedule:"1",batchStart:"2027-01-15T18:30",deliveryMode:"hybrid",venue:"Hall B",faculty:"",status:"closed"});
  const secondLaunch=await req("/forms/admin/control/batch-switch",{
   slug:"dbms",batch:settings.batch,batchAction:"new",nextBatch:"",
   structuredSchedule:"1",batchStart:"2027-02-10T18:00",deliveryMode:"online",openApplications:"no",opensAt:"2099-12-01T10:00",closesAt:"2099-12-31T10:00",
  });
  assert.match(secondLaunch.headers.get("location"),/controlMessage=saved/);
  const secondSettings=await db.prepare("SELECT batch,status FROM course_settings WHERE slug='dbms'").first();
  assert.match(secondSettings.batch,/^dds-\d{4}-02$/);
  assert.equal(secondSettings.status,"soon");

  const restored=await req("/forms/admin/control/batch-switch",{
   slug:"dbms",batch:secondSettings.batch,batchAction:"restore",nextBatch:settings.batch,
  });
  assert.match(restored.headers.get("location"),/controlMessage=saved/);
  assert.equal((await db.prepare("SELECT batch FROM course_settings WHERE slug='dbms'").first())?.batch,settings.batch);

  // 4. Persistent selected course/batch across /admin tabs + filter survival on audit restore + bulk scope confirmation.
  const tabsPage=await html("/admin?section=courses&view=batch&course=dbms");
  assert.match(tabsPage,/href="\/admin\?section=classes&amp;course=dbms"/);
  assert.match(tabsPage,/href="\/admin\?section=courses&amp;view=admissions&amp;course=dbms"/);
  const classesPage=await html("/admin?section=classes&course=dbms");
  assert.match(classesPage,/aria-label="Selected course and batch"/);
  assert.match(classesPage,/Database Design &amp; SQL Foundations(?:<!-- -->)? · Course ID: (?:<!-- -->)?<code>DDS<\/code>/);
  assert.match(classesPage,new RegExp(`Batch ID: (?:<!-- -->)?<code>${settings.batch.toUpperCase()}<\\/code>`));

  await req("/forms/admin/control/content",{slug:"dbms",catalogue:"First Edit"});
  await req("/forms/admin/control/content",{slug:"dbms",catalogue:"Second Edit"});
  const auditRow=await db.prepare("SELECT id FROM admin_audit WHERE action='save content' ORDER BY id DESC LIMIT 1").first();
  const auditPage=await html("/admin?section=reports&view=audit&q=content&actor=owner%40example.invalid");
  assert.match(auditPage,/name="returnAuditQ" value="content"/);
  assert.match(auditPage,/name="returnAuditActor" value="owner@example\.invalid"/);
  const restoredAudit=await req("/forms/admin/control/restore",{
   slug:"dbms",event:String(auditRow.id),returnAuditQ:"content",returnAuditActor:"owner@example.invalid",
  });
  const loc=restoredAudit.headers.get("location");
  assert.match(loc,/q=content/);
  assert.match(loc,/actor=owner%40example\.invalid/);

  // Bulk confirmation requires scope (count + names) for all bulk actions.
  const bulkSource=await readFile("app/admin/course-bulk-tools.tsx","utf8");
  assert.doesNotMatch(bulkSource,/confirm:false/);
  assert.match(bulkSource,/Scope \(\{count\} course/);
 }finally{
  await mf.dispose();
 }
});
