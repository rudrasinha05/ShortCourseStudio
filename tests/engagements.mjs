// Area D: course engagements, expert earnings and payouts, minimum enrollment, batch rescheduling.
// Part 1 is pure (no database). Part 2 runs the built site in Miniflare and drives the real routes.
import test from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {adjustmentTotal,calcEarnings,statement,termsError} from "../lib/engagement-calc.ts";
import {parseBps,parseRupees} from "../lib/engagement-input.ts";
import {readinessText} from "../lib/batch-readiness-text.ts";
import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";

test("example: fee 2000, expert share 800 fixed, 500 paid => gross 1000000, expert 400000 (rupees)",()=>{
 const fee=200000,share=80000,paid=500; // paise
 const gross=fee*paid;
 assert.equal(gross,100000000); // Rs 10,00,000
 assert.equal(calcEarnings({method:"fixed_per_student",amount:share},{eligiblePaid:paid,grossPaise:gross}),40000000); // Rs 4,00,000
});
test("percent terms are basis points with one half-up rounding",()=>{
 assert.equal(calcEarnings({method:"percent_per_student",amount:4000},{eligiblePaid:500,grossPaise:100000000}),40000000);
 assert.equal(calcEarnings({method:"percent_per_student",amount:3333},{eligiblePaid:1,grossPaise:100}),33);
 assert.equal(calcEarnings({method:"percent_per_student",amount:5000},{eligiblePaid:1,grossPaise:101}),51); // 50.5 rounds half up
 assert.equal(calcEarnings({method:"fixed_per_student",amount:80000},{eligiblePaid:0,grossPaise:0}),0);
 assert.equal(calcEarnings({method:"percent_per_student",amount:10000},{eligiblePaid:1,grossPaise:9_000_000_000_000}),9_000_000_000_000,"big numbers stay exact");
});
test("terms validation: whole amounts, percent capped, refund text required and never invented",()=>{
 const ok={method:"fixed_per_student",amount:80000,refundTreatment:"Decided by admin",payoutTerms:"",validFrom:""};
 assert.equal(termsError(ok),null);
 assert.ok(termsError({...ok,method:"profit_share"}));
 assert.ok(termsError({...ok,amount:0}));assert.ok(termsError({...ok,amount:1.5}));
 assert.ok(termsError({...ok,method:"percent_per_student",amount:10001}));
 assert.ok(termsError({...ok,refundTreatment:"  "}),"admin must write the refund treatment");
 assert.ok(termsError({...ok,validFrom:"2027-02-30"}));
 assert.equal(parseRupees("800"),80000);assert.equal(parseRupees("800.5"),80050);assert.equal(parseRupees("-1"),null);assert.equal(parseRupees("1e3"),null);
 assert.equal(parseBps("40"),4000);assert.equal(parseBps("12.5"),1250);assert.equal(parseBps("101"),null);
});
test("statement: only approved adjustments count, payable never negative, outstanding = payable - paid",()=>{
 const t={method:"fixed_per_student",amount:1000};
 const s=statement(t,{eligiblePaid:10,grossPaise:50000},[{kind:"bonus",amount:500},{kind:"deduction",amount:200}],[{status:"paid",amount:4000},{status:"pending",amount:1000},{status:"rejected",amount:9999}]);
 assert.deepEqual([s.earningsPaise,s.adjustmentsPaise,s.payablePaise,s.paidPaise,s.committedPaise,s.outstandingPaise],[10000,300,10300,4000,5000,6300]);
 assert.equal(statement(t,{eligiblePaid:0,grossPaise:0},[{kind:"deduction",amount:900}],[]).payablePaise,0);
 assert.equal(statement(null,{eligiblePaid:9,grossPaise:9},[{kind:"bonus",amount:5}],[]).payablePaise,0,"no approved terms means nothing payable");
 assert.equal(adjustmentTotal([{kind:"recovery",amount:100},{kind:"reimbursement",amount:30}]),-70);
});
test("readiness text is plain and never invents a refund policy",()=>{
 const t=readinessText({eligiblePaid:12,minPaid:500,maxCapacity:600,meetsMinimum:false});
 assert.match(t,/Below minimum: 12 of 500/);assert.match(t,/Capacity: 12 of 600/);assert.match(t,/will not start or be cancelled automatically/);
 assert.doesNotMatch(t,/refund/i);
 assert.match(readinessText({eligiblePaid:500,minPaid:500,maxCapacity:0,meetsMinimum:true}),/Minimum met/);
});

