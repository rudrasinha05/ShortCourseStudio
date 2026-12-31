// Batch operations that sit on top of the existing rules: settings, completion, late admission,
// transfer, waitlist offers, clone and the admin overview. No new tables: extra settings live in admin_settings.
import {audit,getBatchRules,priceText,switchBatch} from "./admin-controls";
import {canOpenApplications,recordAnnouncementFee} from "./course-approval";
import {batchPhase,admissionState,minStudentsAlert,windowError,WAITLIST_OFFER_HOURS,type BatchExtras} from "./batch-phase";
import {checkLatePass,consumeLatePass,createLatePass,getExtras,saveExtras} from "./batch-extras";
import {readBatchStart,readDeliveryMode,validBatchStart} from "./batch-schedule";
import {applicationCountSql,db,enrolledSql,lookup,paidStatesSql,getCourses} from "./enrollment";
import {flagEnabled} from "./feature-flags";
import {courseIdFor,nextBatchKey} from "./ids";
import {assignFacultyToBatch} from "./portals";
import {sendTransactional} from "./transactional-email";

export type Result={ok:true;message:string;data?:string}|{ok:false;error:string};
const bad=(error:string):Result=>({ok:false,error});
const okay=(message:string,data?:string):Result=>({ok:true,message,data});
const dateTime=/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const istToIso=(v:string)=>{if(!dateTime.test(v))return null;const t=new Date(v+"+05:30");return Number.isFinite(t.valueOf())&&new Date(v+"Z").toISOString().slice(0,16)===v?t.toISOString():null;};
const startOf=(schedule:string)=>{const s=readBatchStart(schedule);return s?Date.parse(s+"+05:30"):undefined;};
const batchKey=/^[A-Za-z0-9_-]{1,30}$/;
const note=(studentUserId:string|null|undefined,title:string,body:string,href:string)=>studentUserId?.startsWith("student:")
 ?db().prepare("INSERT INTO student_notifications(id,student_id,kind,title,body,href,created_at) VALUES(?,?,?,?,?,?,?)").bind(crypto.randomUUID(),studentUserId.slice(8),"batch",title,body.slice(0,400),href,new Date().toISOString()):null;

async function current(slug:string,batch:string){
 const c=await lookup(slug);
 return c&&c.batch===batch?c:null;
}

// ---- settings -------------------------------------------------------------
export async function saveBatchSettings(actor:string,slug:string,batch:string,input:{opensAt:string;minStudents:string;attendanceMin:string;autoClose?:string;autoComplete?:string}):Promise<Result>{
 const c=await current(slug,batch);
 if(!c)return bad("That is not the current batch of this course.");
 const x=await getExtras(slug,batch);
 if(x.completedAt)return bad("This batch is completed and locked. Reopen it first.");
 const next:BatchExtras={...x};
 if(input.opensAt.trim()){const t=istToIso(input.opensAt.trim());if(!t)return bad("Enter a valid opening date and time.");next.opensAt=t;}else delete next.opensAt;
 const min=input.minStudents.trim();
 if(min){if(!/^\d{1,5}$/.test(min)||Number(min)<1)return bad("Minimum students must be a whole number of 1 or more.");next.minStudents=Number(min);}else delete next.minStudents;
 const att=input.attendanceMin.trim();
 if(att){if(!/^\d{1,3}$/.test(att)||Number(att)<1||Number(att)>100)return bad("Attendance rule must be between 1 and 100 percent.");next.attendanceMin=Number(att);}else delete next.attendanceMin;
 if(input.autoClose!==undefined){if(input.autoClose==="1")next.autoClose=true;else delete next.autoClose;}
 if(input.autoComplete!==undefined){if(input.autoComplete==="1")next.autoComplete=true;else delete next.autoComplete;}
 await saveExtras(slug,batch,next);
 await audit(actor,"batch settings",slug+"/"+batch);
 return okay("Batch settings saved.");
}

