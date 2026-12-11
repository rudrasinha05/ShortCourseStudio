import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {wishlistStudentIdentity} from "@/lib/wishlist";
import {studentApplications} from "@/lib/portals";
import {hasClassAccess,getClassSessions} from "@/lib/class-sessions";
import {completedDays,sessionState} from "@/lib/class-slides";
import {getAssessment,getAttempts,getSession,finalizeSession} from "@/lib/assessments";
import {lookup} from "@/lib/enrollment";
import {batchCode,courseIdFor} from "@/lib/ids";
import {publicCourseTitle} from "@/lib/programme";
import {studentAccountId} from "@/lib/onboarding";
import {ProctoredTest} from "./proctored-test";
import {AcademicExtras} from "./academic-extras";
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
 if(!app||!Number.isInteger(day)||day<1||day>5)redirect("/student?view=courses");
 const back="/student?view=courses&course="+encodeURIComponent(app.id);
 // A session whose time ran out is graded from the last autosave before anything is shown.
 await finalizeIfExpired(studentAccountId(user.id)||user.id,app.id,day);
 const [test,attempts,sessions,done,course]=await Promise.all([getAssessment(app.slug,app.batch,day),getAttempts(app.id),getClassSessions(app.slug,app.batch),completedDays(app.slug,app.batch),lookup(app.slug)]);
 const slot=sessions.find(s=>s.day===day),open=!!slot&&sessionState(slot,done.has(day))==="completed",attempt=attempts.find(a=>a.day===day);
 if(!test)redirect(back);
 const title=course?.title??app.slug;
 const [courseId,batchInfo]=await Promise.all([courseIdFor(app.slug,title),batchCode(app.slug,app.batch,title)]);
 return <Frame portalHeader={{role:"Student",path:"/student?view=courses",signedIn:true}}><div className="wrap portal admin-shell">
  <a className="textlink" href={back}>← Back to course</a>
  <header className="admin-hero"><div><p className="admin-kicker">Day {day} test · {course?publicCourseTitle(course):app.slug} · Course ID {courseId} · Batch ID {batchInfo.code}</p><h1>{test.title}</h1><p>{test.questions.length} questions · {test.duration_minutes} minutes · pass mark {test.pass_percent}%</p></div></header>
  {attempt?<section className="panel portal-panel" aria-label="Your result"><h2>Your result: {attempt.correct}/{attempt.total} ({attempt.score_percent}%)</h2>
   <p>{attempt.score_percent>=test.pass_percent?"Passed":"Below the pass mark"}. You can take each test once.{attempt.status==="terminated"&&" This test ended automatically after proctoring violations."}{attempt.status==="expired"&&" The time limit ended."}</p>
   <ol>{test.questions.map((q,i)=><li key={i}><strong>{q.q}</strong><br/>Your answer: {q.options[attempt.answers[i]]??"—"} {attempt.answers[i]===q.answer?"✓":"✗"}{attempt.answers[i]!==q.answer&&<><br/>Correct answer: {q.options[q.answer]}</>}</li>)}</ol></section>
  :!open?<p className="mutedbox">This test opens after the Day {day} class ends.</p>
  :<ProctoredTest course={app.id} day={day} title={test.title} count={test.questions.length} minutes={test.duration_minutes} pass={test.pass_percent}/>}
 <AcademicExtras course={app.id} slug={app.slug} batch={app.batch} day={day} hasResult={!!attempt} questionCount={test.questions.length} notice={typeof p.notice==="string"?p.notice:undefined}/></div></Frame>;
}