// ---------- Part 2: the real routes ----------
const root="dist/server";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid"}});
const owner={"oai-authenticated-user-id":"admin","oai-authenticated-user-email":"admin@example.invalid"};
const finance={"oai-authenticated-user-id":"finance-staff","oai-authenticated-user-email":"fin.eng@example.invalid"};
const other={"oai-authenticated-user-id":"admissions","oai-authenticated-user-email":"adm.eng@example.invalid"};
const post=(data,headers=owner)=>scopedFetch(mf,"https://site.test"+(headers===finance||headers===other?"/staff":"/admin")+"/engagements/action",{method:"POST",headers:{...headers,"Content-Type":"application/x-www-form-urlencoded",Origin:"https://site.test"},body:new URLSearchParams(data).toString(),redirect:"manual"});
const get=(path,headers=owner)=>scopedFetch(mf,"https://site.test"+path,{headers,redirect:"manual"});
const msg=r=>{const l=r.headers.get("Location")??"";return {ok:/[?&]ok=1/.test(l),text:decodeURIComponent(l.replace(/\+/g," "))};};
const IND="python-for-data-analytics",STEP="coa",IND2="dbms";
const FAC="11111111-1111-4111-8111-111111111111",FAC2="22222222-2222-4222-8222-222222222222";
let n=0;
const app=(db,slug,batch,{state="paid",review="accepted",amount=200000,student=null,access=0}={})=>{n++;return db.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,payment_state,class_access,student_user_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)").bind("SCS-T"+n,"h"+n,slug,batch,"Student "+n,"s"+n+"@example.com","College",new Date().toISOString(),amount,review,state,access,student);};
const lastTerms=(db,id)=>db.prepare("SELECT * FROM engagement_terms WHERE engagement_id=? ORDER BY version DESC").bind(id).all().then(r=>r.results);

