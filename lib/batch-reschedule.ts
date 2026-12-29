// Batch rescheduling with history. Moves the batch start and/or class session times. Never deletes anything:
// applications, payments, attendance, links, recordings and materials stay exactly as they are.
// Callers authorise (admin routes). Notices go through the existing helpers only (in-app notice, transactional email which is off unless configured).
import {batchIsLive,db} from "./enrollment";
import {getExtras} from "./batch-extras";
import {formatBatchSchedule,validBatchStart} from "./batch-schedule";
import {courseDayCount,dayList} from "./course-days";
import {isIndependent,policyForCourse,programmeOfSlug} from "./programme-core";

export type SessionTime={day:number;starts_at:string;ends_at:string};
export type NewSchedule={start?:string;sessions?:SessionTime[]};
export type RescheduleResult={ok:true;changedSessions:number;students:number;instructors:number}|{ok:false;error:string;status:number};
export type Notifier={students:(slug:string,batch:string,subject:string,body:string)=>Promise<number>;instructor:(email:string,subject:string,body:string)=>Promise<unknown>};
const bad=(error:string,status=400):RescheduleResult=>({ok:false,error,status});
const local=(s:string)=>/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)&&new Date(s+"Z").toISOString().slice(0,16)===s;
const clean=(s:string,n:number)=>s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,"").trim().slice(0,n);

const defaultNotifier:Notifier={
 students:async(slug,batch,subject,body)=>(await import("./batch-tick")).announceBatch(slug,batch,subject,body),
 instructor:async(email,subject,body)=>(await import("./transactional-email")).sendTransactional(email,subject,body),
};

export async function rescheduleBatch(actor:string,slug:string,batch:string,newSchedule:NewSchedule,reason:string,notifier:Notifier=defaultNotifier):Promise<RescheduleResult>{
 const why=clean(reason,300);
 if(!/^[a-z0-9-]{1,90}$/.test(slug)||!/^[A-Za-z0-9_-]{1,30}$/.test(batch))return bad("Check the course and batch.");
 if(why.length<3)return bad("Give a short reason.");
 const start=(newSchedule.start??"").trim(),sessions=newSchedule.sessions??[];
 if(!start&&!sessions.length)return bad("Give a new start or new class times.");
 if(start&&!validBatchStart(start))return bad("Enter a valid new start date and time.");
 const days=dayList(await courseDayCount(slug));
 const seen=new Set<number>();
 for(const s of sessions){
  if(!days.includes(s.day)||seen.has(s.day)||!local(s.starts_at)||!local(s.ends_at)||s.starts_at>=s.ends_at)return bad("Check the class times: each day once, end after start.");
  seen.add(s.day);
 }
 if(!await batchIsLive(slug,batch))return bad("That batch does not exist.",404);
 const x=await getExtras(slug,batch);
 if(x.completedAt||x.cancelledAt)return bad("A completed or cancelled batch cannot be rescheduled.",409);
 const programme=await programmeOfSlug(slug);
 if(isIndependent(programme)&&!(await policyForCourse(slug)).rescheduleAllowed)return bad("This programme does not allow rescheduling.",403);
 const d=db();
 const current=await d.prepare("SELECT schedule FROM course_settings WHERE slug=? AND batch=?").bind(slug,batch).first<{schedule:string}>();
 const archived=await d.prepare("SELECT schedule FROM batch_archive WHERE slug=? AND batch=?").bind(slug,batch).first<{schedule:string}>();
 const oldRows=(await d.prepare("SELECT day,starts_at,ends_at FROM class_sessions WHERE slug=? AND batch=? ORDER BY day").bind(slug,batch).all<SessionTime>()).results;
 const oldSchedule=current?.schedule??archived?.schedule??"";
 const newText=start?formatBatchSchedule(start):oldSchedule;
 const changed=sessions.filter(s=>{const o=oldRows.find(r=>r.day===s.day);return !o||o.starts_at!==s.starts_at||o.ends_at!==s.ends_at;});
 if(start&&newText===oldSchedule&&!changed.length)return bad("Nothing changed.",409);
 if(!start&&!changed.length)return bad("Nothing changed.",409);
 const now=new Date().toISOString();
 const snap=(schedule:string,rows:SessionTime[])=>JSON.stringify({schedule,sessions:rows.map(r=>({day:r.day,starts_at:r.starts_at,ends_at:r.ends_at}))});
 const merged=[...oldRows.filter(r=>!changed.some(c=>c.day===r.day)),...changed].sort((a,b)=>a.day-b.day);
 const stmts=[
  d.prepare("INSERT INTO batch_reschedule_history(slug,batch,old_schedule,new_schedule,reason,actor,created_at) VALUES(?,?,?,?,?,?,?)").bind(slug,batch,snap(oldSchedule,oldRows),snap(newText,merged),why,actor,now),
  ...changed.map(s=>d.prepare("INSERT INTO class_sessions(slug,batch,day,starts_at,ends_at,live_url,replay_url) VALUES(?,?,?,?,?,'','') ON CONFLICT(slug,batch,day) DO UPDATE SET starts_at=excluded.starts_at,ends_at=excluded.ends_at").bind(slug,batch,s.day,s.starts_at,s.ends_at)),
  d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) VALUES(?,?,?,?,?,?)").bind(actor,"reschedule batch",slug+"/"+batch,now,oldSchedule,newText+" ("+changed.length+" class times); "+why),
 ];
 if(start&&current)stmts.push(d.prepare("UPDATE course_settings SET schedule=? WHERE slug=? AND batch=?").bind(newText,slug,batch));
 else if(start&&archived)stmts.push(d.prepare("UPDATE batch_archive SET schedule=? WHERE slug=? AND batch=?").bind(newText,slug,batch));
 await d.batch(stmts);
 const body=(start?"The batch now starts: "+newText.replace(/^Starts /,"")+". ":"")+(changed.length?changed.length+" class time(s) changed. ":"")+"Reason: "+why+" Your enrollment and payment stay as they were. Check your dashboard calendar.";
 let students=0,instructors=0;
 try{students=await notifier.students(slug,batch,"Batch schedule changed",body);}catch{/* a failed notice never undoes the change */}
 try{
  const f=await d.prepare("SELECT p.email AS email FROM faculty_assignments a JOIN faculty_profiles p ON p.id=a.faculty_id WHERE a.slug=? AND a.batch=? AND p.active=1 UNION SELECT p.email FROM course_engagements e JOIN faculty_profiles p ON p.id=e.faculty_id WHERE e.slug=? AND e.batch IN ('',?) AND e.status IN ('proposed','active')").bind(slug,batch,slug,batch).all<{email:string}>();
  for(const r of f.results){await notifier.instructor(r.email,"Batch schedule changed",body);instructors++;}
 }catch{/* best effort */}
 return {ok:true,changedSessions:changed.length,students,instructors};
}

export type RescheduleRow={id:number;slug:string;batch:string;old_schedule:string;new_schedule:string;reason:string;actor:string;created_at:string};
export async function rescheduleHistory(slug:string,batch?:string){
 return (await db().prepare("SELECT * FROM batch_reschedule_history WHERE slug=? "+(batch?"AND batch=? ":"")+"ORDER BY id DESC LIMIT 50").bind(...(batch?[slug,batch]:[slug])).all<RescheduleRow>()).results;
}
