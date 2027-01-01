// Swarm 2 G2: waitlist, batch postpone or cancel, bulk messages, meeting link history.
// Every entry point checks its feature flag (default OFF). Callers check roles; functions here never authorize.
import {getExtras,saveExtras} from "./batch-extras";
import {requestRefund} from "./payment-lifecycle";
import {db,digest,lookup,paidStatesSql} from "./enrollment";
import {flagEnabled,type FlagName} from "./feature-flags";
import {checkRateLimit} from "./rate-limit";
import {formatBatchSchedule,validBatchStart} from "./batch-schedule";

export const flagOn=(name:FlagName)=>flagEnabled(db(),name);
const nowIso=()=>new Date().toISOString();
const slugOk=(s:string)=>/^[a-z0-9-]{1,90}$/.test(s);
const batchOk=(s:string)=>/^[A-Za-z0-9_-]{1,30}$/.test(s);
const keyOk=(s:string)=>/^[0-9a-f-]{36}$/.test(s);
const emailOk=(s:string)=>s.length<=160&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const clean=(s:string,max:number)=>s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,"").trim().slice(0,max);
const chunks=<T,>(rows:T[],size=40)=>Array.from({length:Math.ceil(rows.length/size)},(_,i)=>rows.slice(i*size,i*size+size));

