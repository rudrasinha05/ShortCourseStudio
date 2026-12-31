import {MAX_COURSE_DAYS} from "@/lib/course-days";
// Swarm 2 academic extras. Every entry point here is checked against a feature flag by the caller (default OFF).
import {db,isPortalAdmin} from "./enrollment";
import {flagEnabled,type FlagName} from "./feature-flags";
import {requestIdentity,studentApplications,facultyFor,type Faculty} from "./portals";
import {facultyIdentity} from "./faculty-auth";
import {staffRole} from "./staff";
import {portalRoleHeader} from "./portal-session";
import {studentAccountId} from "./onboarding";
import {notify} from "./student-notifications";
import {nextCertificateNumber,certificatePattern} from "./ids";
import {approvedFormOrigin} from "./same-origin-form";
import {getAssessment,type Question} from "./assessments";

const iso=()=>new Date().toISOString();
const uid=()=>crypto.randomUUID();
const clip=(v:string,max:number)=>v.replace(/\s+/g," ").trim().slice(0,max);
const refOk=(v:string)=>/^[A-Za-z0-9_-]{4,80}$/.test(v);
export const flagOn=(name:FlagName)=>flagEnabled(db(),name);

// ---------- who is acting ----------
export type Desk={kind:"admin"|"staff"|"faculty";actor:string;faculty?:Faculty;wide:boolean};
// Admin and academic staff see every batch. Faculty see only their assigned batches.
export async function deskFor(h:Pick<Headers,"get">,kind:Desk["kind"]):Promise<Desk|null>{
 if(kind==="admin"){return isPortalAdmin(h)?{kind,actor:h.get("oai-authenticated-user-email")?.toLowerCase()||"admin",wide:true}:null;}
 if(kind==="staff"){
  if(h.get(portalRoleHeader)!=="staff")return null;
  return await staffRole(h)==="academic"?{kind,actor:h.get("oai-authenticated-user-email")?.toLowerCase()||"staff",wide:true}:null;
 }
 const user=await facultyIdentity(h);if(!user)return null;
 const faculty=await facultyFor(user);
 return faculty?{kind,actor:"faculty:"+faculty.email,faculty,wide:false}:null;
}
export async function canManage(desk:Desk,slug:string,batch:string){
 if(desk.wide)return true;
 if(!desk.faculty)return false;
 return !!await db().prepare("SELECT 1 AS ok FROM faculty_assignments WHERE slug=? AND batch=? AND faculty_id=?").bind(slug,batch,desk.faculty.id).first();
}
// Fragment used to limit lists to a desk's batches (aliased table `a` has slug,batch).
const scope=(desk:Desk,alias="a")=>desk.wide?{sql:"1=1",args:[] as string[]}:{sql:"EXISTS(SELECT 1 FROM faculty_assignments fa WHERE fa.slug="+alias+".slug AND fa.batch="+alias+".batch AND fa.faculty_id=?)",args:[desk.faculty?.id??""]};
export const sameOrigin=approvedFormOrigin;

// A signed-in student who owns the application. Returns null for any other student.
export async function studentOwns(req:Request,applicationId:string){
 const h=req.headers;
 if(h.get(portalRoleHeader)!=="student")return null;
 const user=requestIdentity(h);if(!user||!refOk(applicationId))return null;
 const app=(await studentApplications(user)).find(r=>r.id===applicationId);
 return app?{user,app,studentId:studentAccountId(user.id)||user.id}:null;
}
async function studentIdOf(applicationId:string){
 const r=await db().prepare("SELECT student_user_id FROM applications WHERE id=?").bind(applicationId).first<{student_user_id:string|null}>();
 return r?.student_user_id?(studentAccountId(r.student_user_id)||r.student_user_id):"";
}
const attemptOf=(applicationId:string,day:number)=>db().prepare("SELECT slug,batch,day,correct,total,score_percent,violations,status FROM assessment_attempts WHERE application_id=? AND day=?").bind(applicationId,day).first<{slug:string;batch:string;day:number;correct:number;total:number;score_percent:number;violations:number;status:string}>();
const validDay=(n:number)=>Number.isInteger(n)&&n>=1&&n<=MAX_COURSE_DAYS;

