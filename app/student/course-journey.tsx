import {CourseTimeline} from "./course-timeline";
import {priceText,type Learning,type Material} from "@/lib/admin-controls";
import type {Assessment,Attempt} from "@/lib/assessments";
import {performance} from "@/lib/assessments";
import type {Timeline} from "@/lib/class-slides";
import {courseProgress} from "@/lib/class-slides";
import {paymentAmount} from "@/lib/enrollment";
import {reviewLabels} from "@/lib/form-workflows";

type Slot={day:number;starts_at:string;ends_at:string;live_url:string;replay_url:string};
type JourneyApp={
 id:string;
 slug:string;
 batch:string;
 created_at:string;
 review_state:string;
 payment_state:string;
 class_access:number;
 amount:number;
};

const paymentDetail=(state:string)=>{
 if(state==="paid")return "Payment verified";
 if(state==="test_paid")return "Test payment verified — no real fee collected";
 if(state==="waived")return "Fee waived — ₹0 (verified GL Bajaj student)";
 if(state==="refunded")return "Refunded — enrollment ended";
 return "Not paid";
};

export function CourseJourneyTimeline({
 application,
 courseId,
 batchId,
 enrolled,
 dayTitles,
 slots,
 timeline,
 materials,
 tests,
 attempts,
 record,
 revokedCert,
 attendance,
 classReminder,
}:{
 application:JourneyApp;
 courseId:string;
 batchId:string;
 enrolled:boolean;
 dayTitles?:string[];
 slots:Slot[];
 timeline:Timeline[];
 materials:Material[];
 tests:Assessment[];
 attempts:Attempt[];
 record?:Learning;
 revokedCert?:{certificate_id:string;created_at:string}|null;
 attendance:number[];
 classReminder?:string;
}){
 const progress=courseProgress(timeline);
 const final=materials.find(m=>m.day===6);
 const assessmentRecorded=record?.result==="passed"||record?.result==="not_passed";
 const earned=progress.attended+Number(assessmentRecorded),total=timeline.length+1;
 const taskPercent=Math.round(100*earned/total);
 const paymentSettled=application.payment_state==="paid"||application.payment_state==="test_paid"||application.payment_state==="waived";
 const perf=tests.length>0?performance(tests,attempts):null;
 const feeLabel=application.payment_state==="waived"?"₹0":priceText(paymentAmount(application));

 return <section className="portal-section" aria-label="Student learning journey">
  <dl className="student-profile-facts" aria-label="Course identifiers">
   <div><dt>Course ID</dt><dd className="ref">{courseId}</dd></div>
   <div><dt>Batch ID</dt><dd className="ref">{batchId}</dd></div>
   <div><dt>Application reference</dt><dd className="ref">{application.id}</dd></div>
  </dl>
  <div aria-label={"Learning achievement: "+earned+" of "+total+" stars"} style={{margin:"12px 0"}}>
   <p style={{margin:"0 0 4px",fontWeight:600}}>Learning achievement · {earned}/{total} stars</p>
   <div aria-hidden="true" style={{display:"flex",gap:5,flexWrap:"wrap",fontSize:25,lineHeight:1.4}}>{Array.from({length:total},(_,n)=><span key={n} style={{color:n<earned?"var(--marigold-ink)":"var(--muted)"}}>{n<earned?"★":"☆"}</span>)}</div>
   <p style={{margin:"4px 0"}}>{taskPercent}% task progress · {progress.attended}/{timeline.length} attendance stars · {assessmentRecorded?"Final assessment recorded":"Final assessment pending"}</p>
   <progress max={100} value={taskPercent} aria-label="Student task progress"/>
   <small>Earn one star for each recorded attendance and one for a recorded final assessment result. Stars update automatically when your records are updated.</small>
  </div>

  <h3>Your course journey</h3>
  <ol className="portal-checklist" aria-label="Course journey timeline">
   <li data-stage="application" data-state="completed">
    <strong>1. Application · {reviewLabels[application.review_state]??application.review_state}</strong>
    <span>{application.created_at?"Submitted "+application.created_at.slice(0,10)+" · ":""}Reference {application.id}</span>
    <div className="actions"><a className="textlink" href={"/apply?ref="+encodeURIComponent(application.id)}>View application receipt</a></div>
   </li>
   <li data-stage="payment" data-state={paymentSettled?"completed":"upcoming"}>
    <strong>2. Payment · {paymentDetail(application.payment_state)}</strong>
    <span>Course fee: {feeLabel}</span>
    {application.payment_state==="unpaid"&&application.review_state!=="declined"&&<div className="actions"><a className="textlink" href={"/apply/billing?ref="+encodeURIComponent(application.id)}>Continue to billing &amp; payment</a></div>}
   </li>
   <li data-stage="access" data-state={enrolled?"completed":"upcoming"}>
    <strong>3. Class access · {enrolled?"Granted":"Pending"}</strong>
    <span>{enrolled?"Your enrollment is active for all five days.":"Class links unlock once your application is accepted and class access is granted."}</span>
   </li>
   <li data-stage="classes" data-state={progress.finished===timeline.length?"completed":"live"}>
    <strong>4. Day 1–5 live/replay classes &amp; daily proctored tests</strong>
    <span>{progress.finished}/{timeline.length} classes finished · {attendance.length}/{timeline.length} attended</span>
    <CourseTimeline title={dayTitles} slots={slots} timeline={timeline} materials={materials} tests={tests} attempts={attempts} courseId={application.id}/>
    {classReminder&&<p className="mutedbox">{classReminder}</p>}
    {record&&<p>Attendance: {attendance.length}/5 · Result: {record.result.replaceAll("_"," ")}{record.score===null?"":" · Score "+record.score+"%"}</p>}
    {perf&&<section className="portal-section" aria-label="Performance"><h4>Your performance</h4>
     <p><strong>{perf.average===null?"No tests taken yet":"Average score "+perf.average+"%"}</strong> · {perf.taken}/{perf.available} tests taken · {perf.passed} passed</p>
     <progress max={100} value={perf.available?Math.round(perf.taken*100/perf.available):0} aria-label="Tests completed"/>
     <ul className="portal-checklist">{perf.rows.map(row=><li key={row.day}><strong>Day {row.day} · {row.title}</strong><span>{row.score===null?"Not taken yet":row.score+"% · "+(row.passed?"passed":"below pass mark ("+row.pass+"%)")}</span></li>)}</ul>
    </section>}
   </li>
   <li data-stage="final-assessment" data-state={assessmentRecorded?"completed":progress.finished===timeline.length?"live":"upcoming"}>
    <strong>5. Final assessment · CodeChef{final?.assignment_title?" — "+final.assignment_title:""}</strong>
    {progress.finished===timeline.length&&final?.assignment_url?<div className="actions"><a className="btn primary" href={final.assignment_url} target="_blank" rel="noopener noreferrer">Open final assessment</a></div>:<span>{progress.finished===timeline.length?"Final assessment link to be announced.":"Unlocks after all classes are completed."}</span>}
    {record&&<span>Result: {record.result.replaceAll("_"," ")}{record.score===null?"":" · Score "+record.score+"%"}</span>}
   </li>
   <li data-stage="certificate" data-state={record?.certificate_id?"completed":"upcoming"}>
    <strong>6. Course completion certificate</strong>
    {record?.certificate_id?<>
     <span>Issued {record.issued_at?.slice(0,10)} · {record.certificate_id}</span>
     <div className="actions"><a className="btn secondary" href={"/certificate?id="+encodeURIComponent(record.certificate_id)}>View / print certificate</a></div>
    </>:revokedCert?<>
     <span>Certificate {revokedCert.certificate_id} was revoked on {revokedCert.created_at.slice(0,10)}.</span>
     <div className="actions"><a className="textlink" href={"/certificate?id="+encodeURIComponent(revokedCert.certificate_id)}>Check verification status</a></div>
    </>:<span>Available once your certificate is issued.</span>}
   </li>
  </ol>
 </section>;
}