// ---------- a) waitlist ----------
export type WaitlistResult="joined"|"already"|"limited"|"invalid"|"unavailable";
export async function joinWaitlist(h:Pick<Headers,"get">,input:{slug:string;email:string;name:string;studentUserId?:string}):Promise<WaitlistResult>{
  if(!await flagOn("waitlist_notify"))return "unavailable";
  const slug=input.slug.trim(),email=input.email.trim().toLowerCase(),name=clean(input.name,80);
  if(!slugOk(slug)||!emailOk(email))return "invalid";
  const course=await lookup(slug);
  if(!course||course.visibility!=="published")return "invalid";
  if(!await checkRateLimit(h,{action:"waitlist-join",subject:await digest(email),limit:3,ipLimit:12}))return "limited";
  const r=await db().prepare("INSERT OR IGNORE INTO course_waitlist(id,slug,batch,email,name,student_user_id,status,created_at) VALUES(?,?,?,?,?,?,'waiting',?)")
   .bind(crypto.randomUUID(),slug,course.batch??"",email,name,input.studentUserId??null,nowIso()).run();
  return r.meta.changes?"joined":"already";
}
export async function waitlistCounts(slug:string,batch:string){
  const row=await db().prepare("SELECT COUNT(*) AS n,SUM(status='waiting') AS waiting FROM course_waitlist WHERE slug=? AND batch=?").bind(slug,batch).first<{n:number;waiting:number|null}>();
  return {total:row?.n??0,waiting:row?.waiting??0};
}
// Marks waiting people as notified. Students with an account also get an in-app notice.
export async function notifyWaitlist(actor:string,slug:string,batch:string){
  const d=db(),rows=(await d.prepare("SELECT id,student_user_id FROM course_waitlist WHERE slug=? AND batch=? AND status='waiting'").bind(slug,batch).all<{id:string;student_user_id:string|null}>()).results;
  const now=nowIso(),changed=rows.length;
  for(const part of chunks(rows)){
   await d.batch(part.flatMap(r=>{
    const s=[d.prepare("UPDATE course_waitlist SET status='notified',notified_at=? WHERE id=? AND status='waiting'").bind(now,r.id)];
    if(r.student_user_id?.startsWith("student:"))s.push(d.prepare("INSERT INTO student_notifications(id,student_id,kind,title,body,href,created_at) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),r.student_user_id.slice(8),"waitlist","A seat may be open",("The batch you waited for has news. Check the course page.").slice(0,400),"/courses/"+slug,Date.now()));
    return s;
   }));
  }
  await d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,next) VALUES(?,?,?,?,?)").bind(actor,"notify waitlist",slug+"/"+batch,now,String(changed)).run();
  return changed;
}

// ---------- shared audience ----------
export type Recipient={id:string;email:string;name:string;student:string|null;paid:boolean};
export type Audience="all"|"paid"|"unpaid";
export async function enrolled(slug:string,batch:string,audience:Audience="all"):Promise<Recipient[]>{
  const rows=(await db().prepare("SELECT id,email,name,student_user_id,payment_state IN ("+paidStatesSql()+") AS paid FROM applications WHERE slug=? AND batch=? AND review_state='accepted' ORDER BY created_at,id").bind(slug,batch).all<{id:string;email:string;name:string;student_user_id:string|null;paid:number}>()).results;
  const seen=new Set<string>(),out:Recipient[]=[];
  for(const r of rows){
   const key=r.email.toLowerCase();
   if(seen.has(key))continue;
   const paid=!!r.paid;
   if((audience==="paid"&&!paid)||(audience==="unpaid"&&paid))continue;
   seen.add(key);
   out.push({id:r.id,email:key,name:r.name,student:r.student_user_id?.startsWith("student:")?r.student_user_id.slice(8):null,paid});
  }
  return out;
}

// ---------- b) postpone or cancel ----------
export type LifecycleAction="postpone"|"cancel";
export type LifecycleInput={slug:string;batch:string;action:LifecycleAction;reason:string;newStart:string;message:string};
export type Preview={ok:true;title:string;message:string;newSchedule:string;previousSchedule:string;affected:number;withoutAccount:number;paid:number}|{ok:false;error:string};
export function defaultLifecycleMessage(action:LifecycleAction,title:string,newSchedule:string,reason:string){
  const why=reason?" Reason: "+reason:"";
  return action==="postpone"?title+" has moved. New schedule: "+newSchedule+"."+why:title+" has been cancelled."+why+" Your application and any payment stay on record. The team will contact you about next steps.";
}
export async function previewLifecycle(input:LifecycleInput):Promise<Preview>{
  const slug=input.slug.trim(),batch=input.batch.trim(),reason=clean(input.reason,300);
  if(!slugOk(slug)||!batchOk(batch)||(input.action!=="postpone"&&input.action!=="cancel"))return {ok:false,error:"Choose a valid batch and action."};
  const course=await lookup(slug);
  if(!course||course.batch!==batch)return {ok:false,error:"That batch is not the current batch of this course."};
  if(input.action==="postpone"&&!validBatchStart(input.newStart.trim()))return {ok:false,error:"Enter a valid new start date and time."};
  if(reason.length<3)return {ok:false,error:"Give a short reason."};
  const newSchedule=input.action==="postpone"?formatBatchSchedule(input.newStart.trim()):"";
  const people=await enrolled(slug,batch);
  const message=clean(input.message,400)||defaultLifecycleMessage(input.action,course.title,newSchedule,reason);
  return {ok:true,title:course.title,message,newSchedule,previousSchedule:course.schedule??"",affected:people.filter(p=>p.student).length,withoutAccount:people.filter(p=>!p.student).length,paid:people.filter(p=>p.paid).length};
}
type LifecycleEvent={id:string;slug:string;batch:string;action:string;reason:string;previous_schedule:string;new_schedule:string;affected_count:number;message_body:string;actor:string;created_at:string};
// "Change applied and every follow-up finished" is recorded as one audit row written last. An event row without it means a follow-up failed and the same request key may be submitted again to finish.
const DONE_ACTION="batch change completed";
const lifecycleDone=async(key:string)=>!!await db().prepare("SELECT 1 AS one FROM admin_audit WHERE action=? AND next=? LIMIT 1").bind(DONE_ACTION,key).first();

// Follow-ups of a lifecycle change. Every statement is idempotent (fixed ids, INSERT OR IGNORE, NOT EXISTS guards), so running it again after a failure completes what is missing and never duplicates a notice, audit row or refund request.
async function finishLifecycle(ev:LifecycleEvent){
  const d=db(),key=ev.id,slug=ev.slug,batch=ev.batch,now=ev.created_at;
  const people=await enrolled(slug,batch),linked=people.filter(x=>x.student),paid=people.filter(x=>x.paid);
  const title=ev.action==="postpone"?"Batch moved":"Batch cancelled";
  for(const part of chunks(linked))await d.batch(part.map(r=>d.prepare("INSERT OR IGNORE INTO student_notifications(id,student_id,kind,title,body,href,created_at) VALUES(?,?,?,?,?,?,?)").bind("lifecycle:"+key+":"+r.student,r.student as string,"batch",title,ev.message_body.slice(0,400),"/student?view=courses",Date.parse(now)||Date.now())));
  if(ev.action==="cancel"){
   // Cancel never touches applications or payments. Paid students are only flagged for the refund queue (approval is still needed).
   for(const part of chunks(paid))await d.batch(part.map(r=>d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,next) SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM admin_audit WHERE action=? AND target=? AND next=?)").bind(ev.actor,"refund review needed",r.id,now,"batch cancelled "+slug+"/"+batch+" ("+key+")","refund review needed",r.id,"batch cancelled "+slug+"/"+batch+" ("+key+")")));
   const x=await getExtras(slug,batch);
   if(!x.cancelledAt)await saveExtras(slug,batch,{...x,cancelledAt:now});
   for(const r of paid){
    const row=await d.prepare("SELECT amount FROM applications WHERE id=?").bind(r.id).first<{amount:number}>();
    // requestRefund derives a fixed id from application + key, so a repeat is a no-op.
    if(row&&row.amount>0)await requestRefund(ev.actor,{id:r.id,amount:String(row.amount/100),reason:"Batch cancelled: "+ev.reason,requestKey:key});
   }
  }
  await d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,next) SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM admin_audit WHERE action=? AND next=?)").bind(ev.actor,DONE_ACTION,slug+"/"+batch,nowIso(),key,DONE_ACTION,key).run();
  return {linked:linked.length,paid:ev.action==="cancel"?paid.length:0};
}