// ---------- a) marks questions ----------
export type Dispute={id:string;application_id:string;slug:string;batch:string;day:number;question_index:number|null;student_note:string;status:string;resolution_note:string;created_at:string;name?:string};
export async function raiseDispute(applicationId:string,day:number,questionText:string,noteText:string){
 const note=clip(noteText,1000);
 if(!validDay(day)||note.length<5)return "invalid" as const;
 const attempt=await attemptOf(applicationId,day);if(!attempt)return "no-result" as const;
 const test=await getAssessment(attempt.slug,attempt.batch,day);
 const qn=questionText===""?null:Number(questionText)-1;
 if(qn!==null&&(!Number.isInteger(qn)||qn<0||!test||qn>=test.questions.length))return "invalid" as const;
 const d=db(),now=iso();
 const r=await d.prepare("INSERT INTO marks_disputes(id,application_id,slug,batch,day,question_index,student_note,status,created_at,updated_at) SELECT ?,?,?,?,?,?,?,'open',?,? WHERE NOT EXISTS(SELECT 1 FROM marks_disputes WHERE application_id=? AND day=? AND status='open' AND COALESCE(question_index,-1)=?)")
  .bind(uid(),applicationId,attempt.slug,attempt.batch,day,qn,note,now,now,applicationId,day,qn??-1).run();
 return r.meta.changes?"saved" as const:"exists" as const;
}
export async function resolveDispute(desk:Desk,id:string,decision:string,noteText:string){
 const note=clip(noteText,1000);
 if(!refOk(id)||!["resolved","rejected"].includes(decision)||note.length<3)return "invalid" as const;
 const d=db(),row=await d.prepare("SELECT application_id,slug,batch,day,status FROM marks_disputes WHERE id=?").bind(id).first<{application_id:string;slug:string;batch:string;day:number;status:string}>();
 if(!row||!await canManage(desk,row.slug,row.batch))return "denied" as const;
 const now=iso();
 const r=await d.prepare("UPDATE marks_disputes SET status=?,resolution_note=?,resolved_by=?,updated_at=? WHERE id=? AND status='open'").bind(decision,note,desk.actor,now,id).run();
 if(!r.meta.changes)return "already" as const;
 await d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) VALUES(?,?,?,?,?,?)").bind(desk.actor,"resolve marks dispute",row.application_id+"/day"+row.day+"/"+id,now,"open",decision).run();
 const sid=await studentIdOf(row.application_id);
 if(sid)await notify(sid,"assessment","Your marks question was answered","Day "+row.day+" test: "+(decision==="resolved"?"resolved. ":"reviewed. ")+note,"/student/assessment?course="+row.application_id+"&day="+row.day);
 return "saved" as const;
}
export async function listDisputes(desk:Desk,status="open"):Promise<Dispute[]>{
 const s=scope(desk,"m");
 return (await db().prepare("SELECT m.id,m.application_id,m.slug,m.batch,m.day,m.question_index,m.student_note,m.status,m.resolution_note,m.created_at,a.name FROM marks_disputes m JOIN applications a ON a.id=m.application_id WHERE m.status=? AND "+s.sql+" ORDER BY m.created_at DESC LIMIT 50").bind(status,...s.args).all<Dispute>()).results;
}
export async function studentDisputes(applicationId:string,day:number){
 return (await db().prepare("SELECT id,question_index,student_note,status,resolution_note,created_at FROM marks_disputes WHERE application_id=? AND day=? ORDER BY created_at DESC LIMIT 10").bind(applicationId,day).all<{id:string;question_index:number|null;student_note:string;status:string;resolution_note:string;created_at:string}>()).results;
}

