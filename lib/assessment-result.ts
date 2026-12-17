import {MAX_COURSE_DAYS} from "@/lib/course-days";
import {db,lookup} from "./enrollment";
import {studentApplications,type Identity} from "./portals";
import {getAssessments,getAttempts,getSession,type Assessment,type Attempt} from "./assessments";
import {learningFor,type Learning} from "./admin-controls";
import {certificateLifecycleFor,type CertLife} from "./academic-extensions";
import {flagEnabled} from "./feature-flags";
import {batchCode,courseIdFor} from "./ids";
import {publicCourseTitle} from "./programme";

export type ParsedAttemptParam={applicationId:string;day:number|null};

const APP_ID_RE=/^[A-Za-z0-9_-]{4,80}$/;

/**
 * Parses ?attempt=... into an applicationId and optional day (1..5).
 * Accepts:
 *  - "<applicationId>:<day>"
 *  - "<applicationId>/<day>"
 *  - "<applicationId>~<day>"
 *  - "<applicationId>-day-<day>"
 *  - "<applicationId>" (selects latest attempt for that application)
 */
export function parseAttemptParam(raw:string|undefined):ParsedAttemptParam|null{
 const s=(raw??"").trim();
 if(!s||s.length>100)return null;
 const sep=/^([A-Za-z0-9_-]{4,80})(?:[:/~]|-day-)([1-5])$/.exec(s);
 if(sep)return {applicationId:sep[1],day:Number(sep[2])};
 if(APP_ID_RE.test(s))return {applicationId:s,day:null};
 return null;
}

export function formatAttemptKey(applicationId:string,day:number){
 return `${applicationId}:${day}`;
}

export function formatDurationSeconds(seconds:number){
 const clamped=Math.max(0,Math.round(seconds));
 const h=Math.floor(clamped/3600);
 const m=Math.floor((clamped%3600)/60);
 const s=clamped%60;
 if(h>0)return `${h}h ${m}m ${s}s`;
 if(m>0)return s>0?`${m}m ${s}s`:`${m}m`;
 return `${s}s`;
}

export function formatSubmittedAt(ms:number){
 if(!Number.isFinite(ms)||ms<=0)return "Not recorded";
 try{
  return new Intl.DateTimeFormat("en-IN",{
   timeZone:"Asia/Kolkata",
   day:"numeric",
   month:"short",
   year:"numeric",
   hour:"numeric",
   minute:"2-digit",
  }).format(new Date(ms))+" IST";
 }catch{
  return new Date(ms).toISOString().slice(0,16).replace("T"," ")+" UTC";
 }
}

export function parseAttendance(raw:string|undefined):number[]{
 if(!raw)return [];
 try{
  const parsed=JSON.parse(raw);
  if(!Array.isArray(parsed))return [];
  return parsed.map(Number).filter(n=>Number.isInteger(n)&&n>=1&&n<=MAX_COURSE_DAYS);
 }catch{
  return [];
 }
}

export type CertificateSummary={
 status:"issued"|"held"|"eligible"|"not_eligible"|"pending";
 label:string;
 detail:string;
 certificateId:string|null;
 issuedAt:string|null;
 href:string|null;
};

export function summarizeCertificate(learning:Learning|null,certLife:CertLife|null):CertificateSummary{
 if(learning?.certificate_id){
  if(certLife?.state==="held"){
   return {
    status:"held",
    label:"On hold",
    detail:certLife.reason||"Certificate is currently on hold pending administrative review.",
    certificateId:learning.certificate_id,
    issuedAt:learning.issued_at,
    href:"/certificate?id="+encodeURIComponent(learning.certificate_id),
   };
  }
  return {
   status:"issued",
   label:"Issued",
   detail:learning.issued_at?`Issued on ${learning.issued_at.slice(0,10)} · ${learning.certificate_id}`:learning.certificate_id,
   certificateId:learning.certificate_id,
   issuedAt:learning.issued_at,
   href:"/certificate?id="+encodeURIComponent(learning.certificate_id),
  };
 }
 if(learning?.result==="passed"){
  return {
   status:"eligible",
   label:"Pending issue",
   detail:"Course result is recorded as passed. Your certificate will appear here once issued.",
   certificateId:null,
   issuedAt:null,
   href:null,
  };
 }
 if(learning?.result==="not_passed"){
  return {
   status:"not_eligible",
   label:"Not eligible",
   detail:"Course result is recorded as not passed.",
   certificateId:null,
   issuedAt:null,
   href:null,
  };
 }
 return {
  status:"pending",
  label:"Not yet issued",
  detail:"Certificates are issued after course attendance and assessment records are finalised.",
  certificateId:null,
  issuedAt:null,
  href:null,
 };
}