// ---- completed lock ---------------------------------------------------------
export async function markCompleted(actor:string,slug:string,batch:string):Promise<Result>{
 const c=await current(slug,batch);
 if(!c)return bad("That is not the current batch of this course.");
 const x=await getExtras(slug,batch);
 if(x.completedAt)return bad("This batch is already completed.");
 if(x.cancelledAt)return bad("A cancelled batch cannot be completed.");
 await db().prepare("UPDATE course_settings SET status='closed' WHERE slug=? AND batch=?").bind(slug,batch).run();
 await saveExtras(slug,batch,{...x,completedAt:new Date().toISOString()});
 await audit(actor,"batch completed",slug+"/"+batch);
 return okay("Batch marked completed. Settings are locked.");
}
export async function reopenCompleted(actor:string,slug:string,batch:string,reason:string):Promise<Result>{
 if(reason.trim().length<3)return bad("Give a short reason.");
 const c=await current(slug,batch);
 if(!c)return bad("That is not the current batch of this course.");
 const x=await getExtras(slug,batch);
 if(!x.completedAt)return bad("This batch is not completed.");
 const {completedAt:_,...rest}=x;void _;
 await saveExtras(slug,batch,rest);
 await audit(actor,"batch reopened: "+reason.trim().slice(0,200),slug+"/"+batch);
 return okay("Batch reopened for corrections.");
}

// ---- late admission -----------------------------------------------------------
export async function issueLatePass(actor:string,slug:string,batch:string,email:string,origin:string,seat=false):Promise<Result>{
 const c=await current(slug,batch);
 if(!c)return bad("That is not the current batch of this course.");
 if(c.status!=="open")return bad("Open applications first. A late pass only skips the deadline.");
 if(c.intakeConstraint!=="deadline"&&!(seat&&c.intakeConstraint==="full"))return bad(seat?"Neither the deadline has passed nor the batch is full, so the student can apply normally.":"The deadline has not passed, so the student can apply normally.");
 const mail=email.trim().toLowerCase();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)||mail.length>160)return bad("Enter a valid student email.");
 const {token,expires}=await createLatePass(slug,batch,mail,Date.now(),seat);
 const link=origin+"/apply?course="+encodeURIComponent(slug)+"&late="+token;
 await audit(actor,"late admission pass for "+mail+(seat?" (with seat)":""),slug+"/"+batch);
 await sendTransactional(mail,"Late admission: "+c.title,"The admission deadline for "+c.title+" has passed or its seats are full, but our team has allowed you to apply. Use this personal link before "+new Date(expires).toUTCString()+" and sign in with this email address:\n\n"+link);
 return okay("Pass created and emailed. It works once and expires in 48 hours.",link);
}
export const latePassValid=checkLatePass;
export const useLatePass=consumeLatePass;

// ---- transfer -------------------------------------------------------------------
export async function transferApplication(actor:string,applicationId:string,target:string,reason:string):Promise<Result>{
 const t=target.trim();
 if(!batchKey.test(t))return bad("Enter a valid batch ID.");
 if(reason.trim().length<3)return bad("Give a short reason.");
 const d=db();
 const row=await d.prepare("SELECT id,slug,batch,student_user_id,review_state FROM applications WHERE id=?").bind(applicationId).first<{id:string;slug:string;batch:string;student_user_id:string|null;review_state:string}>();
 if(!row)return bad("Application not found.");
 if(row.batch===t)return bad("The application is already in that batch.");
 const course=await lookup(row.slug);
 if(!course)return bad("Course not found.");
 const known=t===course.batch||!!await d.prepare("SELECT 1 AS ok FROM batch_archive WHERE slug=? AND batch=?").bind(row.slug,t).first();
 if(!known)return bad("That batch does not exist for this course.");
 const x=await getExtras(row.slug,t);
 if(x.completedAt||x.cancelledAt)return bad("That batch is completed or cancelled.");
 const seatHold=await flagEnabled(d,"seat_hold");
 const full=await d.prepare("SELECT 1 AS full FROM batch_rules r WHERE r.slug=? AND r.batch=? AND r.application_limit>0 AND "+applicationCountSql("r",seatHold)+">=r.application_limit").bind(row.slug,t).first();
 if(full)return bad("That batch is full. Raise its seat limit first.");
 try{
  const r=await d.prepare("UPDATE applications SET batch=? WHERE id=?").bind(t,row.id).run();
  if(!r.meta.changes)return bad("The application changed. Reload and try again.");
 }catch{return bad("The student already has an application in that batch.");}
 await d.prepare("UPDATE seat_holds SET batch=? WHERE application_id=?").bind(t,row.id).run().catch(()=>null);
 const n=note(row.student_user_id,"Batch changed","Your application was moved to batch "+t+" of "+course.title+". "+reason.trim().slice(0,200),"/student");
 if(n)await n.run();
 await audit(actor,"transfer "+row.batch+" to "+t+": "+reason.trim().slice(0,150),row.id);
 return okay("Application moved to batch "+t+".");
}


