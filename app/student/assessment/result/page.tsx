import {getExtras} from "@/lib/batch-extras";
import "./result.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {wishlistStudentIdentity} from "@/lib/wishlist";
import {loadStudentAssessmentResult} from "@/lib/assessment-result";
import {courseDayCount} from "@/lib/course-days";

export const dynamic="force-dynamic";
export const metadata={title:"Assessment result",robots:{index:false,follow:false}};

const statusLabels:Record<string,string>={
 submitted:"Submitted",
 expired:"Time expired",
 terminated:"Ended (proctoring)",
};

const learningResultLabels:Record<string,string>={
 passed:"Passed",
 not_passed:"Not passed",
 pending:"Pending",
};

export default async function AssessmentResultPage({
 searchParams,
}:{
 searchParams:Promise<{attempt?:string;course?:string;day?:string}>;
}){
 const [p,h]=await Promise.all([searchParams,headers()]);
 const user=wishlistStudentIdentity(h);
 if(!user)redirect("/login?return_to=%2Fstudent%2Fassessment%2Fresult");

 const lookup=await loadStudentAssessmentResult(user,{
  attempt:p.attempt,
  course:p.course,
  day:p.day,
 });

 if(lookup.kind==="not_found")notFound();

 if(lookup.kind==="empty"){
  return <Frame hideInstitution portalHeader={{role:"Student",path:"/student?view=courses",signedIn:true}}>
   <div className="wrap res-shell">
    <a className="res-back" href="/student?view=courses">← Back to my courses</a>
    <section className="res-empty" aria-labelledby="res-empty-heading">
     <h1 id="res-empty-heading">No test results yet</h1>
     <p>You have not completed any day tests yet. Once you submit a test, your score, pass status, question summary, and certificate progress will appear here.</p>
     <div><a className="btn primary res-btn-inline" href="/student?view=courses">Go to my courses</a></div>
    </section>
   </div>
  </Frame>;
 }

 const {data}=lookup;
 const classDays=await courseDayCount(data.slug);
 const attendanceRule=(await getExtras(data.slug,data.batch)).attendanceMin;
 const {attempt,test,certificate,nextStep}=data;
 const certChipClass=certificate.status==="issued"?"res-chip-pass":certificate.status==="held"||certificate.status==="not_eligible"?"res-chip-fail":"res-chip-warn";

 return <Frame hideInstitution portalHeader={{role:"Student",path:"/student?view=courses",signedIn:true}}>
  <div className="wrap res-shell">
   <a className="res-back" href={data.courseHref}>← Back to course</a>

   <header className="res-head">
    <h1>Your result</h1>
    <p className="res-sub">
     <span>{data.courseTitle}</span>
     {" · "}
     <span className="res-mono">{data.batchCode}</span>
     {" · "}
     <span>Day {attempt.day}{test?` — ${test.title}`:""}</span>
    </p>
   </header>

   <div className="res-grid">
    <section className="res-main" aria-label="Assessment result summary">
     <div className="res-card">
      <div className="res-banner">
       <span className={`res-chip ${data.passed?"res-chip-pass":"res-chip-fail"}`}>
        {data.passed?"PASS":"FAIL"}
       </span>
       <p>
        {data.passed
         ?`Met the ${data.passPercent}% pass mark on Day ${attempt.day}.`
         :`Below the ${data.passPercent}% pass mark on Day ${attempt.day}.`}
        {attempt.status==="terminated"&&" This test ended automatically after proctoring violations."}
        {attempt.status==="expired"&&" This test was submitted automatically when time ran out."}
       </p>
      </div>

      <dl className="res-metrics" aria-label="Attempt metrics">
       <div className="res-metric">
        <dt>Score</dt>
        <dd>{attempt.score_percent}%</dd>
       </div>
       <div className="res-metric">
        <dt>Correct answers</dt>
        <dd>{attempt.correct} / {attempt.total}</dd>
       </div>
       <div className="res-metric">
        <dt>Pass mark</dt>
        <dd>{data.passPercent}%</dd>
       </div>
       <div className="res-metric">
        <dt>Time taken</dt>
        <dd>{data.timeTakenLabel}</dd>
       </div>
       <div className="res-metric">
        <dt>Submitted</dt>
        <dd>{data.submittedAtLabel}</dd>
       </div>
       <div className="res-metric">
        <dt>Status</dt>
        <dd>{statusLabels[attempt.status]??attempt.status}</dd>
       </div>
      </dl>

      {attempt.violations>0&&(
       <p role="status" className="mutedbox">
        Proctoring warnings recorded: {attempt.violations}
       </p>
      )}

      <div className="res-table-card">
       <div className="res-table-scroll tablewrap">
        <table className="res-table" aria-label="Course day results">
         <thead>
          <tr>
           <th>Day</th>
           <th>Class</th>
           <th>Test</th>
           <th>Score</th>
          </tr>
         </thead>
         <tbody>
          {data.dayRows.map(row=>(
           <tr key={row.day} className={row.isCurrent?"res-row-active":undefined}>
            <td>
             {row.href&&!row.isCurrent
              ?<a className="res-day-link" href={row.href}>Day {row.day}</a>
              :<span aria-current={row.isCurrent?"page":undefined}>Day {row.day}</span>}
            </td>
            <td>{row.attendance}</td>
            <td>{row.testStatus}</td>
            <td>
             {row.scorePercent!==null
              ?`${row.scorePercent}% (${row.correct}/${row.total})`
              :"—"}
            </td>
           </tr>
          ))}
         </tbody>
        </table>
       </div>
      </div>
     </div>

     {test&&test.questions.length>0&&(
      <section className="res-card" aria-labelledby="res-questions-heading">
       <h2 id="res-questions-heading">Question summary ({attempt.correct}/{attempt.total} correct)</h2>
       <ol className="res-q-list">
        {test.questions.map((q,i)=>{
         const chosen=attempt.answers[i];
         const isVoid=!!q.void;
         const isCorrect=!isVoid&&chosen===q.answer;
         const chosenText=typeof chosen==="number"&&chosen>=0&&chosen<q.options.length?q.options[chosen]:"Not answered";
         return <li key={i} className="res-q-item">
          <div className="res-q-top">
           <span className="res-q-title">{i+1}. {q.q}</span>
           <span className={`res-chip res-chip-sm ${isVoid?"res-chip-warn":isCorrect?"res-chip-pass":"res-chip-fail"}`}>
            {isVoid?"Voided":isCorrect?"Correct":"Incorrect"}
           </span>
          </div>
          <p className="res-q-meta">Your answer: {chosenText}</p>
          {!isVoid&&!isCorrect&&(
           <p className="res-q-meta">Correct answer: {q.options[q.answer]??"—"}</p>
          )}
         </li>;
        })}
       </ol>
      </section>
     )}
    </section>

    <aside className="res-aside" aria-label="Certificate and next step">
     <div className="res-card">
      <h2>Certificate &amp; course summary</h2>
      <dl className="res-dl">
       <dt>Course ID</dt>
       <dd className="res-mono">{data.courseCode}</dd>
       <dt>Attendance</dt>
       <dd>{data.hasLearningRecord?`${data.attendedDays.length} of ${classDays}`:"Not recorded yet"}{attendanceRule?` · certificate needs at least ${attendanceRule}%`:""}</dd>
       <dt>Tests passed</dt>
       <dd>{data.testsAvailableCount>0?`${data.testsPassedCount} of ${data.testsAvailableCount}`:"—"}</dd>
       <dt>Course result</dt>
       <dd>{learningResultLabels[data.learningResult]??data.learningResult.replaceAll("_"," ")}</dd>
       <dt>Certificate</dt>
       <dd><span className={`res-chip res-chip-sm ${certChipClass}`}>{certificate.label}</span></dd>
      </dl>
      <p>{certificate.detail}</p>
      <div>
       <a className="btn primary res-cta" href={nextStep.href}>{nextStep.label}</a>
      </div>
      <p>{nextStep.description}</p>
     </div>

     <div className="res-card">
      <h2>Think a mark is wrong?</h2>
      <p>
       {data.marksDisputeEnabled
        ?"You can raise a marks question on your day test page for instructor review."
        :"Review your day test page or contact course support if you notice a grading issue."}
      </p>
      <div>
       <a
        className="btn secondary res-btn-inline"
        href={data.marksDisputeEnabled?`${data.assessmentHref}#academic-extras`:data.assessmentHref}
       >
        {data.marksDisputeEnabled?"Raise a marks question":`Open Day ${attempt.day} test`}
       </a>
      </div>
     </div>
    </aside>
   </div>
  </div>
 </Frame>;
}