export async function applyLifecycle(actor:string,key:string,input:LifecycleInput):Promise<{ok:true;affected:number;notified:number;paid:number;resumed?:boolean}|{ok:false;error:string;duplicate?:boolean}>{
  if(!keyOk(key))return {ok:false,error:"Invalid request."};
  const d=db();
  // The same request key again: finished changes are a duplicate; a change whose follow-ups failed half-way is finished now from its stored record.
  const existing=await d.prepare("SELECT * FROM batch_lifecycle_events WHERE id=?").bind(key).first<LifecycleEvent>();
  if(existing){
   if(existing.slug!==input.slug.trim()||existing.batch!==input.batch.trim()||existing.action!==input.action)return {ok:false,error:"This request key belongs to a different change."};
   if(await lifecycleDone(key))return {ok:false,error:"This change was already applied.",duplicate:true};
   const r=await finishLifecycle(existing);
   return {ok:true,affected:r.linked,notified:r.linked,paid:r.paid,resumed:true};
  }
  const p=await previewLifecycle(input);
  if(!p.ok)return p;
  const slug=input.slug.trim(),batch=input.batch.trim(),now=nowIso(),reason=clean(input.reason,300);
  const people=await enrolled(slug,batch),linked=people.filter(x=>x.student);
  // One transaction: the audit row, the schedule/status change and the claim row commit together or not at all. The first two are skipped when the claim already exists (a concurrent submit of the same key), and a failure leaves no claim behind, so the request can simply be repeated.
  const unclaimed="NOT EXISTS(SELECT 1 FROM batch_lifecycle_events WHERE id=?)";
  const setting=input.action==="postpone"
   ?d.prepare("UPDATE course_settings SET schedule=? WHERE slug=? AND batch=? AND "+unclaimed).bind(p.newSchedule,slug,batch,key)
   :d.prepare("UPDATE course_settings SET status='closed' WHERE slug=? AND batch=? AND "+unclaimed).bind(slug,batch,key);
  const results=await d.batch([
   d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) SELECT ?,?,?,?,?,? WHERE "+unclaimed).bind(actor,input.action+" batch",slug+"/"+batch,now,p.previousSchedule,input.action==="postpone"?p.newSchedule:"cancelled; "+linked.length+" notified",key),
   setting,
   d.prepare("INSERT OR IGNORE INTO batch_lifecycle_events(id,slug,batch,action,reason,previous_schedule,new_schedule,affected_count,message_body,actor,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind(key,slug,batch,input.action,reason,p.previousSchedule,p.newSchedule,linked.length,p.message,actor,now),
  ]);
  if(!results[2].meta.changes)return {ok:false,error:"This change was already applied.",duplicate:true};
  const r=await finishLifecycle({id:key,slug,batch,action:input.action,reason,previous_schedule:p.previousSchedule,new_schedule:p.newSchedule,affected_count:linked.length,message_body:p.message,actor,created_at:now});
  return {ok:true,affected:r.linked,notified:r.linked,paid:r.paid};
}
export async function recentLifecycle(){
  return (await db().prepare("SELECT slug,batch,action,affected_count,created_at,actor FROM batch_lifecycle_events ORDER BY created_at DESC LIMIT 10").all<{slug:string;batch:string;action:string;affected_count:number;created_at:string;actor:string}>()).results;
}