// ---- create a batch from applicants -------------------------------------------------------
// A batch is a group of students who already applied and paid. Many batches can run for one course.
// Running batches live in batch_archive (status "running"); the course's current batch stays the open intake.
export type Applicant={id:string;name:string;email:string;college:string;batch:string;review:string;payment:string;createdAt:string};
// Paid students of the course who are not in a running batch yet.
export async function unassignedApplicants(slug:string,filters:{q?:string;college?:string}={}):Promise<Applicant[]>{
 return filterApplicants(await unassignedPool(slug),filters);
}
// The whole pool of a course (one query), for callers that filter and page it themselves.
export async function unassignedPool(slug:string):Promise<Applicant[]>{
 const d=db();
 // Students already in a running or completed batch are left out in SQL, so only the waiting students are read.
 const rows=(await d.prepare("SELECT id,name,email,college,batch,review_state,payment_state,created_at FROM applications WHERE slug=? AND review_state<>'declined' AND payment_state IN ("+paidStatesSql()+") AND batch NOT IN (SELECT batch FROM batch_archive WHERE slug=? AND status IN ('running','completed')) ORDER BY created_at").bind(slug,slug).all<{id:string;name:string;email:string;college:string;batch:string;review_state:string;payment_state:string;created_at:string}>()).results;
 return rows.map(r=>({id:r.id,name:r.name,email:r.email,college:r.college,batch:r.batch,review:r.review_state,payment:r.payment_state,createdAt:r.created_at}));
}
export function filterApplicants(rows:Applicant[],filters:{q?:string;college?:string}={}):Applicant[]{
 const q=(filters.q??"").trim().toLowerCase(),col=(filters.college??"").trim().toLowerCase();
 return rows.filter(r=>(!q||(r.name+" "+r.email).toLowerCase().includes(q))&&(!col||r.college.toLowerCase()===col));
}
export async function createBatchFromApplicants(actor:string,slug:string,ids:string[],input:{start?:string;faculty?:string}={}):Promise<Result>{
 const c=await lookup(slug);
 if(!c)return bad("Course not found.");
 const unique=[...new Set(ids.map(i=>i.trim()).filter(Boolean))];
 if(!unique.length)return bad("Select at least one student.");
 if(unique.length>500)return bad("Select at most 500 students for one batch.");
 const start=(input.start??"").trim();
 if(start&&!validBatchStart(start))return bad("Enter a valid class start date and time, or leave it blank for now.");
 const d=db(),pool=new Set((await unassignedApplicants(slug)).map(a=>a.id));
 if(unique.some(i=>!pool.has(i)))return bad("Some selected students are not available (not paid, declined, or already in a batch). Reload and try again.");
 const taken=[c.batch,...(await d.prepare("SELECT batch FROM batch_archive WHERE slug=?").bind(slug).all<{batch:string}>()).results.map(r=>r.batch),
  ...(await d.prepare("SELECT DISTINCT batch FROM applications WHERE slug=?").bind(slug).all<{batch:string}>()).results.map(r=>r.batch)];
 const key=nextBatchKey(await courseIdFor(slug,c.title),taken);
 const {delivery,venue}=readDeliveryMode(c.mode);
 const schedule=start?"Starts "+new Date(start+":00+05:30").toLocaleString("en-IN",{day:"numeric",month:"long",year:"numeric",hour:"numeric",minute:"2-digit",hour12:true,timeZone:"Asia/Kolkata"}).replace(/ (am|pm)$/i,m=>m.toUpperCase())+" IST":"";
 await d.prepare("INSERT INTO batch_archive(slug,batch,schedule,mode,status) VALUES(?,?,?,?,'running')").bind(slug,key,schedule,c.mode).run();
 await d.prepare("INSERT INTO batch_rules(slug,batch,application_limit,closes_at,payment_paused,fee_paise,form_fields,form_version) VALUES(?,?,0,'',1,NULL,'[]',0) ON CONFLICT(slug,batch) DO NOTHING").bind(slug,key).run();
 // Move students in groups of 20 (3 statements each, one D1 batch per group) instead of 4 sequential queries per student:
 // 500 students used to be ~2,000 queries in one request, which is past the per-request query limit.
 const NOTE_TITLE="You are in a batch",NOTE_BODY="You have been placed in batch "+key.toUpperCase()+" of "+c.title+". Class details will appear in your dashboard.";
 const placed=new Set<string>();
 const moveOne=async(id:string)=>{ // the original one-student path, used only if a group fails as a whole
  const row=await d.prepare("SELECT student_user_id FROM applications WHERE id=? AND slug=?").bind(id,slug).first<{student_user_id:string|null}>();
  const r=await d.prepare("UPDATE applications SET batch=? WHERE id=? AND slug=?").bind(key,id,slug).run().catch(()=>null);
  if(!r||!r.meta.changes)return;
  placed.add(id);
  await d.prepare("UPDATE seat_holds SET batch=? WHERE application_id=?").bind(key,id).run().catch(()=>null);
  const n=note(row?.student_user_id,NOTE_TITLE,NOTE_BODY,"/student");
  if(n)await n.run();
 };
 for(let i=0;i<unique.length;i+=20){
  const part=unique.slice(i,i+20);
  const stamp=new Date().toISOString();
  try{
   const out=await d.batch(part.flatMap(id=>[
    d.prepare("UPDATE applications SET batch=? WHERE id=? AND slug=?").bind(key,id,slug),
    d.prepare("UPDATE seat_holds SET batch=? WHERE application_id=? AND EXISTS (SELECT 1 FROM applications WHERE id=? AND slug=? AND batch=?)").bind(key,id,id,slug,key),
    d.prepare("INSERT INTO student_notifications(id,student_id,kind,title,body,href,created_at) SELECT ?,substr(student_user_id,9),'batch',?,?,?,? FROM applications WHERE id=? AND slug=? AND batch=? AND student_user_id LIKE 'student:%'").bind(crypto.randomUUID(),NOTE_TITLE,NOTE_BODY.slice(0,400),"/student",stamp,id,slug,key),
   ]));
   part.forEach((id,j)=>{if(out[j*3].meta.changes)placed.add(id);});
  }catch{for(const id of part)await moveOne(id);}
 }
 const moved=placed.size;
 if(!moved){await d.prepare("DELETE FROM batch_archive WHERE slug=? AND batch=?").bind(slug,key).run();await d.prepare("DELETE FROM batch_rules WHERE slug=? AND batch=?").bind(slug,key).run();return bad("No student could be moved. Reload and try again.");}
 const x:BatchExtras={...(await getExtras(slug,key))};
 await saveExtras(slug,key,x);
 const fac=(input.faculty??"").trim();
 if(fac)await assignFacultyToBatch(slug,key,fac,actor).catch(()=>null);
 await audit(actor,"batch created from applicants",slug+"/"+key+" ("+moved+" students)");
 return okay("Batch "+key.toUpperCase()+" created with "+moved+" student"+(moved===1?"":"s")+".",key);
}