export type DayRow={
 day:number;
 title:string|null;
 attendance:"Present"|"Absent"|"—";
 testStatus:"Done"|"Not taken"|"No test";
 scorePercent:number|null;
 correct:number|null;
 total:number|null;
 passPercent:number|null;
 passed:boolean|null;
 isCurrent:boolean;
 href:string|null;
};

export type NextStep={
 label:string;
 href:string;
 description:string;
};

export type AssessmentResultData={
 applicationId:string;
 slug:string;
 batch:string;
 courseTitle:string;
 courseCode:string;
 batchCode:string;
 attempt:Attempt;
 test:Assessment|null;
 passPercent:number;
 passed:boolean;
 timeTakenLabel:string;
 submittedAtLabel:string;
 dayRows:DayRow[];
 attendedDays:number[];
 hasLearningRecord:boolean;
 learningResult:string;
 testsPassedCount:number;
 testsAvailableCount:number;
 certificate:CertificateSummary;
 nextStep:NextStep;
 marksDisputeEnabled:boolean;
 courseHref:string;
 assessmentHref:string;
};

export type AssessmentResultLookup=
 | {kind:"ok";data:AssessmentResultData}
 | {kind:"empty"}
 | {kind:"not_found"};

type OwnedApp=Awaited<ReturnType<typeof studentApplications>>[number];

async function latestAttemptForApps(apps:OwnedApp[]):Promise<{app:OwnedApp;attempt:Attempt}|null>{
 if(!apps.length)return null;
 const placeholders=apps.map(()=>"?").join(",");
 const row=await db().prepare(
  `SELECT application_id,day,answers,correct,total,score_percent,submitted_at,status,violations
   FROM assessment_attempts
   WHERE application_id IN (${placeholders})
   ORDER BY submitted_at DESC,day DESC
   LIMIT 1`
 ).bind(...apps.map(a=>a.id)).first<Omit<Attempt,"answers">&{answers:string}>();
 if(!row)return null;
 const app=apps.find(a=>a.id===row.application_id);
 if(!app)return null;
 let answers:number[]=[];
 try{const v=JSON.parse(row.answers);answers=Array.isArray(v)?v.map(Number):[];}catch{answers=[];}
 return {app,attempt:{...row,answers}};
}