// ---------- b) void or re-score a question ----------
type VQ=Question&{void?:boolean};
export function scoreWith(questions:VQ[],answers:number[]){
 const live=questions.filter(q=>!q.void),correct=questions.filter((q,i)=>!q.void&&answers[i]===q.answer).length,total=live.length;
 return {correct,total,percent:total?Math.round(correct*100/total):0};
}
// Admin and academic staff only. Never deletes an attempt. Writes one adjustment row and one audit row.
export async function adjustQuestion(desk:Desk,slug:string,batch:string,day:number,qText:string,action:string,newAnswerText:string,reasonText:string){
 if(!desk.wide)return "denied" as const;
 const reason=clip(reasonText,500),qi=Number(qText)-1;
 if(!validDay(day)||reason.length<5||!["void","rescore"].includes(action)||!Number.isInteger(qi)||qi<0)return "invalid" as const;
 const d=db(),row=await d.prepare("SELECT questions FROM assessments WHERE slug=? AND batch=? AND day=?").bind(slug,batch,day).first<{questions:string}>();
 if(!row)return "invalid" as const;
 let qs:VQ[];try{qs=JSON.parse(row.questions) as VQ[];}catch{return "invalid" as const;}
 const q=qs[qi];if(!q)return "invalid" as const;
 const before=JSON.stringify(q.void?{void:true}:{answer:q.answer});
 const nextAnswer=action==="rescore"?Number(newAnswerText):q.answer;
 if(action==="void"){
  if(q.void)return "already" as const;
  if(qs.filter(x=>!x.void).length<2)return "invalid" as const;
 }else{
  if(q.void||!Number.isInteger(nextAnswer)||nextAnswer<0||nextAnswer>=q.options.length)return "invalid" as const;
  if(nextAnswer===q.answer)return "already" as const;
 }
 const updated=qs.map((x,i)=>i!==qi?x:action==="void"?{...x,void:true}:{...x,answer:nextAnswer});
 const g=await d.prepare("UPDATE assessments SET questions=?,updated_at=? WHERE slug=? AND batch=? AND day=? AND questions=?").bind(JSON.stringify(updated),Date.now(),slug,batch,day,row.questions).run();
 if(!g.meta.changes)return "already" as const;
 const attempts=(await d.prepare("SELECT application_id,answers,correct,total,score_percent FROM assessment_attempts WHERE slug=? AND batch=? AND day=?").bind(slug,batch,day).all<{application_id:string;answers:string;correct:number;total:number;score_percent:number}>()).results;
 const changed:{id:string;correct:number;total:number;percent:number}[]=[];
 for(const a of attempts){
  let ans:number[]=[];try{const v=JSON.parse(a.answers);ans=Array.isArray(v)?v.map(Number):[];}catch{ans=[];}
  const s=scoreWith(updated,ans);
  if(s.correct!==a.correct||s.total!==a.total||s.percent!==a.score_percent)changed.push({id:a.application_id,correct:s.correct,total:s.total,percent:s.percent});
 }
 const now=iso(),target=slug+"/"+batch+"/day"+day+"/q"+(qi+1);
 await d.batch([
  ...changed.map(c=>d.prepare("UPDATE assessment_attempts SET correct=?,total=?,score_percent=? WHERE application_id=? AND day=?").bind(c.correct,c.total,c.percent,c.id,day)),
  d.prepare("INSERT INTO assessment_question_adjustments(id,slug,batch,day,question_index,action,previous_answer,new_answer,reason,affected_attempts,actor,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").bind(uid(),slug,batch,day,qi,action,String(q.answer),action==="void"?"void":String(nextAnswer),reason,changed.length,desk.actor,now),
  d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) VALUES(?,?,?,?,?,?)").bind(desk.actor,action==="void"?"void test question":"re-score test question",target,now,before,JSON.stringify(action==="void"?{void:true}:{answer:nextAnswer})),
 ]);
 // Notices for every changed attempt: owners are looked up 90 at a time and the notices are written in D1 batches of 40,
 // instead of two sequential queries per student (a 500-student batch used to be ~1,000 queries after the re-score).
 const owners=new Map<string,string>();
 for(let i=0;i<changed.length;i+=90){
  const ids=changed.slice(i,i+90).map(c=>c.id);
  const rows=(await d.prepare("SELECT id,student_user_id FROM applications WHERE id IN ("+ids.map(()=>"?").join(",")+")").bind(...ids).all<{id:string;student_user_id:string|null}>()).results;
  for(const r of rows)if(r.student_user_id)owners.set(r.id,studentAccountId(r.student_user_id)||r.student_user_id);
 }
 const notices=changed.filter(c=>owners.has(c.id));
 for(let i=0;i<notices.length;i+=40)await d.batch(notices.slice(i,i+40).map(c=>d.prepare("INSERT INTO student_notifications(id,student_id,kind,title,body,href,created_at) VALUES(?,?,?,?,?,?,?)")
  .bind(crypto.randomUUID(),owners.get(c.id) as string,"assessment",("Day "+day+" test score updated").slice(0,140),("One question was "+(action==="void"?"removed":"re-scored")+". Your score is now "+c.correct+"/"+c.total+" ("+c.percent+"%).").slice(0,400),("/student/assessment?course="+c.id+"&day="+day).slice(0,300),Date.now())));
 return {affected:changed.length} as const;
}
export async function listAdjustments(desk:Desk){
 if(!desk.wide)return [];
 return (await db().prepare("SELECT slug,batch,day,question_index,action,new_answer,reason,affected_attempts,actor,created_at FROM assessment_question_adjustments ORDER BY created_at DESC LIMIT 20").all<{slug:string;batch:string;day:number;question_index:number;action:string;new_answer:string|null;reason:string;affected_attempts:number;actor:string;created_at:string}>()).results;
}