// ---- waitlist: first in line -------------------------------------------------------
export async function rollWaitlist(actor:string,slug:string,batch:string,now=Date.now()):Promise<Result>{
 const c=await current(slug,batch);
 if(!c)return bad("That is not the current batch of this course.");
 const d=db(),cutoff=new Date(now-WAITLIST_OFFER_HOURS*3600000).toISOString();
 await d.prepare("UPDATE course_waitlist SET status='expired' WHERE slug=? AND batch=? AND status='notified' AND notified_at<?").bind(slug,batch,cutoff).run();
 if(c.status!=="open"||c.intakePaused)return okay("No offers sent: applications are not open.");
 const seatHold=await flagEnabled(d,"seat_hold");
 const rule=await d.prepare("SELECT r.application_limit AS lim,"+applicationCountSql("r",seatHold)+" AS used FROM batch_rules r WHERE r.slug=? AND r.batch=?").bind(slug,batch).first<{lim:number;used:number}>();
 if(!rule||rule.lim<=0)return okay("No seat limit is set, so nobody is waiting for a seat.");
 const active=(await d.prepare("SELECT COUNT(*) AS n FROM course_waitlist WHERE slug=? AND batch=? AND status='notified' AND notified_at>=?").bind(slug,batch,cutoff).first<number>("n"))??0;
 const free=rule.lim-rule.used-active;
 if(free<=0)return okay("No free seat right now.");
 const next=(await d.prepare("SELECT id,email,name,student_user_id FROM course_waitlist WHERE slug=? AND batch=? AND status='waiting' ORDER BY created_at LIMIT ?").bind(slug,batch,free).all<{id:string;email:string;name:string;student_user_id:string|null}>()).results;
 const now_=new Date(now).toISOString();
 for(const w of next){
  const r=await d.prepare("UPDATE course_waitlist SET status='notified',notified_at=? WHERE id=? AND status='waiting'").bind(now_,w.id).run();
  if(!r.meta.changes)continue;
  const body="A seat opened in "+c.title+". Apply within "+WAITLIST_OFFER_HOURS+" hours or it goes to the next person.";
  const n=note(w.student_user_id,"A seat is open for you",body,"/courses/"+slug);
  if(n)await n.run();
  await sendTransactional(w.email,"A seat opened: "+c.title,body+"\n\nApply here: /courses/"+slug);
 }
 await audit(actor,"waitlist offers",slug+"/"+batch+" ("+next.length+")");
 return okay(next.length?next.length+" waitlist offer(s) sent, first in line first.":"Nobody is waiting.");
}


