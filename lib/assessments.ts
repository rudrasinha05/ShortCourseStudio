import {db} from "./enrollment";
import {MAX_COURSE_DAYS} from "./course-days";
import {notifyBatch} from "./student-notifications";
import {readFlags} from "./feature-flags";

export type Question={q:string;options:string[];answer:number;void?:boolean};
export type Assessment={slug:string;batch:string;day:number;title:string;questions:Question[];pass_percent:number;duration_minutes:number;updated_at:number};
export type Attempt={application_id:string;day:number;answers:number[];correct:number;total:number;score_percent:number;submitted_at:number;status:string;violations:number};

// Editing format, one block per question:
//   Q: What does HTML stand for?
//   A) HyperText Markup Language
//   B) ...
//   Answer: A
export function parseQuestions(text:string):Question[]|null{
 const blocks=text.replace(/\r/g,"").split(/\n\s*\n/).map(b=>b.trim()).filter(Boolean),out:Question[]=[];
 for(const block of blocks){
  const lines=block.split("\n").map(l=>l.trim()).filter(Boolean);
  const q=/^Q\s*[:.)-]\s*(.+)$/i.exec(lines[0]??"")?.[1]?.trim();
  const opts:string[]=[];let answer=-1;
  for(const line of lines.slice(1)){
   const o=/^([A-F])\s*[).:-]\s*(.+)$/i.exec(line),a=/^Answer\s*[:=-]\s*([A-F])$/i.exec(line);
   if(a)answer=a[1].toUpperCase().charCodeAt(0)-65;
   else if(o&&o[1].toUpperCase().charCodeAt(0)-65===opts.length)opts.push(o[2].trim());
   else return null;
  }
  if(!q||q.length>400||opts.length<2||opts.some(o=>o.length>200)||answer<0||answer>=opts.length)return null;
  out.push({q,options:opts,answer});
 }
 return out.length>=1&&out.length<=30?out:null;
}
export const formatQuestions=(qs:Question[])=>qs.map(q=>"Q: "+q.q+"\n"+q.options.map((o,i)=>String.fromCharCode(65+i)+") "+o).join("\n")+"\nAnswer: "+String.fromCharCode(65+q.answer)).join("\n\n");

const row=(r:{slug:string;batch:string;day:number;title:string;questions:string;pass_percent:number;duration_minutes:number;updated_at:number})=>{
 try{return {...r,questions:JSON.parse(r.questions) as Question[]} as Assessment;}catch{return {...r,questions:[]} as Assessment;}
};
export async function getAssessments(slug:string,batch:string){
 return (await db().prepare("SELECT slug,batch,day,title,questions,pass_percent,duration_minutes,updated_at FROM assessments WHERE slug=? AND batch=? ORDER BY day").bind(slug,batch).all<Parameters<typeof row>[0]>()).results.map(row);
}
export async function getAssessment(slug:string,batch:string,day:number){return (await getAssessments(slug,batch)).find(a=>a.day===day)??null;}

// Negative marking. The penalty is the share of one mark taken off for each answered-but-wrong question (blank answers cost nothing).
export const PENALTIES=[0,0.25,0.33,0.5,1] as const;
export const parsePenalty=(text:string):number|null=>{if(text.trim()==="")return 0;const n=Number(text);return PENALTIES.includes(n as typeof PENALTIES[number])?n:null;};
export function scoreAnswers(questions:Question[],answers:number[],penalty=0){
 const live=questions.map((q,i)=>({q,a:answers[i]??-1})).filter(x=>!x.q.void);
 const correct=live.filter(x=>x.a===x.q.answer).length,wrong=live.filter(x=>x.a>=0&&x.a!==x.q.answer).length,total=live.length||questions.length;
 const net=Math.max(0,correct-(penalty>0?penalty*wrong:0));
 return {correct,wrong,total,percent:Math.round(net*100/total)};
}
export async function getPenalty(slug:string,batch:string,day:number){
 try{const r=await db().prepare("SELECT penalty FROM assessment_marking WHERE slug=? AND batch=? AND day=?").bind(slug,batch,day).first<{penalty:number}>();return r&&PENALTIES.includes(r.penalty as typeof PENALTIES[number])?r.penalty:0;}catch{return 0;}
}
export async function setPenalty(slug:string,batch:string,day:number,penalty:number){
 await db().prepare("INSERT INTO assessment_marking(slug,batch,day,penalty,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(slug,batch,day) DO UPDATE SET penalty=excluded.penalty,updated_at=excluded.updated_at").bind(slug,batch,day,penalty,Date.now()).run();
}
// The penalty that applies to a test right now: 0 unless the flag is ON and the teacher set one.
export async function activePenalty(slug:string,batch:string,day:number){
 return (await readFlags(db())).negative_marking?getPenalty(slug,batch,day):0;
}