// ---------- c) make-up and extension requests ----------
export type Makeup={id:string;application_id:string;kind:string;day:number|null;reason:string;requested_until:string;status:string;decision_note:string;created_at:string;name?:string;slug?:string;batch?:string};
export async function requestMakeup(applicationId:string,kind:string,dayText:string,reasonText:string,untilText:string){
 const reason=clip(reasonText,800),day=dayText===""?null:Number(dayText),until=untilText.trim();
 if(!["makeup","extension"].includes(kind)||reason.length<5||(day!==null&&!validDay(day))||(until!==""&&!/^\d{4}-\d{2}-\d{2}$/.test(until)))return "invalid" as const;
 const now=iso();
 const r=await db().prepare("INSERT INTO makeup_requests(id,application_id,kind,day,reason,requested_until,status,created_at,updated_at) SELECT ?,?,?,?,?,?,'pending',?,? WHERE NOT EXISTS(SELECT 1 FROM makeup_requests WHERE application_id=? AND kind=? AND COALESCE(day,0)=? AND status='pending')")
  .bind(uid(),applicationId,kind,day,reason,until,now,now,applicationId,kind,day??0).run();
 return r.meta.changes?"saved" as const:"exists" as const;
}
export async function decideMakeup(desk:Desk,id:string,decision:string,noteText:string){
 const note=clip(noteText,800);
 if(!refOk(id)||!["approved","rejected"].includes(decision)||note.length<3)return "invalid" as const;
 const d=db(),row=await d.prepare("SELECT m.application_id,m.kind,m.day,a.slug,a.batch FROM makeup_requests m JOIN applications a ON a.id=m.application_id WHERE m.id=?").bind(id).first<{application_id:string;kind:string;day:number|null;slug:string;batch:string}>();
 if(!row||!await canManage(desk,row.slug,row.batch))return "denied" as const;
 const now=iso();
 const r=await d.prepare("UPDATE makeup_requests SET status=?,decision_note=?,decided_by=?,updated_at=? WHERE id=? AND status='pending'").bind(decision,note,desk.actor,now,id).run();
 if(!r.meta.changes)return "already" as const;
 await d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) VALUES(?,?,?,?,?,?)").bind(desk.actor,"decide "+row.kind+" request",row.application_id+"/"+id,now,"pending",decision).run();
 const sid=await studentIdOf(row.application_id);
 if(sid)await notify(sid,"assessment","Your "+(row.kind==="makeup"?"make-up":"extension")+" request was "+decision,note,"/student?view=courses&course="+row.application_id);
 return "saved" as const;
}
export async function listMakeups(desk:Desk,status="pending"):Promise<Makeup[]>{
 const s=scope(desk,"a");
 return (await db().prepare("SELECT m.id,m.application_id,m.kind,m.day,m.reason,m.requested_until,m.status,m.decision_note,m.created_at,a.name,a.slug,a.batch FROM makeup_requests m JOIN applications a ON a.id=m.application_id WHERE m.status=? AND "+s.sql+" ORDER BY m.created_at DESC LIMIT 50").bind(status,...s.args).all<Makeup>()).results;
}
export async function studentMakeups(applicationId:string){
 return (await db().prepare("SELECT id,kind,day,status,decision_note,created_at FROM makeup_requests WHERE application_id=? ORDER BY created_at DESC LIMIT 10").bind(applicationId).all<{id:string;kind:string;day:number|null;status:string;decision_note:string;created_at:string}>()).results;
}

