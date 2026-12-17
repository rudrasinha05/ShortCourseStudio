import {db} from "./enrollment";
import {MAX_COURSE_DAYS,courseDayCount,validDay} from "./course-days";
import type {Faculty} from "./portals";
import {removeSlides,storeSlides} from "./class-slide-files";
import {safeUrl} from "./class-sessions";
import {notifyBatch} from "./student-notifications";

export type SessionState="upcoming"|"live"|"completed";
type Slot={day:number;starts_at:string;ends_at:string};
const at=(s:string)=>new Date(s+"+05:30").getTime();

// A class day is live between its start and end times (IST) and completed once it ends or the faculty marks it done.
export function sessionState(slot:Slot,facultyDone:boolean,now=Date.now()):SessionState{
 if(facultyDone)return "completed";
 if(!slot.starts_at||!slot.ends_at)return "upcoming";
 if(now>=at(slot.ends_at))return "completed";
 return now>=at(slot.starts_at)?"live":"upcoming";
}

export async function completedDays(slug:string,batch:string){
 const rows=(await db().prepare("SELECT day FROM faculty_progress WHERE slug=? AND batch=?").bind(slug,batch).all<{day:number}>()).results;
 return new Set(rows.map(r=>r.day));
}

export type Timeline={day:number;state:SessionState;attended:boolean};
export function buildTimeline(slots:Slot[],done:Set<number>,attendance:number[],now=Date.now()):Timeline[]{
 return slots.map(s=>({day:s.day,state:sessionState(s,done.has(s.day),now),attended:attendance.includes(s.day)}));
}
export function courseProgress(timeline:Timeline[]){
 const finished=timeline.filter(t=>t.state==="completed").length,attended=timeline.filter(t=>t.attended).length;
 const next=timeline.find(t=>t.state==="live")??timeline.find(t=>t.state==="upcoming")??null;
 return {finished,attended,percent:timeline.length?Math.round(finished*100/timeline.length):0,next:next?.day??null};
}

// Faculty may upload, replace or remove the slides, and set the recording link, only for days of their own assigned, active batches.
export async function saveFacultySlides(faculty:Faculty,slug:string,batch:string,day:string,title:string,file:File|undefined,remove:boolean,recording:string){
 title=title.trim();recording=recording.trim();
 const n=Number(day);
 if(!validDay(n)||slug.length>90||batch.length>30||title.length>120||!safeUrl(recording))return false;
 const owns=await db().prepare("SELECT 1 AS ok FROM faculty_assignments a JOIN faculty_profiles f ON f.id=a.faculty_id WHERE a.slug=? AND a.batch=? AND a.faculty_id=? AND f.active=1").bind(slug,batch,faculty.id).first();
 if(!owns)return false;
 const d=db();
 let uploaded=false;
 if(file){
  const stored=await storeSlides(slug,batch,n,file);
  if(!stored)return false;
  await d.prepare("INSERT INTO batch_learning_material(slug,batch,day,slides_title,slides_url) VALUES(?,?,?,?,?) ON CONFLICT(slug,batch,day) DO UPDATE SET slides_title=excluded.slides_title,slides_url=excluded.slides_url").bind(slug,batch,n,title||"Day "+n+" slides",stored.url).run();
  uploaded=true;
 }else if(remove){
  await removeSlides(slug,batch,n);
  await d.prepare("UPDATE batch_learning_material SET slides_title='',slides_url='' WHERE slug=? AND batch=? AND day=?").bind(slug,batch,n).run();
 }else if(title){
  await d.prepare("UPDATE batch_learning_material SET slides_title=? WHERE slug=? AND batch=? AND day=? AND slides_url<>''").bind(title,slug,batch,n).run();
 }
 await d.prepare("INSERT INTO class_sessions(slug,batch,day,starts_at,ends_at,live_url,replay_url) VALUES(?,?,?,'','','',?) ON CONFLICT(slug,batch,day) DO UPDATE SET replay_url=excluded.replay_url").bind(slug,batch,n,recording).run();
 if(uploaded)await notifyBatch(slug,batch,"slides","Day "+n+" slides added",title||"Day "+n+" slides","/student?view=courses");
 return true;
}

import {enrolledSql} from "./enrollment";
type Learn={attendance:string};
// Enrolled head-count and per-day attendance for one batch, used by the faculty and admin views.
export async function batchRoster(slug:string,batch:string){
 const rows=(await db().prepare("SELECT l.attendance AS attendance FROM applications a LEFT JOIN learning_records l ON l.application_id=a.id WHERE a.slug=? AND a.batch=? AND "+enrolledSql("a.")).bind(slug,batch).all<Partial<Learn>>()).results;
 const perDay=Array.from({length:await courseDayCount(slug)},()=>0);
 for(const r of rows){try{for(const d of JSON.parse(r.attendance??"[]") as number[])if(d>=1&&d<=MAX_COURSE_DAYS)perDay[d-1]=(perDay[d-1]??0)+1;}catch{}}
 return {enrolled:rows.length,perDay};
}

export type BatchStudentLearning={id:string;name:string;email:string;attendance:number[];score:number|null;result:string;certificate_id:string|null;taken:number;avg:number|null;violations:number};
// Enrolled student attendance, test performance, and final result summary for faculty and admin views.
export async function batchStudentLearning(slug:string,batch:string):Promise<BatchStudentLearning[]>{
 const rows=(await db().prepare(`SELECT a.id,a.name,a.email,l.attendance,l.score,l.result,l.certificate_id,
  COUNT(t.day) AS taken,ROUND(AVG(t.score_percent)) AS avg,COALESCE(SUM(t.violations),0) AS violations
  FROM applications a
  LEFT JOIN learning_records l ON l.application_id=a.id
  LEFT JOIN assessment_attempts t ON t.application_id=a.id
  WHERE a.slug=? AND a.batch=? AND ${enrolledSql("a.")}
  GROUP BY a.id ORDER BY a.name`).bind(slug,batch)
  .all<{id:string;name:string;email:string;attendance:string|null;score:number|null;result:string|null;certificate_id:string|null;taken:number;avg:number|null;violations:number}>()).results;
 return rows.map(r=>{
  let attendance:number[]=[];
  try{const parsed=JSON.parse(r.attendance??"[]");if(Array.isArray(parsed))attendance=parsed.filter((d:unknown)=>typeof d==="number"&&d>=1&&d<=MAX_COURSE_DAYS);}catch{}
  return {id:r.id,name:r.name,email:r.email,attendance,score:r.score??null,result:r.result??"pending",certificate_id:r.certificate_id??null,taken:r.taken??0,avg:r.avg??null,violations:r.violations??0};
 });
}