// ---- launch (new or restored batch), the single place to start a batch --------------
const launchFields=["batchAction","nextBatch","structuredSchedule","batchStart","deliveryMode","venue","applicationLimit","closesAt","opensAt","fee","paymentPaused","faculty","openApplications"];
export async function launchBatch(actor:string,slug:string,val:(k:string)=>string):Promise<Result>{
 const c=await lookup(slug);
 if(!c)return bad("Pick a course.");
 if(c.status==="open")return bad("Close applications of the current batch first, then launch the next one.");
 {const g=await canOpenApplications(slug);if(!g.ok)return bad("This course cannot start an application round yet. "+g.reason);}

 const f:Record<string,string>={slug,batch:c.batch};
 for(const k of launchFields)f[k]=val(k);
 f.structuredSchedule="1";
 if(f.batchStart.trim()&&!validBatchStart(f.batchStart.trim()))return bad("Enter a valid class start date and time, or leave it blank for now.");
 if(f.batchAction==="new"){
  const bad_=windowError(f.openApplications==="yes",f.opensAt,f.closesAt);
  if(bad_)return bad(bad_);
  if(!["online","offline","hybrid"].includes(f.deliveryMode.trim()))return bad("Choose how the course will run: online or offline.");
 }
 if(!await switchBatch(actor,k=>f[k]??""))return bad("The batch could not be launched. Check the dates, batch ID and seat limit.");
 const fresh=await lookup(slug);
 if(!fresh||fresh.batch===c.batch)return bad("The batch could not be launched.");
 const extra:BatchExtras={...(await getExtras(slug,fresh.batch))};
 const min=val("minStudents").trim();if(/^\d{1,5}$/.test(min)&&Number(min)>=1)extra.minStudents=Number(min);
 const opens=val("opensAt").trim();if(opens){const t=istToIso(opens);if(t)extra.opensAt=t;}
 if(val("autoClose")==="1")extra.autoClose=true;
 if(val("autoComplete")==="1")extra.autoComplete=true;
 await saveExtras(slug,fresh.batch,extra);
 await audit(actor,"batch launched",slug+"/"+fresh.batch);
 {const fee=Math.round(Number(val("fee").trim()));if(fee>=1)await recordAnnouncementFee(actor,slug,fee);}
 return okay("Application round "+fresh.batch+" started for "+fresh.title+(fresh.status==="open"?": applications are open.":": applications open on the date you set."),fresh.batch);
}