// ---------- d) proctoring flag review ----------
export type FlagReview={id:string;application_id:string;slug:string;batch:string;day:number;flag_summary:string;status:string;student_reply:string;reviewer_note:string;name?:string};
export async function flaggedAttempts(desk:Desk){
 const s=scope(desk,"t");
 return (await db().prepare("SELECT t.application_id,t.slug,t.batch,t.day,t.violations,t.status,a.name FROM assessment_attempts t JOIN applications a ON a.id=t.application_id WHERE (t.violations>0 OR t.status IN ('terminated','expired')) AND "+s.sql+" AND NOT EXISTS(SELECT 1 FROM proctoring_flag_reviews r WHERE r.application_id=t.application_id AND r.day=t.day) ORDER BY t.submitted_at DESC LIMIT 50").bind(...s.args).all<{application_id:string;slug:string;batch:string;day:number;violations:number;status:string;name:string}>()).results;
}
export async function openFlagReview(desk:Desk,applicationId:string,day:number){
 if(!refOk(applicationId)||!validDay(day))return "invalid" as const;
 const a=await attemptOf(applicationId,day);
 if(!a||!await canManage(desk,a.slug,a.batch))return "denied" as const;
 if(!a.violations&&!["terminated","expired"].includes(a.status))return "invalid" as const;
 const summary=a.violations+" proctoring "+(a.violations===1?"warning":"warnings")+(a.status!=="submitted"?"; test ended as "+a.status:"");
 const now=iso();
 const r=await db().prepare("INSERT INTO proctoring_flag_reviews(id,application_id,slug,batch,day,flag_summary,status,created_at,updated_at) SELECT ?,?,?,?,?,?,'pending',?,? WHERE NOT EXISTS(SELECT 1 FROM proctoring_flag_reviews WHERE application_id=? AND day=?)").bind(uid(),applicationId,a.slug,a.batch,day,summary,now,now,applicationId,day).run();
 if(!r.meta.changes)return "already" as const;
 await db().prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) VALUES(?,?,?,?,?,?)").bind(desk.actor,"open proctoring review",applicationId+"/day"+day,now,null,"pending").run();
 const sid=await studentIdOf(applicationId);
 if(sid)await notify(sid,"assessment","Your Day "+day+" test was flagged for review","You can reply with your side before a decision is made.","/student/assessment?course="+applicationId+"&day="+day);
 return "saved" as const;
}
export async function replyFlagReview(applicationId:string,id:string,replyText:string){
 const reply=clip(replyText,1000);
 if(!refOk(id)||reply.length<3)return "invalid" as const;
 const r=await db().prepare("UPDATE proctoring_flag_reviews SET student_reply=?,status='replied',updated_at=? WHERE id=? AND application_id=? AND status='pending'").bind(reply,iso(),id,applicationId).run();
 return r.meta.changes?"saved" as const:"already" as const;
}
export async function decideFlagReview(desk:Desk,id:string,decision:string,noteText:string){
 const note=clip(noteText,1000);
 if(!refOk(id)||!["cleared","upheld"].includes(decision)||note.length<3)return "invalid" as const;
 const d=db(),row=await d.prepare("SELECT application_id,slug,batch,day,status FROM proctoring_flag_reviews WHERE id=?").bind(id).first<{application_id:string;slug:string;batch:string;day:number;status:string}>();
 if(!row||!await canManage(desk,row.slug,row.batch))return "denied" as const;
 const now=iso();
 const r=await d.prepare("UPDATE proctoring_flag_reviews SET status=?,reviewer_note=?,reviewed_by=?,updated_at=? WHERE id=? AND status IN ('pending','replied')").bind(decision,note,desk.actor,now,id).run();
 if(!r.meta.changes)return "already" as const;
 await d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) VALUES(?,?,?,?,?,?)").bind(desk.actor,"decide proctoring review",row.application_id+"/day"+row.day+"/"+id,now,row.status,decision).run();
 const sid=await studentIdOf(row.application_id);
 if(sid)await notify(sid,"assessment","Your Day "+row.day+" proctoring review is "+decision,note,"/student/assessment?course="+row.application_id+"&day="+row.day);
 return "saved" as const;
}
export async function listFlagReviews(desk:Desk):Promise<FlagReview[]>{
 const s=scope(desk,"r");
 return (await db().prepare("SELECT r.id,r.application_id,r.slug,r.batch,r.day,r.flag_summary,r.status,r.student_reply,r.reviewer_note,a.name FROM proctoring_flag_reviews r JOIN applications a ON a.id=r.application_id WHERE r.status IN ('pending','replied') AND "+s.sql+" ORDER BY r.created_at DESC LIMIT 50").bind(...s.args).all<FlagReview>()).results;
}
export async function studentFlagReviews(applicationId:string,day:number){
 return (await db().prepare("SELECT id,flag_summary,status,student_reply,reviewer_note FROM proctoring_flag_reviews WHERE application_id=? AND day=?").bind(applicationId,day).all<{id:string;flag_summary:string;status:string;student_reply:string;reviewer_note:string}>()).results;
}

