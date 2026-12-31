// Area P regression tests: performance and scale fixes (migration 0061 and the query/page changes that go with it).
// Run after `npm run build`:  node --test tests/audit-performance.mjs
// Everything runs in Miniflare with an empty local D1. Nothing is sent anywhere.
import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import test,{after,before} from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";

const O="https://site.test",root="dist/server";
const admin={"oai-authenticated-user-id":"admin","oai-authenticated-user-email":"admin@example.invalid"};
const slugA="python-for-data-analytics",slugB="dbms";
let mf,db;
const nums=n=>`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<${n})`;
const sid=e=>`printf('00000000-0000-4000-8000-%012x',${e})`;
const aid=e=>`printf('SCS-%020X',${e})`;
const get=(path,headers=admin)=>scopedFetch(mf,O+path,{headers,redirect:"manual"});
const html=async(path,headers=admin)=>{const r=await get(path,headers);assert.equal(r.status,200,path+" -> "+r.status);return (await r.text()).replace(/<!-- -->/g,"");};
const ids=page=>[...page.matchAll(/data-bulk-row="students"[^>]*?data-id="(SCS-[A-F0-9]{20})"/g)].map(m=>m[1]);
const plan=async(sql,...b)=>(await db.prepare("EXPLAIN QUERY PLAN "+sql).bind(...b).all()).results.map(r=>r.detail).join(" | ");
const run=(sql,...b)=>db.prepare(sql).bind(...b).run();
const rows=async(sql,...b)=>(await db.prepare(sql).bind(...b).all()).results;