// ---- clone -------------------------------------------------------------------------
export async function cloneBatch(actor:string,slug:string,input:{start:string;closesAt:string;limit:string;opensAt?:string}):Promise<Result>{
 const c=await lookup(slug);
 if(!c)return bad("Course not found.");
 if(c.status==="open")return bad("Close applications of the current batch first.");
 {const g=await canOpenApplications(slug);if(!g.ok)return bad("This course cannot start an application round yet. "+g.reason);}
 if(input.start.trim()&&!validBatchStart(input.start.trim()))return bad("Enter a valid class start date and time, or leave it blank for now.");
 const cloneOpens=(input.opensAt??"").trim(),windowProblem=windowError(!cloneOpens,cloneOpens,input.closesAt);
 if(windowProblem)return bad(windowProblem);
 const before=await getBatchRules(slug,c.batch),oldExtras=await getExtras(slug,c.batch);
 const {delivery,venue}=readDeliveryMode(c.mode);
 const limit=input.limit.trim()||(before.application_limit?String(before.application_limit):"");
 const fields:Record<string,string>={slug,batch:c.batch,batchAction:"new",nextBatch:"",structuredSchedule:"1",batchStart:input.start.trim(),deliveryMode:delivery,venue,
  applicationLimit:limit,closesAt:input.closesAt.trim(),fee:before.fee_paise?String(before.fee_paise/100):"",paymentPaused:"no",faculty:c.facultyProfile?.id??"",opensAt:cloneOpens,openApplications:cloneOpens?"no":"yes"};
 if(!await switchBatch(actor,k=>fields[k]??""))return bad("The new batch could not be created. Check the dates and the seat limit.");
 const fresh=await lookup(slug);
 if(!fresh||fresh.batch===c.batch)return bad("The new batch could not be created.");
 const d=db();
 await d.prepare("INSERT INTO batch_rules(slug,batch,application_limit,closes_at,payment_paused,fee_paise,form_fields,form_version) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(slug,batch) DO UPDATE SET form_fields=excluded.form_fields")
  .bind(slug,fresh.batch,Number(limit||0),istToIso(input.closesAt.trim())??"",0,before.fee_paise,before.form_fields,0).run();
 const carry:BatchExtras={};
 if(oldExtras.minStudents)carry.minStudents=oldExtras.minStudents;
 if(oldExtras.attendanceMin)carry.attendanceMin=oldExtras.attendanceMin;
 if(Object.keys(carry).length)await saveExtras(slug,fresh.batch,{...(await getExtras(slug,fresh.batch)),...carry});
 await audit(actor,"clone batch "+c.batch+" to "+fresh.batch,slug);
 return okay("New application round "+fresh.batch+" started from "+c.batch+(fresh.status==="open"?": applications are open.":": applications open on the date you set."),fresh.batch);
}