test("engagements, earnings, payouts, minimum enrollment and rescheduling",async()=>{
 try{
  const db=await mf.getD1Database("DB");
  for(const file of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
  await seedFixtureCourses(db);
  const now=new Date().toISOString();
  for(const c of [IND,IND2,STEP])await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,?,'open','','online') ON CONFLICT(slug) DO UPDATE SET batch=excluded.batch,status='open'").bind(c,"batch-1").run();
  await db.prepare("INSERT INTO course_programs(slug,program) VALUES (?,'scs-independent'),(?,'scs-independent')").bind(IND,IND2).run();
  await db.prepare("INSERT INTO admin_staff(email,role,active,updated_at) VALUES (?,?,1,?),(?,?,1,?)").bind("fin.eng@example.invalid","finance",now,"adm.eng@example.invalid","admissions",now).run();
  for(const [id,email,name] of [[FAC,"expert1@example.com","Expert One"],[FAC2,"expert2@example.com","Expert Two"]])await db.prepare("INSERT INTO faculty_profiles(id,email,name,department,designation,active,created_at) VALUES (?,?,?,?,?,1,?)").bind(id,email,name,"Industry","Expert",now).run();

  // ---- eligibility: only verified, paid, not refunded or cancelled, not declined ----
  const seeds=[];
  for(let i=0;i<5;i++)seeds.push(app(db,IND,"batch-1"));                 // 5 eligible
  seeds.push(app(db,IND,"batch-1",{state:"unpaid"}));                    // not paid
  seeds.push(app(db,IND,"batch-1",{state:"refunded"}));                  // refunded
  seeds.push(app(db,IND,"batch-1",{review:"declined"}));                 // declined
  seeds.push(app(db,IND,"batch-1",{state:"waived",amount:0}));           // waived: no collection
  seeds.push(app(db,IND,"batch-1",{student:"student:pay1",access:1}));   // eligible (linked student for notices)
  seeds.push(app(db,IND,"batch-1"));                                     // paid but fully refund-requested
  seeds.push(app(db,IND,"batch-1"));                                     // paid with a partial refund
  await db.batch(seeds);
  const rows=(await db.prepare("SELECT id FROM applications WHERE slug=? ORDER BY created_at,id").bind(IND).all()).results.map(r=>r.id);
  const full=rows.at(-2),partial=rows.at(-1);
  await db.prepare("INSERT INTO payment_refunds(id,application_id,payment_id,amount,kind,status,reason,requested_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?),(?,?,?,?,?,?,?,?,?,?)")
   .bind("rf1",full,"pay_x1",200000,"standard","requested","t","admin",now,now,"rf2",partial,"pay_x2",50000,"partial","processed","t","admin",now,now).run();

  // ---- create engagement: owner and rules ----
  assert.equal((await post({op:"create",programme:"scs-independent",slug:IND,faculty:FAC},{})).status,403,"anonymous is refused");
  assert.equal((await post({op:"create",programme:"scs-independent",slug:IND,faculty:FAC},other)).status,403,"admissions staff is refused");
  assert.equal(msg(await post({op:"create",programme:"step",slug:STEP,faculty:FAC})).ok,false,"STEP has no engagements");
  assert.equal(msg(await post({op:"create",programme:"scs-independent",slug:STEP,faculty:FAC})).ok,false,"a STEP course cannot be engaged under an independent programme");
  assert.equal(msg(await post({op:"create",programme:"scs-independent",slug:IND,faculty:"nobody"})).ok,false);
  assert.equal(msg(await post({op:"create",programme:"scs-independent",slug:IND,batch:"batch-9",faculty:FAC})).ok,false,"unknown batch");
  assert.equal(msg(await post({op:"create",programme:"scs-independent",slug:IND,batch:"batch-1",faculty:FAC})).ok,true);
  assert.equal(msg(await post({op:"create",programme:"scs-independent",slug:IND,batch:"batch-1",faculty:FAC})).ok,false,"duplicate engagement refused");
  assert.equal(msg(await post({op:"create",programme:"scs-independent",slug:IND,batch:"batch-1",faculty:FAC2})).ok,true,"one course can have several experts");
  assert.equal(msg(await post({op:"create",programme:"scs-independent",slug:IND2,faculty:FAC})).ok,true,"an expert can have many engagements");
  const eng=(await db.prepare("SELECT * FROM course_engagements WHERE slug=? AND faculty_id=?").bind(IND,FAC).first()).id;
  const eng2=(await db.prepare("SELECT * FROM course_engagements WHERE slug=? AND faculty_id=?").bind(IND,FAC2).first()).id;
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM course_engagements WHERE faculty_id=?").bind(FAC).first()).n,2);

  // ---- terms: versioned, owner approves, approved terms are immutable ----
  const terms={op:"terms",engagement:eng,method:"fixed_per_student",amount:"800",refundTreatment:"Admin decides per case",payoutTerms:"After the batch ends",validFrom:""};
  assert.equal(msg(await post({...terms,refundTreatment:""})).ok,false,"refund treatment must be written by the admin");
  assert.equal(msg(await post({...terms,amount:"abc"})).ok,false);
  assert.equal(msg(await post(terms)).ok,true);
  let t=await lastTerms(db,eng);assert.equal(t.length,1);assert.deepEqual([t[0].version,t[0].method,t[0].amount,t[0].approval,t[0].basis],[1,"fixed_per_student",80000,"draft","eligible_paid"]);
  assert.equal((await post({op:"status",engagement:eng,status:"active"})).status,303);
  assert.equal((await db.prepare("SELECT status FROM course_engagements WHERE id=?").bind(eng).first()).status,"proposed","cannot become active without approved terms");
  assert.equal((await post({op:"approveTerms",engagement:eng,version:"1"},finance)).status,403,"finance cannot approve terms");
  assert.equal((await post({op:"approveTerms",engagement:eng,version:"1"},other)).status,403);
  assert.equal((await post({op:"approveTerms",engagement:eng,version:"1"},{})).status,403);
  assert.equal((await lastTerms(db,eng))[0].approval,"draft");
  assert.equal(msg(await post({op:"approveTerms",engagement:eng,version:"1"})).ok,true);
  t=await lastTerms(db,eng);assert.equal(t[0].approval,"approved");assert.ok(t[0].approved_by);assert.ok(t[0].valid_from);
  await assert.rejects(db.prepare("UPDATE engagement_terms SET amount=1 WHERE id=?").bind(t[0].id).run(),/immutable/,"approved terms cannot be edited in place");
  await assert.rejects(db.prepare("DELETE FROM engagement_terms WHERE id=?").bind(t[0].id).run(),/immutable/);
  assert.equal(msg(await post({op:"approveTerms",engagement:eng,version:"1"})).ok,false,"already approved");
  assert.equal(msg(await post({...terms,amount:"900"})).ok,false,"a changed version needs a reason");
  assert.equal(msg(await post({...terms,amount:"900",reason:"Higher share agreed in writing"})).ok,true);
  t=await lastTerms(db,eng);assert.equal(t.length,2);assert.equal(t[1].amount,80000,"version 1 is untouched");assert.equal(t[0].version,2);assert.equal(t[0].approval,"draft");
  assert.equal((await db.prepare("SELECT reason FROM engagement_terms_notes WHERE engagement_id=? AND version=2").bind(eng).first()).reason,"Higher share agreed in writing");
  assert.ok((await db.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE action IN ('propose engagement terms','approve engagement terms') AND target=?").bind("engagement:"+eng).first()).n>=3,"audited");
  // draft v2 is not effective yet: earnings still use v1 (800 x eligible)
  let page=await (await get("/admin/engagements")).text();
  // 5 + 1 + 1 partial = 7 eligible; gross = 6*200000 + 150000 = 1,350,000 paise
  assert.match(page,/Eligible paid students<\/dt><dd>7</);
  assert.match(page,/13,500/,"gross is Rs 13,500");
  assert.match(page,/Calculated earnings<\/dt><dd>₹5,600</,"7 x Rs 800");
  assert.equal(msg(await post({op:"rejectTerms",engagement:eng,version:"2"})).ok,true);
  assert.equal((await lastTerms(db,eng))[0].approval,"rejected");

  // ---- percent engagement on the other expert ----
  assert.equal(msg(await post({op:"terms",engagement:eng2,method:"percent_per_student",amount:"40",refundTreatment:"As agreed",payoutTerms:"",validFrom:""})).ok,true);
  assert.equal(msg(await post({op:"approveTerms",engagement:eng2,version:"1"})).ok,true);
  assert.equal((await lastTerms(db,eng2))[0].amount,4000,"40 % is stored as 4000 basis points");
  page=await (await get("/admin/engagements")).text();
  assert.match(page,/5,400/,"40 % of Rs 13,500 = Rs 5,400");

  // ---- the headline example with 500 paid students ----
  const big=[];for(let i=0;i<500;i++)big.push(app(db,IND2,"batch-1"));
  for(let i=0;i<big.length;i+=50)await db.batch(big.slice(i,i+50));
  const eng3=(await db.prepare("SELECT id FROM course_engagements WHERE slug=?").bind(IND2).first()).id;
  assert.equal(msg(await post({op:"terms",engagement:eng3,method:"fixed_per_student",amount:"800",refundTreatment:"As agreed",payoutTerms:"",validFrom:""})).ok,true);
  assert.equal(msg(await post({op:"approveTerms",engagement:eng3,version:"1"})).ok,true);
  page=await (await get("/admin/engagements")).text();
  assert.match(page,/Eligible paid students<\/dt><dd>500</);assert.match(page,/10,00,000/,"gross Rs 10,00,000");assert.match(page,/4,00,000/,"expert Rs 4,00,000");

  // ---- adjustments and payouts: records only, never above payable ----
  assert.equal(msg(await post({op:"status",engagement:eng,status:"active"})).ok,true);
  assert.equal(msg(await post({op:"payoutRequest",engagement:eng,amount:"5601"},finance)).ok,false,"more than payable is refused");
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM engagement_payouts").first()).n,0);
  assert.equal((await post({op:"payoutRequest",engagement:eng,amount:"10"},other)).status,403);
  {const r=await post({op:"adjust",engagement:eng,kind:"bonus",amount:"100",note:"Extra live session"},finance);assert.equal(msg(r).ok,true,r.headers.get("Location")+r.status);}
  assert.equal(msg(await post({op:"payoutRequest",engagement:eng,amount:"5700"},finance)).ok,false,"an adjustment counts only after approval");
  const adj=(await db.prepare("SELECT id FROM engagement_adjustments WHERE engagement_id=?").bind(eng).first()).id;
  await assert.rejects(db.prepare("UPDATE engagement_adjustments SET amount=1 WHERE id=?").bind(adj).run(),/append-only/);
  assert.equal(msg(await post({op:"adjustDecide",adjustment:String(adj),decision:"approved"},finance)).ok,true);
  assert.equal(msg(await post({op:"adjustDecide",adjustment:String(adj),decision:"rejected"},finance)).ok,false,"decided once");
  assert.equal(msg(await post({op:"payoutRequest",engagement:eng,amount:"5700.01"},finance)).ok,false);
  assert.equal(msg(await post({op:"payoutRequest",engagement:eng,amount:"3000",note:"first part"},finance)).ok,true);
  assert.equal(msg(await post({op:"payoutRequest",engagement:eng,amount:"2700.01"},finance)).ok,false,"pending payouts count against payable");
  const pid=(await db.prepare("SELECT id FROM engagement_payouts").first()).id;
  assert.equal(msg(await post({op:"payoutPaid",payout:pid,reference:"UTR12345"},finance)).ok,false,"must be approved first");
  assert.equal((await post({op:"payoutDecide",payout:pid,decision:"approved"},other)).status,403);
  assert.equal(msg(await post({op:"payoutDecide",payout:pid,decision:"approved"},finance)).ok,true);
  assert.equal(msg(await post({op:"payoutPaid",payout:pid,reference:""},finance)).ok,false);
  assert.equal(msg(await post({op:"payoutPaid",payout:pid,reference:"UTR12345"},finance)).ok,true);
  assert.deepEqual(await db.prepare("SELECT status,reference,amount FROM engagement_payouts WHERE id=?").bind(pid).first(),{status:"paid",reference:"UTR12345",amount:300000});
  assert.equal(msg(await post({op:"payoutRequest",engagement:eng,amount:"2700"},finance)).ok,true,"the exact remainder is allowed");
  assert.equal(msg(await post({op:"payoutRequest",engagement:eng,amount:"0.01"},finance)).ok,false);
  page=await (await get("/admin/engagements")).text();
  assert.match(page,/UTR12345/);assert.match(page,/Payout records/);
  assert.ok((await db.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE action LIKE '%engagement payout%'").first()).n>=3,"payout steps are audited");

  // ---- refunds after earnings lower what is payable (a new refund request on an eligible student) ----
  await db.prepare("INSERT INTO payment_refunds(id,application_id,payment_id,amount,kind,status,reason,requested_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)").bind("rf3",rows[0],"pay_x3",200000,"standard","processed","t","admin",now,now).run();
  page=await (await get("/admin/engagements")).text();
  assert.match(page,/Eligible paid students<\/dt><dd>6</,"a refunded student stops counting");

  // ---- minimum enrollment: independent batches never auto-start or auto-cancel below the threshold; STEP is unaffected ----
  const x=JSON.stringify({autoClose:true});
  for(const c of [IND2,STEP]){
   await db.prepare("UPDATE course_settings SET status='open',schedule='Starts 1 January 2026 at 10:00 AM IST' WHERE slug=?").bind(c).run();
   await db.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind("batch-plus:"+c+":batch-1",x,now).run();
  }
  await db.prepare("DELETE FROM applications WHERE slug=? AND batch='batch-1' AND id NOT IN (SELECT id FROM applications WHERE slug=? ORDER BY id LIMIT 3)").bind(IND2,IND2).run();
  await db.prepare("DELETE FROM applications WHERE slug=?").bind(STEP).run();
  await app(db,STEP,"batch-1").run();
  await get("/admin/batches"); // the page forces a batch tick
  assert.equal((await db.prepare("SELECT status FROM course_settings WHERE slug=?").bind(IND2).first()).status,"open","independent batch below the minimum (3 of 500) stays open");
  assert.equal((await db.prepare("SELECT status FROM course_settings WHERE slug=?").bind(STEP).first()).status,"closed","STEP batch still closes at its start time");
  assert.equal(JSON.parse((await db.prepare("SELECT value FROM admin_settings WHERE key=?").bind("batch-plus:"+IND2+":batch-1").first()).value).cancelledAt,undefined,"never auto-cancelled");
  const room=await (await get("/admin/batches/room?course="+IND+"&batch=batch-1")).text();
  assert.match(room,/Below minimum: \d+ of 500 eligible paid students/,"readiness text is shown in the batch room");
  await db.prepare("UPDATE programme_policies SET json=json_set(json,'$.minPaid',2) WHERE slug='scs-independent'").run();
  await get("/admin/batches");
  assert.equal((await db.prepare("SELECT status FROM course_settings WHERE slug=?").bind(IND2).first()).status,"closed","once the minimum is met the normal automatic close applies");

  // ---- rescheduling keeps every record, stores history, notifies ----
  await db.prepare("INSERT INTO class_sessions(slug,batch,day,starts_at,ends_at,live_url,replay_url) VALUES (?,?,1,'2027-03-01T10:00','2027-03-01T11:00','https://meet.example.com/a','https://example.com/r')").bind(IND,"batch-1").run();
  await db.prepare("UPDATE course_settings SET status='open',schedule='Starts 1 March 2027 at 10:00 AM IST' WHERE slug=?").bind(IND).run();
  await db.prepare("INSERT INTO faculty_assignments(slug,batch,faculty_id,earned,paid) VALUES (?,?,?,0,0)").bind(IND,"batch-1",FAC).run();
  const before={apps:(await db.prepare("SELECT COUNT(*) AS n,SUM(amount) AS s FROM applications WHERE slug=?").bind(IND).first()),notes:(await db.prepare("SELECT COUNT(*) AS n FROM student_notifications").first()).n};
  const rs={op:"reschedule",slug:IND,batch:"batch-1",start:"2027-04-05T18:00",reason:"Expert availability changed",start1:"2027-04-05T18:00",end1:"2027-04-05T19:00"};
  assert.equal((await post(rs,finance)).status,403,"only the administrator reschedules");
  assert.equal(msg(await post({...rs,reason:""})).ok,false);
  assert.equal(msg(await post({...rs,end1:"2027-04-05T17:00"})).ok,false,"end must be after start");
  assert.equal(msg(await post({...rs,slug:"nope-course"})).ok,false);
  assert.equal(msg(await post(rs)).ok,true);
  assert.match((await db.prepare("SELECT schedule FROM course_settings WHERE slug=?").bind(IND).first()).schedule,/5 April 2027 at 6:00 PM IST/);
  const s1=await db.prepare("SELECT * FROM class_sessions WHERE slug=? AND batch='batch-1' AND day=1").bind(IND).first();
  assert.deepEqual([s1.starts_at,s1.ends_at,s1.live_url,s1.replay_url],["2027-04-05T18:00","2027-04-05T19:00","https://meet.example.com/a","https://example.com/r"],"links and recordings are kept");
  const h=await db.prepare("SELECT * FROM batch_reschedule_history WHERE slug=?").bind(IND).all();
  assert.equal(h.results.length,1);
  assert.match(h.results[0].old_schedule,/1 March 2027/);assert.match(h.results[0].new_schedule,/5 April 2027/);assert.equal(h.results[0].reason,"Expert availability changed");assert.equal(h.results[0].actor,"admin@example.invalid");
  const after=await db.prepare("SELECT COUNT(*) AS n,SUM(amount) AS s FROM applications WHERE slug=?").bind(IND).first();
  assert.deepEqual(after,before.apps,"no application or payment record is removed or changed");
  assert.ok((await db.prepare("SELECT COUNT(*) AS n FROM student_notifications WHERE student_id='pay1' AND title='Batch schedule changed'").first()).n===1,"enrolled student with an account is told");
  assert.equal(msg(await post(rs)).ok,false,"the same change twice is refused");
  assert.equal(msg(await post({op:"reschedule",slug:IND,batch:"batch-1",start:"2027-05-01T09:00",reason:"Exam clash"})).ok,true);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM batch_reschedule_history WHERE slug=?").bind(IND).first()).n,2,"history keeps every change");
  const room2=await (await get("/admin/batches/room?course="+IND+"&batch=batch-1")).text();
  assert.match(room2,/Reschedule history/);assert.match(room2,/Exam clash/);assert.match(room2,/Expert availability changed/);
  // a completed batch is not rescheduled
  await db.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind("batch-plus:"+IND+":batch-1",JSON.stringify({completedAt:now}),now).run();
  assert.equal(msg(await post({op:"reschedule",slug:IND,batch:"batch-1",start:"2027-06-01T09:00",reason:"Late"})).ok,false);

  // ---- STEP unaffected: no engagement tables touched by a STEP course; STEP course pages unchanged ----
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM course_engagements WHERE slug=?").bind(STEP).first()).n,0);
  assert.equal((await get("/staff/engagements",other)).status,307,"non-finance staff are sent away");
  console.log("PASS: engagements");
 }finally{await mf.dispose();}
});