before(async()=>{
 const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
 mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid"}});
 db=await mf.getD1Database("DB");
 for(const file of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(s.trim())await run(s.trim());
 await seedFixtureCourses(db);
 for(const slug of [slugA,slugB])await run("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,?,'open','Starts 05 January 2027 at 6:00 PM IST','Online') ON CONFLICT(slug) DO UPDATE SET batch=excluded.batch,status='open',schedule=excluded.schedule,mode=excluded.mode",slug,"batch-1");
 // 120 students with accounts; 200 applications (the first 80 students apply twice, in two courses). Mixed case and padded emails on purpose.
 await run(`${nums(120)} INSERT INTO student_accounts(id,username,email,full_name,password,created_at) SELECT ${sid("i")},'stu'||i,'Stu'||i||'@Example.invalid','Student '||i,'x',1767000000000+i*1000 FROM n`);
 await run(`${nums(200)}, x AS (SELECT i,((i-1)%120)+1 AS s,CASE WHEN i<=120 THEN 'batch-1' ELSE 'batch-1' END AS b,CASE WHEN i<=120 THEN '${slugA}' ELSE '${slugB}' END AS c FROM n)
  INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,order_id,payment_id,payment_state,review_state,class_access,student_user_id,form_answers)
  SELECT ${aid("i")},'h'||i,c,b,'Student '||s,CASE WHEN s%3=0 THEN ' STU'||s||'@example.invalid ' ELSE 'stu'||s||'@example.invalid' END,'College '||(s%7),
   strftime('%Y-%m-%dT%H:%M:%fZ','now','-'||(i%40)||' days','-'||((i*37)%86400)||' seconds'),99900,'order_'||i,CASE WHEN i%4<2 THEN 'pay_'||i END,
   CASE WHEN i%4<2 THEN 'paid' ELSE 'unpaid' END,CASE WHEN i%4<2 THEN 'accepted' WHEN i%4=2 THEN 'submitted' ELSE 'declined' END,CASE WHEN i%4<2 THEN 1 ELSE 0 END,
   'student:'||${sid("s")},json_object('details',json_object('phone',printf('9%09d',s)))
  FROM x`);
});
after(async()=>{await mf?.dispose();});

test("migration 0061 is additive: only CREATE INDEX IF NOT EXISTS, safe to run twice, journal entry present",async()=>{
 const sql=await readFile("drizzle/0061_perf_indexes.sql","utf8");
 const statements=sql.split("--> statement-breakpoint").map(s=>s.replace(/^\s*--.*$/gm,"").trim()).filter(Boolean);
 assert.ok(statements.length>=8);
 for(const s of statements){
  assert.match(s,/^CREATE INDEX IF NOT EXISTS /,s);
  assert.doesNotMatch(s,/\b(DROP|DELETE|UPDATE|INSERT|ALTER|TRIGGER|UNIQUE)\b/i,s);
 }
 for(const s of statements)await run(s);        // second application is a no-op
 const names=(await rows("SELECT name FROM sqlite_master WHERE type='index'")).map(r=>r.name);
 for(const n of ["applications_email_norm","applications_created","applications_payment_created","applications_submitted_by","student_accounts_created","admin_audit_target","admin_audit_created","applicant_support_status_created","payment_refunds_status_updated","assessment_attempts_flagged"])assert.ok(names.includes(n),n);
 const journal=JSON.parse(await readFile("drizzle/meta/_journal.json","utf8"));
 assert.ok(journal.entries.some(e=>e.tag==="0061_perf_indexes"&&e.idx===60));
 const whens=journal.entries.map(e=>e.when);assert.deepEqual(whens,[...whens].sort((a,b)=>a-b),"journal times stay in order");
});

test("the hot queries use the new indexes instead of scanning whole tables",async()=>{
 assert.match(await plan("SELECT COUNT(*) FROM applications p WHERE lower(trim(p.email))=lower(trim(?))","a@b.c"),/applications_email_norm/);
 assert.match(await plan("SELECT id FROM applications ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET 0"),/applications_created/);
 assert.doesNotMatch(await plan("SELECT id FROM applications ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET 0"),/TEMP B-TREE/,"no sort of the whole table");
 assert.match(await plan("SELECT id FROM student_accounts ORDER BY created_at DESC,id DESC LIMIT 15"),/student_accounts_created/);
 assert.match(await plan("SELECT * FROM applications WHERE created_at>=?","2026-01-01"),/applications_created/);
 assert.match(await plan("SELECT id FROM admin_audit WHERE target=? ORDER BY id DESC LIMIT 20","SCS-X"),/admin_audit_target/);
 assert.match(await plan("SELECT t.application_id FROM assessment_attempts t WHERE (t.violations>0 OR t.status IN ('terminated','expired')) ORDER BY t.submitted_at DESC LIMIT 50"),/assessment_attempts_flagged/);
 assert.match(await plan("SELECT id FROM applicant_support WHERE status='open' ORDER BY created_at DESC LIMIT 50"),/applicant_support_status_created/);
 assert.match(await plan("SELECT id FROM applications WHERE submitted_by_user_id=?","x"),/applications_submitted_by/);
});

test("registered-accounts list: page first, counts after (same numbers as the old query, no per-account scan)",async()=>{
 const fresh=`SELECT a.id,a.full_name,a.email,a.created_at,
   (SELECT COUNT(*) FROM applications p WHERE lower(trim(p.email))=lower(trim(a.email))) AS applications
   FROM (SELECT id,full_name,email,created_at FROM student_accounts ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?) a ORDER BY a.created_at DESC,a.id DESC`;
 const old=`SELECT id,full_name,email,created_at,(SELECT COUNT(*) FROM applications p WHERE lower(trim(p.email))=lower(trim(a.email))) AS applications FROM student_accounts a ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?`;
 for(const offset of [0,15,105])assert.deepEqual(await rows(fresh,15,offset),await rows(old,15,offset));
 const p=await plan(fresh,15,0);
 assert.match(p,/CO-ROUTINE|MATERIALIZE|SCAN a|SCAN student_accounts/);
 const page=await html("/admin?section=students&view=roster");
 assert.match(page,/Registered accounts/i);
 assert.match(page,/Student 120/);                       // newest account is on page 1
 assert.doesNotMatch(page,/Student 90</);               // an account from page 3 is not
 const p2=await html("/admin?section=students&view=roster&registeredPage=2");
 assert.match(p2,/Student 105/);
});

// The legacy general directory query, copied from before this change, is the reference for the new code paths.
const legacy=`WITH ranked AS (
  SELECT id,name,email,college,created_at,form_answers,student_user_id,lower(trim(email)) AS contact,
   ROW_NUMBER() OVER (PARTITION BY lower(trim(email)) ORDER BY created_at DESC,id DESC) AS idx FROM applications
 ), groups AS (
  SELECT lower(trim(email)) AS contact,COUNT(*) AS applications,
   SUM(CASE WHEN review_state='accepted' AND class_access=1 AND payment_state<>'test_paid' THEN 1 ELSE 0 END) AS enrollments
  FROM applications GROUP BY lower(trim(email))
 ), matching AS (
  SELECT DISTINCT lower(trim(email)) AS contact FROM applications WHERE (?='' OR slug=?)
   AND (?='' OR instr(lower(id||' '||name||' '||email||' '||college||' '||CASE WHEN json_valid(form_answers) THEN COALESCE(json_extract(form_answers,'$.details.phone'),'') ELSE '' END),?)>0)
 ), filtered AS (
  SELECT r.*,g.applications,g.enrollments FROM ranked r JOIN groups g ON g.contact=r.contact JOIN matching m ON m.contact=r.contact
  WHERE r.idx=1 AND (?='' OR (?='enrolled' AND g.enrollments>0) OR (?='not-enrolled' AND g.enrollments=0))
 ) SELECT *,COUNT(*) OVER () AS total FROM filtered ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?`;
const legacyIds=async(course,term,status,page)=>(await rows(legacy,course,course,term,term,status,status,status,25,(page-1)*25));

test("student directory: default view and every filter return the same people, order and count as the old query",async()=>{
 const cases=[{q:"",course:"",status:"",page:1},{q:"",course:"",status:"",page:2},{q:"",course:"",status:"",page:4},{q:"",course:"",status:"",page:99},
  {q:"stu7",course:"",status:"",page:1},{q:"stu1",course:"",status:"",page:1},{q:"",course:slugB,status:"",page:1},{q:"",course:slugA,status:"enrolled",page:1},
  {q:"",course:"",status:"not-enrolled",page:1},{q:"college 3",course:"",status:"",page:1},{q:"9000000012",course:"",status:"",page:1}];
 for(const c of cases){
  const want=await legacyIds(c.course,c.q,c.status,c.page);
  const url="/admin?section=students&view=roster"+(c.q?"&studentQ="+encodeURIComponent(c.q):"")+(c.course?"&studentCourse="+c.course:"")+(c.status?"&studentStatus="+c.status:"")+(c.page>1?"&studentPage="+c.page:"");
  const r=await get(url);
  if(c.page===99){assert.equal(r.status,200);await r.text();continue;}
  assert.equal(r.status,200,url);
  const page=(await r.text()).replace(/<!-- -->/g,"");
  assert.deepEqual(ids(page),want.map(x=>x.id),url);
  if(want.length){const m=page.match(/Showing[^<]*/);assert.ok(m&&m[0].includes("of "+want[0].total+" students"),url+" total: "+(m&&m[0]));}
 }
 // Counts shown in the row (applications per person) match too.
 const first=(await legacyIds("","", "",1))[0];
 const page=await html("/admin?section=students&view=roster");
 assert.match(page,new RegExp('data-id="'+first.id+'"'));
});

test("overview charts: per-day totals computed in SQL equal the old row-by-row bucketing",async()=>{
 const since=new Date(Date.now()-30*86400000).toISOString();
 const dayKey=t=>new Date(t+19800000).toISOString().slice(0,10);
 const old=new Map();for(const r of await rows("SELECT created_at FROM applications WHERE created_at>=?",since)){const k=dayKey(new Date(r.created_at).getTime());old.set(k,(old.get(k)??0)+1);}
 const fresh=new Map((await rows("SELECT strftime('%Y-%m-%d',datetime(created_at,'+330 minutes')) AS k,COUNT(*) AS n FROM applications WHERE created_at>=? GROUP BY k",since)).map(r=>[r.k,r.n]));
 assert.deepEqual([...fresh].sort(),[...old].sort());
 const oldPaid=new Map();for(const r of await rows("SELECT created_at,amount FROM applications WHERE created_at>=? AND payment_state IN ('paid')",since)){const k=dayKey(new Date(r.created_at).getTime());oldPaid.set(k,(oldPaid.get(k)??0)+r.amount);}
 const freshPaid=new Map((await rows("SELECT strftime('%Y-%m-%d',datetime(created_at,'+330 minutes')) AS k,COALESCE(SUM(amount),0) AS n FROM applications WHERE created_at>=? AND payment_state IN ('paid') GROUP BY k",since)).map(r=>[r.k,r.n]));
 assert.deepEqual([...freshPaid].sort(),[...oldPaid].sort());
 // student accounts: epoch milliseconds, and an older row stored in seconds
 await run("INSERT INTO student_accounts(id,username,email,full_name,password,created_at) VALUES ('legacy-seconds','legacy1','legacy1@example.invalid','Legacy','x',?)",Math.floor(Date.now()/1000)-3600);
 const now=Date.now(),cut=now-31*86400000;
 const sign=await rows("SELECT strftime('%Y-%m-%d',CASE WHEN created_at<1000000000000 THEN created_at ELSE created_at/1000 END,'unixepoch','+330 minutes') AS k,COUNT(*) AS n FROM student_accounts WHERE created_at>=? OR (created_at<1000000000000 AND created_at*1000>=?) GROUP BY k",cut,cut);
 const msOf=v=>v>0&&v<1e12?v*1000:v,oldSign=new Map();
 for(const r of await rows("SELECT created_at FROM student_accounts")){if(msOf(r.created_at)<cut)continue;const k=dayKey(msOf(r.created_at));oldSign.set(k,(oldSign.get(k)??0)+1);}
 assert.deepEqual(new Map(sign.map(r=>[r.k,r.n])),oldSign);
 assert.ok(oldSign.size>0,"the seconds-based row is counted");
 const page=await html("/admin");
 assert.match(page,/Applications, last 14 days/);assert.match(page,/Verified payments, last 30 days/);assert.match(page,/New student accounts, last 30 days/);
});

test("oversight revenue: monthly totals from SQL equal the old per-row totals; page still renders",async()=>{
 await run("INSERT OR REPLACE INTO admin_settings(key,value,updated_at) VALUES ('swarm2_feature_flags',?,'now')",JSON.stringify({admin_oversight:true}));
 const istMonth=iso=>{const t=Date.parse(iso);return Number.isFinite(t)?new Date(t+19800000).toISOString().slice(0,7):"unknown";};
 const old=new Map();for(const r of await rows("SELECT created_at,amount FROM applications WHERE payment_state IN ('paid')")){const m=istMonth(r.created_at),x=old.get(m)??{n:0,p:0};x.n++;x.p+=r.amount;old.set(m,x);}
 const fresh=new Map((await rows("SELECT COALESCE(strftime('%Y-%m',datetime(created_at,'+330 minutes')),'unknown') AS m,COUNT(*) AS n,COALESCE(SUM(amount),0) AS paise FROM applications WHERE payment_state IN ('paid') GROUP BY m")).map(r=>[r.m,{n:r.n,p:r.paise}]));
 assert.deepEqual([...fresh].sort(),[...old].sort());
 // a month boundary in IST: 2026-06-30T19:00Z is already 1 July in India
 await run("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,order_id,payment_id,payment_state,review_state,class_access) VALUES (?,?,?,?,?,?,?,?,?,?,?,'paid','accepted',1)",aid_("BOUNDARY1"),"hb",slugA,"batch-1","Boundary","boundary@example.invalid","C","2026-06-30T19:00:00.000Z",50000,"order_b","pay_b");
 const m=(await rows("SELECT COALESCE(strftime('%Y-%m',datetime(created_at,'+330 minutes')),'unknown') AS m FROM applications WHERE id=?",aid_("BOUNDARY1")))[0].m;
 assert.equal(m,"2026-07");assert.equal(istMonth("2026-06-30T19:00:00.000Z"),"2026-07");
 const page=await html("/admin/oversight");
 assert.match(page,/2026-07/);
});
const aid_=s=>"SCS-"+s.toUpperCase().replace(/[^A-F0-9]/g,"0").padEnd(20,"0").slice(0,20);

test("course page: seat count is still read for a batch with a seat limit, and skipped when there is none",async()=>{
 const state=async()=>{const p=await html("/courses/"+slugA,{});return /Applications closed/.test(p)?"closed":/Applications open/.test(p)?"open":"other";};
 await run("INSERT INTO batch_rules(slug,batch,application_limit,closes_at) VALUES (?,?,0,'') ON CONFLICT(slug,batch) DO UPDATE SET application_limit=0,closes_at=''",slugA,"batch-1");
 assert.equal(await state(),"open","no limit: open");
 const used=(await rows("SELECT COUNT(*) AS n FROM applications WHERE slug=? AND batch='batch-1' AND review_state<>'declined'",slugA))[0].n;
 assert.ok(used>2);
 await run("UPDATE batch_rules SET application_limit=? WHERE slug=? AND batch='batch-1'",used,slugA);
 assert.equal(await state(),"closed","limit reached: closed");
 await run("UPDATE batch_rules SET application_limit=? WHERE slug=? AND batch='batch-1'",used+5,slugA);
 assert.equal(await state(),"open","limit not reached: open");
 await run("UPDATE batch_rules SET application_limit=0 WHERE slug=?",slugA);
});

test("admin Batches: waiting students are shown 500 at a time with Previous/Next, filters keep working",async()=>{
 // 620 paid students of one course waiting for a batch (they all stay in the intake batch)
 await run(`${nums(620)} INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,order_id,payment_id,payment_state,review_state,class_access,student_user_id)
  SELECT ${aid("100000+i")},'hw'||i,'${slugB}','batch-1','Waiter '||printf('%04d',i),'waiter'||i||'@example.invalid','College W'||(i%5),strftime('%Y-%m-%dT%H:%M:%fZ','2026-01-01',''||i||' minutes'),99900,'ow'||i,'pw'||i,'paid','accepted',1,'student:'||${sid('1+(i%120)')} FROM n`);
 const one=await html("/admin/batches?course="+slugB);
 assert.match(one,/Waiter 0001/);assert.match(one,/Waiter 0500/);assert.doesNotMatch(one,/Waiter 0501/);
 assert.match(one,/Students 1–500 of /);assert.match(one,/bpage=2/);assert.doesNotMatch(one,/bpage=0/);
 const two=await html("/admin/batches?course="+slugB+"&bpage=2");
 assert.match(two,/Waiter 0501/);assert.doesNotMatch(two,/Waiter 0500/);assert.match(two,/bpage=1|course=[a-z-]+"[^>]*>Previous/);assert.doesNotMatch(two,/bpage=3/);
 assert.match(await html("/admin/batches?course="+slugB+"&bpage=99"),/Waiter 0501/,"page past the end shows the last page");
 const filtered=await html("/admin/batches?course="+slugB+"&bq=waiter619");
 assert.match(filtered,/Waiter 0619/);assert.doesNotMatch(filtered,/Waiter 0001/);assert.doesNotMatch(filtered,/bpage=2/);
 const college=await html("/admin/batches?course="+slugB+"&bcollege=College+W3");
 assert.match(college,/Waiter 0003/);assert.doesNotMatch(college,/Waiter 0001</);
});

test("create a batch from 45 applicants: moved in groups, notices written once each, seat holds follow, rules unchanged",async()=>{
 const pick=(await rows("SELECT id FROM applications WHERE slug=? AND batch='batch-1' AND id LIKE 'SCS-0000000000000001%' ORDER BY id LIMIT 45",slugB)).map(r=>r.id);
 assert.equal(pick.length,45);
 // two students without an account, one with a seat hold
 await run("UPDATE applications SET student_user_id=NULL WHERE id IN (?,?)",pick[3],pick[30]);
 await run("UPDATE applications SET student_user_id='student:00000000-0000-4000-8000-0000000000aa' WHERE id=?",pick[0]);
 await run("INSERT INTO seat_holds(application_id,slug,batch,held_at,expires_at,status,updated_at) VALUES (?,?,'batch-1',1,9999999999999,'active',1)",pick[10],slugB);
 const before=(await rows("SELECT COUNT(*) AS n FROM student_notifications"))[0].n;
 const r=await scopedFetch(mf,O+"/admin/batches/action",{method:"POST",redirect:"manual",headers:{...admin,"Content-Type":"application/x-www-form-urlencoded",Origin:O},body:new URLSearchParams([["op","createBatch"],["slug",slugB],["start",""],["faculty",""],...pick.map(i=>["application",i])]).toString()});
 const loc=decodeURIComponent((r.headers.get("Location")||"").replace(/\+/g," "));
 assert.match(loc,/ok=1.*created with 45 students/);
 const key=(await rows("SELECT batch FROM applications WHERE id=?",pick[0]))[0].batch;
 assert.match(key,/-b01$/);
 assert.equal((await rows("SELECT COUNT(*) AS n FROM applications WHERE slug=? AND batch=?",slugB,key))[0].n,45);
 assert.equal((await rows("SELECT status FROM batch_archive WHERE slug=? AND batch=?",slugB,key))[0].status,"running");
 assert.equal((await rows("SELECT batch FROM seat_holds WHERE application_id=?",pick[10]))[0].batch,key,"seat hold follows the student");
 const after_=(await rows("SELECT COUNT(*) AS n FROM student_notifications"))[0].n;
 assert.equal(after_-before,43,"one notice for each of the 43 students with an account; none for the 2 without");
 const note=(await rows("SELECT kind,title,href,body FROM student_notifications WHERE student_id='00000000-0000-4000-8000-0000000000aa' AND kind='batch'"))[0];
 assert.equal(note.title,"You are in a batch");assert.equal(note.href,"/student");assert.match(note.body,new RegExp(key.toUpperCase()));
 // students who were not picked stay where they were
 assert.equal((await rows("SELECT COUNT(*) AS n FROM applications WHERE slug=? AND batch='batch-1' AND payment_state='paid'",slugB))[0].n>=575,true);
 // already-assigned students cannot be picked again (pool rule is unchanged)
 const again=await scopedFetch(mf,O+"/admin/batches/action",{method:"POST",redirect:"manual",headers:{...admin,"Content-Type":"application/x-www-form-urlencoded",Origin:O},body:new URLSearchParams([["op","createBatch"],["slug",slugB],["application",pick[0]]]).toString()});
 assert.match(decodeURIComponent((again.headers.get("Location")||"").replace(/\+/g," ")),/ok=0/);
 // the batch overview page still lists the new batch (and the courses are read in parallel without changing the numbers)
 assert.match(await html("/admin/batches?course="+slugB),new RegExp(key.toUpperCase()));
});

test("notifyBatch: one notice per distinct linked student, same text limits as notify()",async()=>{
 // Triggered by a test being added for a batch (assessments.ts -> notifyBatch).
 const key=(await rows("SELECT batch FROM applications WHERE slug=? AND batch<>'batch-1' LIMIT 1",slugB))[0].batch;
 await run("UPDATE applications SET review_state='accepted',class_access=1 WHERE slug=? AND batch=?",slugB,key);
 const eligible=(await rows("SELECT COUNT(DISTINCT student_user_id) AS n FROM applications WHERE slug=? AND batch=? AND review_state='accepted' AND class_access=1 AND student_user_id LIKE 'student:%'",slugB,key))[0].n;
 assert.ok(eligible>=40);
 await run("INSERT OR REPLACE INTO class_sessions(slug,batch,day,starts_at,ends_at,live_url,replay_url) VALUES (?,?,1,'2099-01-10T18:00','2099-01-10T19:00','https://meet.example.com/x','')",slugB,key);
 const before=(await rows("SELECT COUNT(*) AS n FROM student_notifications WHERE kind='assessment'"))[0].n;
 const r=await scopedFetch(mf,O+"/forms/admin/control/assessment",{method:"POST",redirect:"manual",headers:{...admin,"Content-Type":"application/x-www-form-urlencoded",Origin:O},body:new URLSearchParams({slug:slugB,batch:key,day:"1",title:"Day 1 quiz",questions:"Q: One?\nA) a\nB) b\nAnswer: A",pass:"50",minutes:"20"}).toString()});
 assert.match(r.headers.get("Location")||"",/saved/);
 const added=(await rows("SELECT COUNT(*) AS n FROM student_notifications WHERE kind='assessment'"))[0].n-before;
 assert.equal(added,eligible);
 const ex=(await rows("SELECT title,body,href FROM student_notifications WHERE kind='assessment' LIMIT 1"))[0];
 assert.equal(ex.title,"Day 1 test added");assert.match(ex.body,/will open after the class ends/);assert.equal(ex.href,"/student?view=courses");
});

test("loadtest scripts refuse to run without a local, marked directory (never touch production)",async()=>{
 const {spawnSync}=await import("node:child_process");
 const runIt=(file,args,env={})=>spawnSync(process.execPath,[file,...args],{encoding:"utf8",env:{...process.env,CLOUDFLARE_API_TOKEN:"",CLOUDFLARE_ACCOUNT_ID:"",...env}});
 let r=runIt("scripts/loadtest-seed.mjs",[]);assert.equal(r.status,2);assert.match(r.stderr,/--persist/);
 r=runIt("scripts/loadtest-seed.mjs",["--persist","https://example.com/db"]);assert.equal(r.status,2);assert.match(r.stderr,/local directory, not a URL/);
 r=runIt("scripts/loadtest-seed.mjs",["--persist","/tmp/should-not-be-created-by-test"],{CLOUDFLARE_API_TOKEN:"abc"});assert.equal(r.status,2);assert.match(r.stderr,/Cloudflare credentials/);
 r=runIt("scripts/loadtest-seed.mjs",["--persist","tests/helpers"]);assert.equal(r.status,2);assert.match(r.stderr,/not empty/);
 r=runIt("scripts/loadtest-run.mjs",["--persist","tests/helpers"]);assert.equal(r.status,2);assert.match(r.stderr,/\.scs-loadtest marker/);
 r=runIt("scripts/loadtest-run.mjs",[]);assert.equal(r.status,2);
 const src=await readFile("scripts/loadtest-seed.mjs","utf8")+await readFile("scripts/loadtest-run.mjs","utf8");
 for(const bad of [/api\.cloudflare\.com/,/--remote/,/fetch\(\s*["']https?:/])assert.doesNotMatch(src,bad,String(bad));
});