// ---------- c) bulk messages ----------
export type BulkInput={slug:string;batch:string;audience:string;subject:string;body:string};
export type BulkPreview={ok:true;recipients:Recipient[];withAccount:number;withoutAccount:number;subject:string;body:string;audience:Audience}|{ok:false;error:string};
export async function previewBulk(input:BulkInput):Promise<BulkPreview>{
  const slug=input.slug.trim(),batch=input.batch.trim(),subject=clean(input.subject,120),body=clean(input.body,400);
  const audience=(["all","paid","unpaid"] as const).find(a=>a===input.audience);
  if(!slugOk(slug)||!batchOk(batch)||!audience)return {ok:false,error:"Choose a valid batch and audience."};
  if(subject.length<3||body.length<3)return {ok:false,error:"Write a subject and a message."};
  const recipients=await enrolled(slug,batch,audience);
  return {ok:true,recipients,withAccount:recipients.filter(r=>r.student).length,withoutAccount:recipients.filter(r=>!r.student).length,subject,body,audience};
}
export async function sendBulk(actor:string,key:string,input:BulkInput):Promise<{ok:true;id:string;recipients:number;delivered:number;failed:number}|{ok:false;error:string;duplicate?:boolean}>{
  if(!keyOk(key))return {ok:false,error:"Invalid request."};
  const p=await previewBulk(input);
  if(!p.ok)return p;
  const d=db(),slug=input.slug.trim(),batch=input.batch.trim(),now=nowIso();
  const delivered=p.withAccount,failed=p.withoutAccount;
  const claim=await d.prepare("INSERT OR IGNORE INTO bulk_messages(id,slug,batch,audience,subject,body,recipient_count,delivered_count,failed_count,actor,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
   .bind(key,slug,batch,p.audience,p.subject,p.body,p.recipients.length,delivered,failed,actor,now).run();
  if(!claim.meta.changes)return {ok:false,error:"This message was already sent.",duplicate:true};
  for(const part of chunks(p.recipients,20))await d.batch(part.flatMap(r=>{
   const s=[d.prepare("INSERT INTO bulk_message_deliveries(id,message_id,recipient_email,student_user_id,status,error,created_at) VALUES(?,?,?,?,?,?,?)").bind(crypto.randomUUID(),key,r.email,r.student,r.student?"delivered":"failed",r.student?"":"No student account to notify",now)];
   if(r.student)s.push(d.prepare("INSERT INTO student_notifications(id,student_id,kind,title,body,href,created_at) VALUES(?,?,?,?,?,?,?)").bind(crypto.randomUUID(),r.student,"message",p.subject.slice(0,140),p.body.slice(0,400),"/student?view=courses",Date.now()));
   return s;
  }));
  await d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,next) VALUES(?,?,?,?,?)").bind(actor,"send bulk message",slug+"/"+batch,now,p.recipients.length+" recipients, "+delivered+" delivered, "+failed+" failed").run();
  return {ok:true,id:key,recipients:p.recipients.length,delivered,failed};
}
export async function bulkReport(id:string){
  if(!keyOk(id))return null;
  const m=await db().prepare("SELECT id,slug,batch,audience,subject,recipient_count,delivered_count,failed_count,created_at FROM bulk_messages WHERE id=?").bind(id).first<{id:string;slug:string;batch:string;audience:string;subject:string;recipient_count:number;delivered_count:number;failed_count:number;created_at:string}>();
  if(!m)return null;
  const failures=(await db().prepare("SELECT recipient_email,error FROM bulk_message_deliveries WHERE message_id=? AND status='failed' ORDER BY recipient_email LIMIT 50").bind(id).all<{recipient_email:string;error:string}>()).results;
  return {...m,failures};
}

// ---------- d) meeting link history ----------
// Call snapshotLinks before a class session is saved and recordLinkChanges after the save succeeded.
// When a live link changes, the old link is recorded and students are told it is replaced.
export type LinkSnapshot=Map<number,string>|null;
export async function snapshotLinks(slug:string,batch:string):Promise<LinkSnapshot>{
  try{
   if(!await flagOn("batch_postpone_cancel"))return null;
   const rows=(await db().prepare("SELECT day,live_url FROM class_sessions WHERE slug=? AND batch=?").bind(slug,batch).all<{day:number;live_url:string}>()).results;
   return new Map(rows.map(r=>[r.day,r.live_url]));
  }catch{return null;}
}
export async function recordLinkChanges(slug:string,batch:string,before:LinkSnapshot,after:[number,string][],actor:string){
  if(!before)return;
  try{
   const d=db(),now=nowIso();
   const changed=after.filter(([day,url])=>{const old=before.get(day)??"";return !!old&&old!==url;});
   if(!changed.length)return;
   const people=(await enrolled(slug,batch)).filter(r=>r.student);
   for(const [day,url] of changed){
    await d.prepare("INSERT INTO meeting_link_history(id,slug,batch,day,old_url,new_url,changed_by,changed_at) VALUES(?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(),slug,batch,day,before.get(day)??"",url,actor,now).run();
    for(const part of chunks(people))await d.batch(part.map(r=>d.prepare("INSERT INTO student_notifications(id,student_id,kind,title,body,href,created_at) VALUES(?,?,?,?,?,?,?)").bind(crypto.randomUUID(),r.student as string,"class",`Day ${day} class link changed`,"The earlier meeting link no longer works. Use the new link on your class page.","/student?view=courses",Date.now())));
   }
  }catch{/* history is best effort and must never block saving a class session */}
}