export async function loadStudentAssessmentResult(
 user:Identity,
 params:{attempt?:string;course?:string;day?:string},
):Promise<AssessmentResultLookup>{
 const apps=await studentApplications(user);
 const explicitAttempt=typeof params.attempt==="string"&&params.attempt.trim().length>0;
 const explicitCourse=typeof params.course==="string"&&params.course.trim().length>0;

 let targetApp:OwnedApp|null=null;
 let targetAttempt:Attempt|null=null;

 if(explicitAttempt){
  const parsed=parseAttemptParam(params.attempt);
  if(!parsed)return {kind:"not_found"};
  targetApp=apps.find(a=>a.id===parsed.applicationId)??null;
  if(!targetApp)return {kind:"not_found"};
  const attempts=await getAttempts(targetApp.id);
  if(parsed.day!==null){
   targetAttempt=attempts.find(a=>a.day===parsed.day)??null;
  }else{
   targetAttempt=[...attempts].sort((a,b)=>(b.submitted_at-a.submitted_at)||(b.day-a.day))[0]??null;
  }
  if(!targetAttempt)return {kind:"not_found"};
 }else if(explicitCourse){
  if(!APP_ID_RE.test(params.course!.trim()))return {kind:"not_found"};
  targetApp=apps.find(a=>a.id===params.course!.trim())??null;
  if(!targetApp)return {kind:"not_found"};
  const attempts=await getAttempts(targetApp.id);
  const dayNum=params.day?Number(params.day):null;
  if(dayNum!==null&&(!Number.isInteger(dayNum)||dayNum<1||dayNum>5))return {kind:"not_found"};
  if(dayNum!==null){
   targetAttempt=attempts.find(a=>a.day===dayNum)??null;
  }else{
   targetAttempt=[...attempts].sort((a,b)=>(b.submitted_at-a.submitted_at)||(b.day-a.day))[0]??null;
  }
  if(!targetAttempt)return {kind:"not_found"};
 }else{
  const latest=await latestAttemptForApps(apps);
  if(!latest)return {kind:"empty"};
  targetApp=latest.app;
  targetAttempt=latest.attempt;
 }

 const [tests,allAttempts,session,course,learningRows,marksDisputeEnabled]=await Promise.all([
  getAssessments(targetApp.slug,targetApp.batch),
  getAttempts(targetApp.id),
  getSession(targetApp.id,targetAttempt.day),
  lookup(targetApp.slug),
  learningFor([targetApp.id]),
  flagEnabled(db(),"marks_dispute"),
 ]);

 const test=tests.find(t=>t.day===targetAttempt.day)??null;
 const learning=learningRows[0]??null;
 const certLife=learning?.certificate_id?await certificateLifecycleFor(learning.certificate_id):null;
 const title=course?publicCourseTitle(course):targetApp.slug;
 const rawTitle=course?.title??targetApp.slug;
 const [courseCode,batchInfo]=await Promise.all([
  courseIdFor(targetApp.slug,rawTitle),
  batchCode(targetApp.slug,targetApp.batch,rawTitle),
 ]);

 const passPercent=test?.pass_percent??50;
 const passed=targetAttempt.score_percent>=passPercent;

 let timeTakenLabel="Not recorded";
 if(session&&session.started_at>0&&targetAttempt.submitted_at>=session.started_at){
  timeTakenLabel=formatDurationSeconds((targetAttempt.submitted_at-session.started_at)/1000);
 }else if(targetAttempt.status==="expired"&&test?.duration_minutes){
  timeTakenLabel=`${test.duration_minutes} min (time limit reached)`;
 }else if(test?.duration_minutes){
  timeTakenLabel=`Not recorded (${test.duration_minutes} min limit)`;
 }

 const attendedDays=parseAttendance(learning?.attendance);
 const attendedSet=new Set(attendedDays);
 const hasLearningRecord=!!learning;
 const daysSet=new Set<number>([1,2,3,4,5,...tests.map(t=>t.day),...allAttempts.map(a=>a.day)]);
 const sortedDays=[...daysSet].sort((a,b)=>a-b);

 const dayRows:DayRow[]=sortedDays.map(day=>{
  const t=tests.find(x=>x.day===day)??null;
  const a=allAttempts.find(x=>x.day===day)??null;
  const att:DayRow["attendance"]=hasLearningRecord?(attendedSet.has(day)?"Present":"Absent"):"—";
  const testStatus:DayRow["testStatus"]=a?"Done":t?"Not taken":"No test";
  const pp=t?.pass_percent??(a?50:null);
  return {
   day,
   title:t?.title??null,
   attendance:att,
   testStatus,
   scorePercent:a?.score_percent??null,
   correct:a?.correct??null,
   total:a?.total??(t?.questions.length??null),
   passPercent:pp,
   passed:a&&pp!==null?a.score_percent>=pp:null,
   isCurrent:day===targetAttempt.day,
   href:a?"/student/assessment/result?attempt="+encodeURIComponent(formatAttemptKey(targetApp.id,day)):null,
  };
 });

 const testsPassedCount=tests.filter(t=>{
  const a=allAttempts.find(x=>x.day===t.day);
  return !!a&&a.score_percent>=t.pass_percent;
 }).length;

 const certificate=summarizeCertificate(learning,certLife);
 const courseHref="/student?view=courses&course="+encodeURIComponent(targetApp.id);
 const assessmentHref="/student/assessment?course="+encodeURIComponent(targetApp.id)+"&day="+targetAttempt.day;
 const nextPendingTest=tests.find(t=>!allAttempts.some(a=>a.day===t.day))??null;

 let nextStep:NextStep;
 if(certificate.status==="issued"&&certificate.href){
  nextStep={
   label:"View / print certificate",
   href:certificate.href,
   description:"Your course completion certificate is ready to view or print.",
  };
 }else if(nextPendingTest){
  nextStep={
   label:`Go to Day ${nextPendingTest.day} test`,
   href:"/student/assessment?course="+encodeURIComponent(targetApp.id)+"&day="+nextPendingTest.day,
   description:`Continue with ${nextPendingTest.title} once its class finishes.`,
  };
 }else{
  nextStep={
   label:"Back to course overview",
   href:courseHref,
   description:"View your classes, attendance, and certificate progress.",
  };
 }

 return {
  kind:"ok",
  data:{
   applicationId:targetApp.id,
   slug:targetApp.slug,
   batch:targetApp.batch,
   courseTitle:title,
   courseCode,
   batchCode:batchInfo.code,
   attempt:targetAttempt,
   test,
   passPercent,
   passed,
   timeTakenLabel,
   submittedAtLabel:formatSubmittedAt(targetAttempt.submitted_at),
   dayRows,
   attendedDays,
   hasLearningRecord,
   learningResult:learning?.result??"pending",
   testsPassedCount,
   testsAvailableCount:tests.length,
   certificate,
   nextStep,
   marksDisputeEnabled,
   courseHref,
   assessmentHref,
  },
 };
}