// Saves or clears (empty questions text) one day's test. Returns false for invalid input.
export async function saveAssessment(slug:string,batch:string,dayText:string,title:string,questionsText:string,passText:string,minutesText="30"){
 title=title.trim();
 const day=Number(dayText),pass=passText===""?50:Number(passText),minutes=minutesText===""?30:Number(minutesText);
 if(!Number.isInteger(day)||day<1||day>MAX_COURSE_DAYS||!Number.isInteger(pass)||pass<0||pass>100||!Number.isInteger(minutes)||minutes<1||minutes>180||title.length>120)return false;
 const d=db();
 if(!questionsText.trim()&&!title){await d.prepare("DELETE FROM assessments WHERE slug=? AND batch=? AND day=?").bind(slug,batch,day).run();return true;}
 const qs=parseQuestions(questionsText);
 if(!qs||!title)return false;
 const prior=await getAssessment(slug,batch,day);
 await d.prepare("INSERT INTO assessments(slug,batch,day,title,questions,pass_percent,duration_minutes,updated_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(slug,batch,day) DO UPDATE SET title=excluded.title,questions=excluded.questions,pass_percent=excluded.pass_percent,duration_minutes=excluded.duration_minutes,updated_at=excluded.updated_at")
  .bind(slug,batch,day,title,JSON.stringify(qs),pass,minutes,Date.now()).run();
 if(!prior)await notifyBatch(slug,batch,"assessment","Day "+day+" test added",title+" will open after the class ends.","/student?view=courses");
 return true;
}

export async function getAttempts(applicationId:string){
 return (await db().prepare("SELECT application_id,day,answers,correct,total,score_percent,submitted_at,status,violations FROM assessment_attempts WHERE application_id=? ORDER BY day").bind(applicationId).all<Omit<Attempt,"answers"> & {answers:string}>()).results
  .map(r=>({...r,answers:safeNumbers(r.answers)}) as Attempt);
}
function safeNumbers(s:string){try{const v=JSON.parse(s);return Array.isArray(v)?v.map(Number):[];}catch{return [];}}

export const MAX_VIOLATIONS=3;
const GRACE_MS=45e3;
export type TestSession={application_id:string;day:number;started_at:number;deadline:number;answers:number[];violations:number};
export async function getSession(applicationId:string,day:number){
 const r=await db().prepare("SELECT application_id,day,started_at,deadline,answers,violations FROM assessment_sessions WHERE application_id=? AND day=?").bind(applicationId,day).first<Omit<TestSession,"answers">&{answers:string}>();
 return r?{...r,answers:safeNumbers(r.answers)} as TestSession:null;
}
const ownerOf=async(applicationId:string)=>db().prepare("SELECT slug,batch FROM applications WHERE id=?").bind(applicationId).first<{slug:string;batch:string}>();