// ---------- e) student feedback ----------
// Open once the student has taken every published test or has a recorded course result.
export async function feedbackEligible(applicationId:string,slug:string,batch:string){
 const d=db(),[tests,taken,rec,given]=await Promise.all([
  d.prepare("SELECT COUNT(*) AS n FROM assessments WHERE slug=? AND batch=?").bind(slug,batch).first<{n:number}>(),
  d.prepare("SELECT COUNT(*) AS n FROM assessment_attempts WHERE application_id=?").bind(applicationId).first<{n:number}>(),
  d.prepare("SELECT result FROM learning_records WHERE application_id=?").bind(applicationId).first<{result:string}>(),
  d.prepare("SELECT 1 AS ok FROM course_feedback WHERE application_id=?").bind(applicationId).first(),
 ]);
 const done=((tests?.n??0)>0&&(taken?.n??0)>=(tests?.n??0))||["passed","failed","completed"].includes(rec?.result??"");
 return {eligible:done,given:!!given};
}
export async function submitFeedback(applicationId:string,slug:string,batch:string,ratingText:string,paceText:string,commentText:string){
 const rating=Number(ratingText),pace=paceText===""?0:Number(paceText),comment=clip(commentText,1000);
 if(!Number.isInteger(rating)||rating<1||rating>5||!Number.isInteger(pace)||pace<0||pace>5)return "invalid" as const;
 if(!(await feedbackEligible(applicationId,slug,batch)).eligible)return "locked" as const;
 const r=await db().prepare("INSERT OR IGNORE INTO course_feedback(id,application_id,slug,batch,rating,pace_rating,comment,created_at) VALUES(?,?,?,?,?,?,?,?)").bind(uid(),applicationId,slug,batch,rating,pace,comment,iso()).run();
 return r.meta.changes?"saved" as const:"exists" as const;
}
// Aggregated per batch. No student names or ids leave this function.
export async function feedbackSummary(desk:Desk){
 const s=scope(desk,"f");
 const rows=(await db().prepare("SELECT f.slug,f.batch,COUNT(*) AS n,ROUND(AVG(f.rating),1) AS rating,ROUND(AVG(NULLIF(f.pace_rating,0)),1) AS pace FROM course_feedback f WHERE "+s.sql+" GROUP BY f.slug,f.batch ORDER BY f.slug,f.batch").bind(...s.args).all<{slug:string;batch:string;n:number;rating:number;pace:number|null}>()).results;
 const comments=(await db().prepare("SELECT f.slug,f.batch,f.comment FROM course_feedback f WHERE f.comment<>'' AND "+s.sql+" ORDER BY f.created_at DESC LIMIT 30").bind(...s.args).all<{slug:string;batch:string;comment:string}>()).results;
 return {rows,comments};
}

