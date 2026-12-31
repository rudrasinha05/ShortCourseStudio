#!/usr/bin/env node
// LOCAL-ONLY load-test seeder. Builds a synthetic ~100k-student database inside Miniflare's local D1
// persistence directory. It never talks to Cloudflare: there is no wrangler call, no API token, no remote binding.
//
//   node scripts/loadtest-seed.mjs --persist .loadtest/state            # all migrations, then seed
//   node scripts/loadtest-seed.mjs --persist .loadtest/state --skip 0061 # baseline: leave a migration out
//   node scripts/loadtest-seed.mjs --persist .loadtest/state --students 5000 --applications 7500 # small smoke seed
//
// Safety rules (the script exits with an error instead of running when any of them fails):
//  * --persist is mandatory and must be a relative-or-absolute directory on this machine, not a URL.
//  * the directory must be empty/new, or already contain the marker file `.scs-loadtest` this script writes.
//    So it can never overwrite the normal `.wrangler/state` dev database or anything else.
//  * CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID in the environment make it refuse, to rule out a mix-up.
import {mkdir,readFile,readdir,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {Miniflare} from "miniflare";

const arg=(name,fallback)=>{const i=process.argv.indexOf("--"+name);return i>0&&process.argv[i+1]&&!process.argv[i+1].startsWith("--")?process.argv[i+1]:fallback};
const flag=name=>process.argv.includes("--"+name);
const die=m=>{console.error("loadtest-seed: "+m);process.exit(2)};

const persistArg=arg("persist","");
if(!persistArg)die("--persist <local directory> is required (for example .loadtest/state). Nothing was touched.");
if(/^[a-z][a-z0-9+.-]*:\/\//i.test(persistArg))die("--persist must be a local directory, not a URL.");
if(process.env.CLOUDFLARE_API_TOKEN||process.env.CLOUDFLARE_ACCOUNT_ID)die("Cloudflare credentials are set in this shell. Unset them first; this script is local-only and will not run beside production credentials.");
const persist=resolve(persistArg);
const marker=resolve(persist,".scs-loadtest");
let existing=[];
try{existing=await readdir(persist)}catch{}
if(existing.length&&!existing.includes(".scs-loadtest"))die(persist+" is not empty and was not created by this script. Pick a new directory (it will not be overwritten).");
if(existing.includes(".scs-loadtest")&&!flag("reset")&&existing.some(x=>x!==".scs-loadtest"))die(persist+" already holds a seeded load-test database. Pass --reset to delete it and reseed, or use another directory.");
if(flag("reset")&&existing.includes(".scs-loadtest")){
 const {rm}=await import("node:fs/promises");
 for(const f of existing)await rm(resolve(persist,f),{recursive:true,force:true});
}
await mkdir(persist,{recursive:true});
await writeFile(marker,"SCS load-test database. Synthetic data only. Safe to delete.\n");

const STUDENTS=Number(arg("students","100000")),APPS=Number(arg("applications","150000"));
const COURSES=40,BATCHES=5;                      // batches 1..5 per course plus the open intake batch ("batch-1")
const skip=(arg("skip","")||"").split(",").filter(Boolean);
const t0=Date.now();
const mf=new Miniflare({modules:true,script:"export default{fetch(){return new Response('ok')}}",compatibilityDate:"2026-05-15",d1Databases:["DB"],d1Persist:resolve(persist,"v3","d1")});
const db=await mf.getD1Database("DB");
const lap=(label,since)=>console.log("  "+label.padEnd(34)+((Date.now()-since)/1000).toFixed(1)+"s");

// 1. schema: every drizzle migration in order, optionally leaving some out (used to build the "before" baseline).
let since=Date.now();
for(const file of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort()){
 if(skip.some(s=>file.startsWith(s)))continue;
 for(const s of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
}
lap("migrations",since);

// numbers 1..N as a recursive CTE so rows are generated inside SQLite (fast, deterministic, no network).
const nums=n=>`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<${n})`;
const run=async(label,sql)=>{const s=Date.now();await db.prepare(sql).run();lap(label,s)};
const sid=expr=>`printf('00000000-0000-4000-8000-%012x',${expr})`;  // uuid-shaped student ids
const aid=expr=>`printf('SCS-%020X',${expr})`;                       // SCS-<20 hex> application references

// 2. catalogue: 40 courses (fixture definitions first, synthetic ones after), settings, programmes, batches.
since=Date.now();
const fixtures=JSON.parse(await readFile("tests/helpers/fixture-courses.json","utf8"));
const courses=[];
for(let i=0;i<COURSES;i++){
 const base=fixtures[i%fixtures.length];
 courses.push(i<fixtures.length?base:{...base,slug:base.slug+"-"+i,title:base.title+" "+(i+1)});
}
courses.sort((a,b)=>a.slug<b.slug?-1:a.slug>b.slug?1:0);   // same order as SQL ORDER BY slug, so batch keys match the applications
for(const [i,c] of courses.entries()){
 await db.prepare("INSERT OR REPLACE INTO course_catalogue (slug,visibility,definition) VALUES (?,?,?)").bind(c.slug,"published",JSON.stringify(c)).run();
 await db.prepare("INSERT OR REPLACE INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,?,?,?,?)").bind(c.slug,"batch-1","open","Starts 05 January 2027 at 6:00 PM IST","Online").run();
 await db.prepare("INSERT OR REPLACE INTO batch_rules (slug,batch,application_limit,closes_at) VALUES (?,?,?,?)").bind(c.slug,"batch-1",0,"").run();
 await db.prepare("INSERT OR REPLACE INTO batch_archive (slug,batch,schedule,mode,status) VALUES (?,?,?,?,?)").bind(c.slug,"batch-1","Starts 05 January 2027","Online","running").run();
 if(i%4===1)await db.prepare("INSERT OR REPLACE INTO course_programs (slug,program) VALUES (?,?)").bind(c.slug,"scs-independent").run();
 for(let b=1;b<=BATCHES;b++){
  const key="lt"+String(i).padStart(2,"0")+"-b"+String(b).padStart(2,"0");
  await db.prepare("INSERT OR REPLACE INTO batch_archive (slug,batch,schedule,mode,status) VALUES (?,?,?,?,?)").bind(c.slug,key,"Starts 05 January 2027","Online",b<=2?"completed":"running").run();
  await db.prepare("INSERT OR REPLACE INTO batch_rules (slug,batch,application_limit,closes_at) VALUES (?,?,?,?)").bind(c.slug,key,0,"").run();
 }
}
lap("courses/settings/batches",since);

// class sessions (5 days per batch), assessments (1 per day), faculty (60) and one assignment per batch.
await run("class_sessions",`INSERT OR REPLACE INTO class_sessions(slug,batch,day,starts_at,ends_at,live_url,replay_url)
 SELECT s.slug,a.batch,d.day,printf('2027-01-%02dT18:00',d.day+5),printf('2027-01-%02dT19:30',d.day+5),'https://meet.example.invalid/room','' FROM batch_archive a JOIN course_settings s ON s.slug=a.slug,
 (SELECT 1 AS day UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5) d WHERE a.batch<>'batch-1'`);
await run("assessments",`INSERT OR REPLACE INTO assessments(slug,batch,day,title,questions,pass_percent,duration_minutes,updated_at)
 SELECT a.slug,a.batch,d.day,'Day '||d.day||' test','[]',50,30,1700000000000 FROM batch_archive a,
 (SELECT 1 AS day UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5) d WHERE a.batch<>'batch-1'`);
await run("faculty_profiles (60)",`${nums(60)} INSERT OR REPLACE INTO faculty_profiles(id,email,name,department,designation,qualification,active,created_at,bio)
 SELECT printf('00000000-0000-4000-9000-%012x',i),'faculty'||i||'@example.invalid','Faculty '||i,'CSE','Assistant Professor','M.Tech',1,'2026-01-01T00:00:00.000Z','' FROM n`);
await run("faculty_assignments",`INSERT OR REPLACE INTO faculty_assignments(slug,batch,faculty_id,earned,paid)
 SELECT a.slug,a.batch,printf('00000000-0000-4000-9000-%012x',1+abs(random())%60),(abs(random())%40)*100000,(abs(random())%20)*100000 FROM batch_archive a WHERE a.batch<>'batch-1'`);
await run("faculty_payout_statements",`INSERT OR REPLACE INTO faculty_payout_statements(id,faculty_id,slug,batch,gross_paise,tds_bps,tds_paise,net_paise,status,reference,issued_by,issued_at)
 SELECT 'ps-'||f.slug||'-'||f.batch,f.faculty_id,f.slug,f.batch,f.earned,1000,f.earned/10,f.earned-f.earned/10,'issued','','admin@example.invalid','2026-12-01T00:00:00.000Z' FROM faculty_assignments f`);
await run("faculty_progress",`INSERT OR REPLACE INTO faculty_progress(slug,batch,day,completed_at)
 SELECT a.slug,a.batch,d.day,'2026-12-0'||d.day FROM batch_archive a,(SELECT 1 AS day UNION SELECT 2 UNION SELECT 3) d WHERE a.status='completed' AND a.batch<>'batch-1'`);

// 3. students: accounts + onboarding profile.
await run("student_accounts ("+STUDENTS+")",`${nums(STUDENTS)} INSERT INTO student_accounts(id,username,email,full_name,password,created_at)
 SELECT ${sid("i")},'student'||i,'student'||i||'@example.invalid','Student Number '||i,'pbkdf2-sha256:'||printf('%032x',i)||':'||printf('%064x',i),1700000000000+i*1000 FROM n`);
await run("student_onboarding",`${nums(STUDENTS)} INSERT INTO student_onboarding(student_id,phone,college_type,college_name,programme,academic_year,college_id_key,id_status,completed_at,verified_phone,city,state)
 SELECT ${sid("i")},printf('9%09d',i),CASE WHEN i%10<6 THEN 'glbajaj' ELSE 'other' END,CASE WHEN i%10<6 THEN 'GL Bajaj Institute' ELSE 'College '||(i%300) END,'B.Tech CSE','3','', CASE i%4 WHEN 0 THEN 'verified' WHEN 1 THEN 'pending' ELSE 'none' END,'2026-06-01T00:00:00.000Z',printf('9%09d',i),'Greater Noida','Uttar Pradesh' FROM n`);

// 4. applications. Paid students are assigned to batches 1..5 of their course; the rest stay in the open intake batch.
await run("applications ("+APPS+")",`${nums(APPS)}, x AS (
  SELECT i,((i+((i-1)/${STUDENTS})*17)%${COURSES}) AS c,((i-1)%${STUDENTS})+1 AS s,(i/${COURSES})%10 AS pc FROM n
 ), cs AS (SELECT slug,row_number() OVER (ORDER BY slug)-1 AS k FROM course_settings)
 INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,order_id,payment_id,payment_state,review_state,class_access,student_user_id,form_answers,payment_order_mode,submitted_by_user_id,privacy_version)
 SELECT ${aid("x.i")},lower(hex(randomblob(32))),cs.slug,
  CASE WHEN x.pc<=6 THEN 'lt'||printf('%02d',x.c)||'-b0'||(1+((x.i/(${COURSES}*10))%${BATCHES})) ELSE 'batch-1' END,
  'Student Number '||x.s,'student'||x.s||'@example.invalid','College '||(x.s%300),
  strftime('%Y-%m-%dT%H:%M:%fZ','now','-'||(x.i%365)||' days','-'||((x.i*37)%86400)||' seconds'),99900,
  'order_'||x.i,CASE WHEN x.pc<=5 THEN 'pay_'||x.i END,
  CASE WHEN x.pc<=5 THEN 'paid' WHEN x.pc=6 THEN 'waived' ELSE 'unpaid' END,
  CASE WHEN x.pc<=6 THEN 'accepted' WHEN x.pc IN (7,8) THEN CASE WHEN x.i%2=0 THEN 'submitted' ELSE 'under_review' END ELSE 'declined' END,
  CASE WHEN x.pc<=6 THEN 1 ELSE 0 END,'student:'||${sid("x.s")},
  json_object('details',json_object('phone',printf('9%09d',x.s),'programme','B.Tech CSE','year','3')),
  CASE WHEN x.pc<=5 THEN 'live' END,'student:'||${sid("x.s")},'v1'
 FROM x JOIN cs ON cs.k=x.c`);

// 5. learning records (attendance, result, certificates) for accepted applications.
await run("learning_records + certificates",`INSERT INTO learning_records(application_id,attendance,score,result,certificate_id,issued_at,issued_name,issued_course)
 SELECT a.id,
  CASE a.batch WHEN 'batch-1' THEN '[]' ELSE json_array(1,2,3,4,5) END,
  60+(abs(random())%40),
  CASE WHEN a.batch GLOB '*-b0[12]' THEN CASE WHEN (abs(random())%10)<8 THEN 'passed' ELSE 'not_passed' END ELSE 'pending' END,
  NULL,NULL,NULL,NULL
 FROM applications a WHERE a.review_state='accepted' AND a.class_access=1`);
await run("certificates issued",`UPDATE learning_records SET certificate_id='SCS-C'||substr(application_id,5,2)||'-2026-B01-'||printf('%06d',rowid),issued_at='2026-12-01T10:00:00.000Z',issued_name='Student',issued_course='Course'
 WHERE result='passed' AND rowid%10<9`);

// 6. test submissions: 3 per accepted application in running/completed batches.
await run("assessment_attempts (~270k)",`INSERT INTO assessment_attempts(application_id,slug,batch,day,answers,correct,total,score_percent,submitted_at,status,violations)
 SELECT a.id,a.slug,a.batch,d.day,'[]',3+(abs(random())%3),5,60+(abs(random())%40),1767000000000+abs(random())%9000000,CASE WHEN abs(random())%50=0 THEN 'terminated' ELSE 'submitted' END,CASE WHEN abs(random())%25=0 THEN 1 ELSE 0 END
 FROM applications a,(SELECT 1 AS day UNION SELECT 2 UNION SELECT 3) d WHERE a.review_state='accepted' AND a.class_access=1 AND a.batch<>'batch-1'`);

// 7. notifications (3 per student), support tickets, payments extras, feedback, audit, mail.
await run("student_notifications ("+STUDENTS*3+")",`${nums(STUDENTS*3)} INSERT INTO student_notifications(id,student_id,kind,title,body,href,created_at,read_at)
 SELECT 'n'||i,${sid("((i-1)%"+STUDENTS+")+1")},CASE i%3 WHEN 0 THEN 'class' WHEN 1 THEN 'application' ELSE 'welcome' END,'Notice '||i,'Synthetic notification body','/student',1767000000000+i*1000,CASE WHEN i%3=0 THEN NULL ELSE 1767000000000+i*2000 END FROM n`);
await run("applicant_support (6000)",`${nums(6000)} INSERT INTO applicant_support(id,application_id,type,message,status,response,created_at,updated_at)
 SELECT 'sup'||i,${aid("((i*20-1)%"+APPS+")+1")},'question','Synthetic ticket '||i,CASE WHEN i%4=0 THEN 'open' ELSE 'closed' END,'', '2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z' FROM n`);
await run("payment_refunds (1500)",`${nums(1500)} INSERT INTO payment_refunds(id,application_id,payment_id,amount,kind,status,reason,requested_by,created_at,updated_at)
 SELECT 'ref'||i,${aid("((i*30-1)%"+APPS+")+1")},'pay_'||(((i*30-1)%${APPS})+1),99900,'standard',CASE WHEN i%3=0 THEN 'processed' ELSE 'requested' END,'','admin@example.invalid','2026-12-01T00:00:00.000Z','2026-12-0'||(1+i%9)||'T00:00:00.000Z' FROM n WHERE (((i*30-1)%${APPS})+1)%10<=5`);
await run("late_payments (600)",`${nums(600)} INSERT INTO late_payments(id,application_id,order_id,payment_id,amount,payment_mode,reason,status,created_at)
 SELECT 'late'||i,${aid("((i*41-1)%"+APPS+")+1")},'order_'||(((i*41-1)%${APPS})+1),'late_pay_'||i,99900,'live','after close',CASE WHEN i%3=0 THEN 'pending_admin' ELSE 'resolved' END,'2026-12-01T00:00:00.000Z' FROM n`);
await run("payment_webhook_events (40k)",`${nums(40000)} INSERT INTO payment_webhook_events(event_key,event_type,payment_mode,received_at,outcome)
 SELECT 'evt_'||i,'payment.captured','live',1767000000000+i*500,CASE i%20 WHEN 0 THEN 'ignored' ELSE 'processed' END FROM n`);
await run("course_feedback (30k)",`${nums(30000)} INSERT INTO course_feedback(id,application_id,slug,batch,rating,pace_rating,comment,created_at)
 SELECT 'fb'||i,l.application_id,a.slug,a.batch,3+(i%3),3,'','2026-12-01T00:00:00.000Z' FROM (SELECT application_id,row_number() OVER () AS i FROM learning_records WHERE result='passed' LIMIT 30000) l JOIN applications a ON a.id=l.application_id`);
await run("admin_audit (60k)",`${nums(60000)} INSERT INTO admin_audit(actor,action,target,created_at,previous,next)
 SELECT 'admin@example.invalid','review',${aid("((i-1)%"+APPS+")+1")},strftime('%Y-%m-%dT%H:%M:%fZ','now','-'||(i%300)||' days'),'submitted','accepted' FROM n`);
await run("bulk_messages + deliveries (60k)",`INSERT INTO bulk_messages(id,slug,batch,audience,subject,body,recipient_count,delivered_count,failed_count,actor,created_at)
 SELECT 'bm'||row_number() OVER (ORDER BY a.slug,a.batch),a.slug,a.batch,'all','Class update','Synthetic',0,0,0,'admin@example.invalid','2026-12-01T00:00:00.000Z' FROM batch_archive a WHERE a.batch<>'batch-1'`);
await run("bulk_message_deliveries",`${nums(60000)} INSERT INTO bulk_message_deliveries(id,message_id,recipient_email,student_user_id,status,error,created_at)
 SELECT 'bd'||i,'bm'||(1+i%200),'student'||(i%${STUDENTS}+1)||'@example.invalid',NULL,CASE WHEN i%30=0 THEN 'failed' ELSE 'sent' END,'','2026-12-01T00:00:00.000Z' FROM n`);
await run("mail_log (20k)",`${nums(20000)} INSERT INTO mail_log(id,sender,template,subject,course,batch,audience,recipients,sent,failed,reply_to,created_at)
 SELECT 'ml'||i,'admin@example.invalid','announcement','Synthetic','','','all',50,50,0,'',strftime('%Y-%m-%dT%H:%M:%fZ','now','-'||(i%200)||' days') FROM n`);
await run("seat_holds (5k)",`INSERT INTO seat_holds(application_id,slug,batch,held_at,expires_at,status,updated_at)
 SELECT id,slug,batch,1767000000000,1999999999999,'active',1767000000000 FROM applications WHERE payment_state='unpaid' AND review_state='submitted' LIMIT 5000`);
// Feature-flagged pages answer 404 while their flag is off, so switch the read/list flags on to measure them.
// Not switched on: transactional_emails and payment_live_status (they would try to reach outside services).
const flagSrc=await readFile("lib/feature-flags.ts","utf8");
const flagNames=[...(flagSrc.match(/export const FLAG_NAMES=\[([\s\S]*?)\] as const/)?.[1]??"").matchAll(/"([a-z_]+)"/g)].map(m=>m[1]).filter(n=>!["transactional_emails","payment_live_status"].includes(n));
await db.prepare("INSERT OR REPLACE INTO admin_settings(key,value,updated_at) VALUES ('swarm2_feature_flags',?,'2026-01-01')").bind(JSON.stringify(Object.fromEntries(flagNames.map(n=>[n,true])))).run();
await db.prepare("INSERT OR REPLACE INTO admin_staff(email,role,active,updated_at) VALUES ('admissions@example.invalid','admissions',1,'2026-01-01')").run();
for(const role of ["academic","finance","reports"])await db.prepare("INSERT OR REPLACE INTO admin_staff(email,role,active,updated_at) VALUES (?,?,1,'2026-01-01')").bind(role+"@example.invalid",role).run();

// 8. optional: --analyze refreshes planner statistics (off by default: a freshly grown production table has none either).
if(flag("analyze")){since=Date.now();await db.prepare("ANALYZE").run();lap("ANALYZE",since);}
const count=async t=>(await db.prepare("SELECT COUNT(*) AS n FROM "+t).first()).n;
const summary={};
for(const t of ["student_accounts","student_onboarding","applications","learning_records","assessment_attempts","student_notifications","payment_refunds","late_payments","applicant_support","course_catalogue","batch_archive","faculty_profiles"])summary[t]=await count(t);
console.log("\nSeeded rows:",JSON.stringify(summary));
console.log("Local database: "+persist+"  (took "+((Date.now()-t0)/1000).toFixed(0)+"s, skipped migrations: "+(skip.join(",")||"none")+")");
await mf.dispose();
process.exit(0);