// ---- admin overview -------------------------------------------------------------------
export type BatchRow={slug:string;title:string;batch:string;phase:string;admission:string;seats:string;enrolled:number;applications:number;paid:number;revenuePaise:number;refundedPaise:number;waiting:number;latePayments:number;refunds:number;closesAt:string;startAt:number|null;cancelledAt:string;alert:string|null;minStudents:number|null;attendanceMin:number|null;opensAt:string;completedAt:string;autoClose:boolean;autoComplete:boolean;confirmedAt:string;feeText:string}
export async function batchOverview(now=Date.now()):Promise<BatchRow[]>{
 const d=db(),seatHold=await flagEnabled(d,"seat_hold");
 const courses=(await getCourses()).filter(c=>c.visibility!=="deleted"&&!/^c-day-/.test(c.slug));
 // Courses are read side by side (D1 runs several queries at once) instead of one course after another.
 const out:BatchRow[]=await Promise.all(courses.map(async c=>{
  const x=await getExtras(c.slug,c.batch),rule=await getBatchRules(c.slug,c.batch);
  const [apps,wait,late,ref,used]=await d.batch([
   d.prepare("SELECT COUNT(*) AS applications,SUM(CASE WHEN "+enrolledSql()+" THEN 1 ELSE 0 END) AS enrolled,SUM(CASE WHEN payment_state IN ("+paidStatesSql()+") THEN 1 ELSE 0 END) AS paid,SUM(CASE WHEN payment_state IN ("+paidStatesSql()+") THEN amount ELSE 0 END) AS revenue FROM applications WHERE slug=? AND batch=?").bind(c.slug,c.batch),
   d.prepare("SELECT COUNT(*) AS n FROM course_waitlist WHERE slug=? AND batch=? AND status IN ('waiting','notified')").bind(c.slug,c.batch),
   d.prepare("SELECT COUNT(*) AS n FROM late_payments l JOIN applications a ON a.id=l.application_id WHERE a.slug=? AND a.batch=? AND l.status='pending_admin'").bind(c.slug,c.batch),
   d.prepare("SELECT COUNT(*) AS n,COALESCE(SUM(CASE WHEN r.status='processed' THEN r.amount ELSE 0 END),0) AS refunded FROM payment_refunds r JOIN applications a ON a.id=r.application_id WHERE a.slug=? AND a.batch=? AND r.status IN ('requested','pending','processed')").bind(c.slug,c.batch),
   d.prepare("SELECT "+applicationCountSql("r",seatHold)+" AS used FROM batch_rules r WHERE r.slug=? AND r.batch=?").bind(c.slug,c.batch),
  ]).catch(()=>[null,null,null,null,null] as never[]);
  const a=(apps?.results?.[0]??{}) as {applications?:number;enrolled?:number;paid?:number;revenue?:number};
  const r=(ref?.results?.[0]??{}) as {n?:number;refunded?:number};
  const used_=((used?.results?.[0]??{}) as {used?:number}).used??0;
  const enrolled=a.enrolled??0;
  return {slug:c.slug,title:c.title,batch:c.batch,phase:batchPhase({status:c.status,startAt:startOf(c.schedule),visibility:c.visibility,intakePaused:c.intakePaused,intakeConstraint:c.intakeConstraint},x,now),admission:admissionState({status:c.status,intakePaused:c.intakePaused,intakeConstraint:c.intakeConstraint},x),
   seats:rule.application_limit?used_+" / "+rule.application_limit:used_+" (no limit)",enrolled,applications:a.applications??0,paid:a.paid??0,revenuePaise:a.revenue??0,refundedPaise:r.refunded??0,
   waiting:(wait?.results?.[0] as {n?:number}|undefined)?.n??0,latePayments:(late?.results?.[0] as {n?:number}|undefined)?.n??0,refunds:r.n??0,closesAt:rule.closes_at,startAt:startOf(c.schedule)??null,cancelledAt:x.cancelledAt??"",
   alert:minStudentsAlert(x,enrolled,rule.closes_at,now),minStudents:x.minStudents??null,attendanceMin:x.attendanceMin??null,opensAt:x.opensAt??"",completedAt:x.completedAt??"",autoClose:!!x.autoClose,autoComplete:!!x.autoComplete,confirmedAt:x.confirmedAt??"",feeText:priceText(c.feePaise)};
 }));
 return out;
}

// Marks a batch created from applicants as completed. Its room stays open for recordings and certificates.
export async function completeRunningBatch(actor:string,slug:string,batch:string):Promise<Result>{
 const d=db();
 const r=await d.prepare("UPDATE batch_archive SET status='completed' WHERE slug=? AND batch=? AND status='running'").bind(slug,batch).run();
 if(!r.meta.changes)return bad("This batch is not running.");
 await saveExtras(slug,batch,{...(await getExtras(slug,batch)),completedAt:new Date().toISOString()});
 await audit(actor,"batch completed",slug+"/"+batch);
 return okay("Batch "+batch.toUpperCase()+" marked completed.");
}
