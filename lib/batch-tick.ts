// The batch "tick": automatic steps of a batch life. There is no cron on this platform, so the tick runs
// lazily from page loads and the admin Batches page, at most once every few minutes.
// Every step is idempotent, so a repeated or overlapping run does nothing twice.
import {audit} from "./admin-controls";
import {AUTO_COMPLETE_AFTER_HOURS,describeTimeChange,justConfirmed,shouldAutoClose,shouldAutoComplete,tickDue,TICK_MINUTES} from "./batch-phase";
import {getExtras,saveExtras} from "./batch-extras";
import {readBatchStart} from "./batch-schedule";
import {db,enrolledSql,lookup,paidStatesSql} from "./enrollment";
import {sendTransactional} from "./transactional-email";

const KEY="batch-tick:last";
let running=false;
export {describeTimeChange};
const held=(slug:string,batch:string)=>import("./batch-readiness").then(m=>m.holdsBelowMinimum(slug,batch)).catch(()=>false);
const startMs=(schedule:string)=>{const s=readBatchStart(schedule);return s?Date.parse(s+"+05:30"):undefined;};

// Notify every enrolled student of one batch: an in-app note and an email (the email only goes if emails are switched on).
export async function announceBatch(slug:string,batch:string,subject:string,body:string,href="/student"){
 const d=db();
 const rows=(await d.prepare("SELECT email,student_user_id FROM applications WHERE slug=? AND batch=? AND "+enrolledSql()).bind(slug,batch).all<{email:string;student_user_id:string|null}>()).results;
 const now=new Date().toISOString();
 // In-app notices go in as D1 batches of 40 (a failed group falls back to one insert per student, as before).
 const linked=rows.filter(r=>r.student_user_id?.startsWith("student:"));
 const noteOf=(r:{student_user_id:string|null})=>d.prepare("INSERT INTO student_notifications(id,student_id,kind,title,body,href,created_at) VALUES(?,?,?,?,?,?,?)").bind(crypto.randomUUID(),(r.student_user_id as string).slice(8),"batch",subject.slice(0,120),body.slice(0,400),href,now);
 for(let i=0;i<linked.length;i+=40){
  const part=linked.slice(i,i+40);
  try{await d.batch(part.map(noteOf));}catch{for(const r of part)await noteOf(r).run().catch(()=>null);}
 }
 // Emails: 5 at a time (each send is an outside call; one after another made 500 students take 500 round trips).
 for(let i=0;i<rows.length;i+=5)await Promise.all(rows.slice(i,i+5).map(r=>sendTransactional(r.email,subject,body).catch(()=>null)));
 return rows.length;
}

export type TickReport={ran:boolean;closed:string[];completed:string[];confirmed:string[];offers:number;failed:string[]};
export async function runBatchTick(opts:{force?:boolean;now?:number}={}):Promise<TickReport>{
 const report:TickReport={ran:false,closed:[],completed:[],confirmed:[],offers:0,failed:[]};
 if(running)return report;
 const now=opts.now??Date.now(),d=db();
 try{
  const last=await d.prepare("SELECT value FROM admin_settings WHERE key=?").bind(KEY).first<string>("value");
  if(!opts.force&&!tickDue(last?Date.parse(last):undefined,now))return report;
  // Claim the window. If another request claimed it a moment ago, this one stands down.
  const stamp=new Date(now).toISOString(),cutoff=new Date(now-TICK_MINUTES*60000).toISOString();
  const claim=await d.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at WHERE admin_settings.value<?").bind(KEY,stamp,stamp,opts.force?"9999":cutoff).run();
  if(!claim.meta.changes)return report;
  running=true;report.ran=true;
  const rows=(await d.prepare("SELECT slug,batch,status,schedule FROM course_settings").all<{slug:string;batch:string;status:string;schedule:string}>()).results;
  const {rollWaitlist}=await import("./batch-plus");
  for(const r of rows){
   // One batch with a fault must never stop the others: it is skipped now and tried again at the next window.
   try{
   const x=await getExtras(r.slug,r.batch),start=startMs(r.schedule??"");
   // 1. Close admission when the batch starts.
   // Independent programmes: a batch below its minimum paid students is never started or finished automatically (an admin decides).
   if(shouldAutoClose(r.status,x,start,now)&&!await held(r.slug,r.batch)){
    const u=await d.prepare("UPDATE course_settings SET status='closed' WHERE slug=? AND batch=? AND status='open'").bind(r.slug,r.batch).run();
    if(u.meta.changes){await saveExtras(r.slug,r.batch,{...x,closedAtStart:stamp});await audit("system","admission closed at batch start",r.slug+"/"+r.batch);report.closed.push(r.slug);}
    continue;
   }
   // 2. Complete the batch after its last class.
   if(x.autoComplete&&!x.completedAt&&!x.cancelledAt){
    const end=await d.prepare("SELECT MAX(ends_at) AS e FROM class_sessions WHERE slug=? AND batch=? AND ends_at<>''").bind(r.slug,r.batch).first<string>("e");
    const endMs=end?Date.parse(end+":00+05:30"):undefined;
    if(shouldAutoComplete(x,endMs,start,now)&&!await held(r.slug,r.batch)){
     await d.prepare("UPDATE course_settings SET status='closed' WHERE slug=? AND batch=?").bind(r.slug,r.batch).run();
     await saveExtras(r.slug,r.batch,{...x,completedAt:stamp});
     await audit("system","batch completed automatically ("+AUTO_COMPLETE_AFTER_HOURS+" h after the last class)",r.slug+"/"+r.batch);
     report.completed.push(r.slug);continue;
    }
   }
   // 3. Tell paid students once when the batch is confirmed to run.
   if(x.minStudents&&!x.confirmedAt&&!x.completedAt&&!x.cancelledAt){
    const paid=(await d.prepare("SELECT COUNT(*) AS n FROM applications WHERE slug=? AND batch=? AND payment_state IN ("+paidStatesSql()+")").bind(r.slug,r.batch).first<number>("n"))??0;
    if(justConfirmed(x,paid)){
     // Mark first, so a failed email never causes a second send.
     await saveExtras(r.slug,r.batch,{...x,confirmedAt:stamp});
     const title=(await lookup(r.slug).catch(()=>null))?.title??r.slug;
     await announceBatch(r.slug,r.batch,"Your batch is confirmed: "+title,"Good news: enough students have joined, so your batch of "+title+" will run as scheduled. Watch your dashboard for the class schedule.");
     report.confirmed.push(r.slug);
    }
   }
   // 4. Expire old waitlist offers and pass free seats to the next person.
   if(r.status==="open"){
    const waiting=(await d.prepare("SELECT COUNT(*) AS n FROM course_waitlist WHERE slug=? AND batch=? AND status IN ('waiting','notified')").bind(r.slug,r.batch).first<number>("n"))??0;
    if(waiting){const res=await rollWaitlist("system",r.slug,r.batch,now).catch(()=>null);if(res?.ok&&/offer\(s\) sent/.test(res.message))report.offers+=Number(res.message.split(" ")[0])||0;}
   }
   }catch{report.failed.push(r.slug+"/"+r.batch);}
  }
 }catch{/* The tick must never break a page. It simply tries again at the next window. */}
 finally{running=false;}
 return report;
}