// Grades the saved answers and closes the session. One attempt per student per day.
export async function finalizeSession(studentId:string,applicationId:string,day:number,status:"submitted"|"expired"|"terminated"){
 const d=db(),session=await getSession(applicationId,day),app=await ownerOf(applicationId);
 if(!session||!app)return "none" as const;
 const test=await getAssessment(app.slug,app.batch,day);
 if(!test)return "none" as const;
 const answers=test.questions.map((_,i)=>session.answers[i]??-1);
 const {correct,total,percent}=scoreAnswers(test.questions,answers,await activePenalty(app.slug,app.batch,day));
 const why=status==="terminated"?" The test ended automatically after too many proctoring violations.":status==="expired"?" The time limit ended.":"";
 // One D1 batch (a single round trip/transaction): grade row, notification (only if the grade row was newly written), then drop the session.
 const [r]=await d.batch([
  d.prepare("INSERT OR IGNORE INTO assessment_attempts(application_id,slug,batch,day,answers,correct,total,score_percent,submitted_at,status,violations) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
   .bind(applicationId,app.slug,app.batch,day,JSON.stringify(answers),correct,total,percent,Date.now(),status,session.violations),
  d.prepare("INSERT INTO student_notifications(id,student_id,kind,title,body,href,created_at) SELECT ?,?,?,?,?,?,? WHERE changes()>0 AND ?<>''")
   .bind(crypto.randomUUID(),studentId,"assessment","Day "+day+" test submitted","You scored "+correct+"/"+total+" ("+percent+"%)."+why,"/student?view=courses&course="+applicationId,Date.now(),studentId),
  d.prepare("DELETE FROM assessment_sessions WHERE application_id=? AND day=?").bind(applicationId,day),
 ]);
 if(!r.meta.changes)return "already" as const;
 return "submitted" as const;
}
// Starts the timed session (or resumes the running one). Expired sessions are graded from their last saved answers.
export async function startSession(studentId:string,application:{id:string;slug:string;batch:string},day:number,now=Date.now()){
 const test=await getAssessment(application.slug,application.batch,day);
 if(!test||test.questions.length===0)return {state:"none" as const};
 if((await getAttempts(application.id)).some(a=>a.day===day))return {state:"already" as const};
 let session=await getSession(application.id,day);
 if(session&&session.deadline+GRACE_MS<now){await finalizeSession(studentId,application.id,day,"expired");return {state:"already" as const};}
 if(!session){
  await db().prepare("INSERT OR IGNORE INTO assessment_sessions(application_id,day,started_at,deadline,answers,violations,log) VALUES(?,?,?,?,'[]',0,'[]')").bind(application.id,day,now,now+test.duration_minutes*60e3).run();
  session=await getSession(application.id,day);
 }
 if(!session)return {state:"none" as const};
 return {state:"started" as const,session,test};
}
const cleanAnswers=(v:unknown,n:number)=>Array.isArray(v)?Array.from({length:n},(_,i)=>Number.isInteger(v[i])&&v[i]>=0&&v[i]<20?(v[i] as number):-1):[];
// Saves answers and records a proctoring event. Returns the violation count and whether the test was ended.
export async function recordEvent(studentId:string,application:{id:string;slug:string;batch:string},day:number,kind:string,answers:unknown,now=Date.now()){
 const session=await getSession(application.id,day),test=await getAssessment(application.slug,application.batch,day);
 if(!session||!test)return {violations:0,ended:true};
 const saved=cleanAnswers(answers,test.questions.length),counts=kind!=="save";
 const violations=session.violations+(counts?1:0);
 const log=((await db().prepare("SELECT log FROM assessment_sessions WHERE application_id=? AND day=?").bind(application.id,day).first<{log:string}>())?.log??"[]");
 const entries=safeLog(log);if(counts&&entries.length<60)entries.push({t:now,k:kind.slice(0,40)});
 await db().prepare("UPDATE assessment_sessions SET answers=?,violations=?,log=? WHERE application_id=? AND day=?").bind(JSON.stringify(saved.length?saved:session.answers),violations,JSON.stringify(entries),application.id,day).run();
 if(violations>=MAX_VIOLATIONS){await finalizeSession(studentId,application.id,day,"terminated");return {violations,ended:true};}
 if(session.deadline+GRACE_MS<now){await finalizeSession(studentId,application.id,day,"expired");return {violations,ended:true};}
 return {violations,ended:false};
}
function safeLog(s:string){try{const v=JSON.parse(s);return Array.isArray(v)?v as {t:number;k:string}[]:[];}catch{return [];}}
export async function submitSession(studentId:string,application:{id:string;slug:string;batch:string},day:number,answers:unknown,now=Date.now()){
 const test=await getAssessment(application.slug,application.batch,day),session=await getSession(application.id,day);
 if(!test||!session)return "none" as const;
 const saved=cleanAnswers(answers,test.questions.length);
 await db().prepare("UPDATE assessment_sessions SET answers=? WHERE application_id=? AND day=?").bind(JSON.stringify(saved),application.id,day).run();
 return finalizeSession(studentId,application.id,day,session.deadline+GRACE_MS<now?"expired":"submitted");
}
export async function resetAttempt(applicationId:string,day:number){
 const d=db(),a=await d.prepare("DELETE FROM assessment_attempts WHERE application_id=? AND day=?").bind(applicationId,day).run();
 await d.prepare("DELETE FROM assessment_sessions WHERE application_id=? AND day=?").bind(applicationId,day).run();
 return a.meta.changes>0;
}

export function performance(tests:Assessment[],attempts:Attempt[]){
 const rows=tests.map(t=>{const a=attempts.find(x=>x.day===t.day);return {day:t.day,title:t.title,pass:t.pass_percent,score:a?.score_percent??null,correct:a?.correct??null,total:t.questions.length,passed:a?a.score_percent>=t.pass_percent:null};});
 const done=rows.filter(r=>r.score!==null);
 return {rows,taken:done.length,available:tests.length,average:done.length?Math.round(done.reduce((s,r)=>s+(r.score??0),0)/done.length):null,passed:done.filter(r=>r.passed).length};
}
// Batch-level view for faculty and admin.
export async function batchPerformance(slug:string,batch:string){
 const rows=(await db().prepare("SELECT day,COUNT(*) AS n,ROUND(AVG(score_percent)) AS avg,SUM(CASE WHEN violations>0 THEN 1 ELSE 0 END) AS flagged FROM assessment_attempts WHERE slug=? AND batch=? GROUP BY day").bind(slug,batch).all<{day:number;n:number;avg:number;flagged:number}>()).results;
 return new Map(rows.map(r=>[r.day,{submitted:r.n,average:r.avg,flagged:r.flagged}]));
}
export async function batchStudents(slug:string,batch:string){
 return (await db().prepare("SELECT a.id,a.name AS full_name,a.email,COUNT(t.day) AS taken,ROUND(AVG(t.score_percent)) AS avg,COALESCE(SUM(t.violations),0) AS violations FROM applications a LEFT JOIN assessment_attempts t ON t.application_id=a.id WHERE a.slug=? AND a.batch=? AND a.review_state='accepted' AND a.class_access=1 GROUP BY a.id ORDER BY a.name").bind(slug,batch).all<{id:string;full_name:string;email:string;taken:number;avg:number|null;violations:number}>()).results;
}