// ---------- f) certificate lifecycle ----------
export type CertLife={certificate_id:string;state:string;replaced_by_certificate_id:string|null;replaces_certificate_id:string|null;reason:string;updated_at:string};
// Public verify page: null for any certificate with no lifecycle row, so its text never changes.
export async function certificateLifecycleFor(id:string){
 if(!certificatePattern.test(id))return null;
 return await db().prepare("SELECT certificate_id,state,replaced_by_certificate_id,replaces_certificate_id,reason,updated_at FROM certificate_lifecycle WHERE certificate_id=?").bind(id).first<CertLife>();
}
export async function certificateStateAction(desk:Desk,applicationId:string,action:string,reasonText:string,nameText=""){
 if(!desk.wide)return "denied" as const;
 const reason=clip(reasonText,500),name=clip(nameText,120);
 if(!refOk(applicationId)||!["hold","release","correct","reissue"].includes(action)||reason.length<5||(action==="correct"&&name.length<2))return "invalid" as const;
 const d=db(),a=await d.prepare("SELECT a.slug,a.batch,a.name,l.certificate_id,l.issued_name,l.issued_course FROM applications a JOIN learning_records l ON l.application_id=a.id WHERE a.id=? AND l.certificate_id IS NOT NULL").bind(applicationId).first<{slug:string;batch:string;name:string;certificate_id:string;issued_name:string|null;issued_course:string|null}>();
 if(!a)return "no-certificate" as const;
 const cur=await d.prepare("SELECT state,replaces_certificate_id,updated_at FROM certificate_lifecycle WHERE certificate_id=?").bind(a.certificate_id).first<{state:string;replaces_certificate_id:string|null;updated_at:string}>(),state=cur?.state??"active",now=iso();
 const audit=(what:string,prev:string|null,next:string|null)=>d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) VALUES(?,?,?,?,?,?)").bind(desk.actor,what,applicationId,now,prev,next);
 const upsert=(cid:string,st:string,by:string|null,of:string|null)=>d.prepare("INSERT INTO certificate_lifecycle(certificate_id,application_id,state,replaced_by_certificate_id,replaces_certificate_id,reason,actor,updated_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(certificate_id) DO UPDATE SET state=excluded.state,replaced_by_certificate_id=COALESCE(excluded.replaced_by_certificate_id,certificate_lifecycle.replaced_by_certificate_id),replaces_certificate_id=COALESCE(excluded.replaces_certificate_id,certificate_lifecycle.replaces_certificate_id),reason=excluded.reason,actor=excluded.actor,updated_at=excluded.updated_at").bind(cid,applicationId,st,by,of,reason,desk.actor,now);
 if(action==="hold"){
  if(state==="held")return "already" as const;
  await d.batch([upsert(a.certificate_id,"held",null,null),audit("hold certificate",a.certificate_id,"held")]);return "saved" as const;
 }
 if(action==="release"){
  if(state!=="held")return "already" as const;
  await d.batch([upsert(a.certificate_id,"active",null,null),audit("release certificate hold",a.certificate_id,"active")]);return "saved" as const;
 }
 if(action==="correct"){
  if(name===a.issued_name)return "already" as const;
  await d.batch([
   d.prepare("UPDATE learning_records SET issued_name=? WHERE application_id=? AND certificate_id=?").bind(name,applicationId,a.certificate_id),
   upsert(a.certificate_id,state==="held"?"held":"corrected",null,null),
   audit("correct certificate",a.issued_name,name),
  ]);return "saved" as const;
 }
 // reissue: a new number replaces the old one; the old number keeps answering on the verify page.
 // A repeat click within a minute of the last reissue is a double submit and does nothing.
 if(cur?.replaces_certificate_id&&Date.now()-Date.parse(cur.updated_at)<60_000)return "already" as const;
 const title=a.issued_course||a.slug,fresh=await nextCertificateNumber(a.slug,a.batch,title);
 const moved=await d.prepare("UPDATE learning_records SET certificate_id=?,issued_at=? WHERE application_id=? AND certificate_id=?").bind(fresh,now,applicationId,a.certificate_id).run();
 if(!moved.meta.changes)return "already" as const;
 await d.batch([upsert(a.certificate_id,"reissued",fresh,null),upsert(fresh,"active",null,a.certificate_id),audit("reissue certificate",a.certificate_id,fresh)]);
 return "saved" as const;
}
export async function certificateStates(desk:Desk){
 if(!desk.wide)return [];
 return (await db().prepare("SELECT certificate_id,application_id,state,replaced_by_certificate_id,replaces_certificate_id,reason,updated_at FROM certificate_lifecycle ORDER BY updated_at DESC LIMIT 20").all<{certificate_id:string;application_id:string;state:string;replaced_by_certificate_id:string|null;replaces_certificate_id:string|null;reason:string;updated_at:string}>()).results;
}

// ---------- g) device check (advisory only) ----------
export async function logDeviceCheck(studentUserId:string,applicationId:string|null,r:{camera:boolean;mic:boolean;fullscreen:boolean;network:boolean}){
 const d=db(),now=iso(),since=new Date(Date.now()-10_000).toISOString();
 const res=await d.prepare("INSERT INTO device_check_logs(id,student_user_id,application_id,camera_ok,mic_ok,fullscreen_ok,network_ok,checked_at) SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM device_check_logs WHERE student_user_id=? AND checked_at>?)")
  .bind(uid(),studentUserId,applicationId,+r.camera,+r.mic,+r.fullscreen,+r.network,now,studentUserId,since).run();
 return !!res.meta.changes;
}

