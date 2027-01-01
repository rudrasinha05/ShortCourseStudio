import {MAX_COURSE_DAYS} from "@/lib/course-days";
import "@/app/s3-student.css";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {Award,CheckCircle2,Clock,HelpCircle,Lock,XCircle} from "lucide-react";
import {Frame} from "@/app/ui";
import {wishlistStudentIdentity} from "@/lib/wishlist";
import {studentApplications} from "@/lib/portals";
import {hasClassAccess,getClassSessions} from "@/lib/class-sessions";
import {completedDays,sessionState} from "@/lib/class-slides";
import {getAssessment,getAttempts,getSession,finalizeSession,activePenalty,scoreAnswers} from "@/lib/assessments";
import {lookup} from "@/lib/enrollment";
import {batchCode,courseIdFor} from "@/lib/ids";
import {publicCourseTitle} from "@/lib/programme";
import {studentAccountId} from "@/lib/onboarding";
import {ProctoredTest} from "./proctored-test";
import {AcademicExtras} from "./academic-extras";
import {TestNextSteps} from "./next-steps";
export const dynamic="force-dynamic";
export const metadata={title:"Day test",robots:{index:false,follow:false}};

async function finalizeIfExpired(studentId:string,courseId:string,day:number){
 const lapsed=await getSession(courseId,day);
 if(lapsed&&lapsed.deadline+45e3<Date.now())await finalizeSession(studentId,courseId,day,"expired");
}

export default async function Assessment({searchParams}:{searchParams:Promise<{course?:string;day?:string;notice?:string}>}){
 const p=await searchParams,h=await headers(),user=wishlistStudentIdentity(h),day=Number(p.day);
 if(!user)redirect("/login?return_to=%2Fstudent");
 const app=(await studentApplications(user)).find(r=>r.id===p.course&&hasClassAccess(r));
 if(!app||!Number.isInteger(day)||day<1||day>MAX_COURSE_DAYS)redirect("/student?view=courses");
 const back="/student?view=courses&course="+encodeURIComponent(app.id);
 // A session whose time ran out is graded from the last autosave before anything is shown.
 await finalizeIfExpired(studentAccountId(user.id)||user.id,app.id,day);
 const [test,attempts,sessions,done,course]=await Promise.all([getAssessment(app.slug,app.batch,day),getAttempts(app.id),getClassSessions(app.slug,app.batch),completedDays(app.slug,app.batch),lookup(app.slug)]);
 const slot=sessions.find(s=>s.day===day),open=!!slot&&sessionState(slot,done.has(day))==="completed",attempt=attempts.find(a=>a.day===day);
 if(!test)redirect(back);
 const title=course?.title??app.slug;
 const [courseId,batchInfo]=await Promise.all([courseIdFor(app.slug,title),batchCode(app.slug,app.batch,title)]);
 const passed=attempt?attempt.score_percent>=test.pass_percent:false;
 const penalty=await activePenalty(app.slug,app.batch,day),wrong=attempt&&penalty>0?scoreAnswers(test.questions,attempt.answers,penalty).wrong:0;
 const takenSlugs=(await studentApplications(user)).map(r=>r.slug);
 return <Frame hideInstitution portalHeader={{role:"Student",path:"/student?view=courses",signedIn:true}}><div className="wrap portal admin-shell s3-shell">
  <div className="s3-back-row"><a className="textlink s3-back-link" href={back}>← Back to course</a></div>
  <header className="admin-hero s3-page-head">
   <div className="s3-page-head-copy">
    <div className="s3-chip-row">
     <span className="k-pill">Day {day} test</span>
     <span className="k-pill mono-outline">Course ID {courseId}</span>
     <span className="k-pill mono-outline">Batch ID {batchInfo.code}</span>
    </div>
    <p className="admin-kicker">Day {day} test · {course?publicCourseTitle(course):app.slug} · Course ID {courseId} · Batch ID {batchInfo.code}</p>
    <h1>{test.title}</h1>
    <div className="s3-meta-row">
     <span className="s3-meta-item"><HelpCircle size={16} aria-hidden="true"/> {test.questions.length} questions</span>
     <span className="s3-meta-item"><Clock size={16} aria-hidden="true"/> {test.duration_minutes} minutes</span>
     <span className="s3-meta-item"><Award size={16} aria-hidden="true"/> pass mark {test.pass_percent}%</span>
    </div>
   </div>
  </header>
  {attempt?<section className="panel portal-panel s3-card s3-result-hero" aria-label="Your result">
   <div className="s3-result-top">
    <div>
     <h2>Your result: {attempt.correct}/{attempt.total} ({attempt.score_percent}%)</h2>
     <p>{passed?"Passed":"Below the pass mark"}. You can take each test once.{penalty>0&&" Negative marking applied: "+wrong+" wrong "+(wrong===1?"answer":"answers")+" at "+penalty+" mark each."}{attempt.status==="terminated"&&" This test ended automatically after proctoring violations."}{attempt.status==="expired"&&" The time limit ended."}</p>
    </div>
    <span className={passed?"k-pill":"k-pill danger"}>{passed?<CheckCircle2 size={15} aria-hidden="true"/>:<XCircle size={15} aria-hidden="true"/>} {passed?"Passed":"Below pass mark"}</span>
   </div>
   <div className="s3-progress-wrap">
    <div className="s3-progress-head"><span>Score achieved</span><strong className="s3-mono">{attempt.score_percent}% (pass mark {test.pass_percent}%)</strong></div>
    <div className="s3-progress-track" aria-hidden="true"><div className="s3-progress-fill" data-tone={passed?"ok":"danger"} style={{width:`${Math.min(100,Math.max(0,attempt.score_percent))}%`}}/></div>
   </div>
   <ol className="s3-review-list">{test.questions.map((q,i)=>{
    const right=attempt.answers[i]===q.answer;
    return <li key={i} className="s3-review-item" data-correct={right?"true":"false"}>
     <div className="s3-review-qhead">
      <strong>{i+1}. {q.q}</strong>
      <span className={right?"k-pill":"k-pill danger"}>{right?"✓ Correct":"✗ Incorrect"}</span>
     </div>
     <div className="s3-review-answers">
      <span>Your answer: {q.options[attempt.answers[i]]??"—"} {right?"✓":"✗"}</span>
      {!right&&<span className="s3-review-correct">Correct answer: {q.options[q.answer]}</span>}
     </div>
    </li>;
   })}</ol>
  </section>
  :!open?<div className="s3-empty-card mutedbox">
   <span className="s3-empty-icon" aria-hidden="true"><Lock size={22}/></span>
   <p>This test opens after the Day {day} class ends.</p>
  </div>
  :<ProctoredTest course={app.id} day={day} title={test.title} count={test.questions.length} minutes={test.duration_minutes} pass={test.pass_percent} penalty={penalty} meta={`${batchInfo.code} · ${test.questions.length} questions · ${test.duration_minutes} minutes`}/>}
  <TestNextSteps slug={app.slug} day={day} state={attempt?(passed?"passed":"failed"):"before"} takenSlugs={takenSlugs}/>
  <AcademicExtras course={app.id} slug={app.slug} batch={app.batch} day={day} hasResult={!!attempt} questionCount={test.questions.length} notice={typeof p.notice==="string"?p.notice:undefined}/>
 </div></Frame>;
}
