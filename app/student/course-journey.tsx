import {finalMaterial} from "@/lib/course-days";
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
 withdrawEnabled=false,
 deviceCheckEnabled=false,
 nowIst="",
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
 withdrawEnabled?:boolean;
 deviceCheckEnabled?:boolean;
 nowIst?:string;
}){
 const progress=courseProgress(timeline);
 const final=finalMaterial(materials,timeline.length);
 const assessmentRecorded=record?.result==="passed"||record?.result==="not_passed";
 const earned=progress.attended+Number(assessmentRecorded),total=timeline.length+1;
 const taskPercent=Math.round(100*earned/total);
 const paymentSettled=application.payment_state==="paid"||application.payment_state==="test_paid"||application.payment_state==="waived";
 const perf=tests.length>0?performance(tests,attempts):null;
 const feeLabel=application.payment_state==="waived"?"₹0":priceText(paymentAmount(application));
  const todaySlot=slots.find(x=>x.starts_at.slice(0,10)===nowIst.slice(0,10)&&x.ends_at>=nowIst)??slots.find(x=>x.starts_at&&x.ends_at>=nowIst);
 const joinSlot=enrolled&&nowIst?todaySlot:undefined;
 const attendancePct=timeline.length?Math.round((attendance.length/timeline.length)*100):0;
 const testAvg=perf?.average??0;

 const steps=[
  {label:"Application",sub:reviewLabels[application.review_state]??"Done",state:"done" as const},
  {label:"Payment",sub:application.payment_state==="waived"?"Waived":paymentSettled?"Verified":"Pending",state:paymentSettled?("done" as const):("current" as const)},
  {label:"Access",sub:enrolled?"Granted":"Pending",state:enrolled?("done" as const):paymentSettled?("current" as const):("todo" as const)},
  {label:"Classes and tests",sub:`${progress.finished} of ${timeline.length} days`,state:progress.finished>=timeline.length?("done" as const):enrolled?("current" as const):("todo" as const)},
  {label:"Final assessment",sub:assessmentRecorded?(record?.result==="passed"?"Passed":"Recorded"):"Opens after Day "+timeline.length,state:assessmentRecorded?("done" as const):progress.finished>=timeline.length?("current" as const):("todo" as const)},
  {label:"Certificate",sub:record?.certificate_id?"Issued":"After you pass",state:record?.certificate_id?("done" as const):("todo" as const)},
 ];

 const st={
  application:"completed",
  payment:paymentSettled?"completed":"upcoming",
  access:enrolled?"completed":"upcoming",
  classes:progress.finished===timeline.length?"completed":"live",
  "final-assessment":assessmentRecorded?"completed":progress.finished===timeline.length?"live":"upcoming",
  certificate:record?.certificate_id?"completed":"upcoming",
 } as Record<string,"completed"|"live"|"upcoming">;

 return <section className="portal-section" aria-label="Student learning journey">
  {joinSlot&&<section className="sd-card" data-tone="current" aria-label="Join the class" style={{margin:"0 0 16px"}}>
   <div className="sd-tl-head"><strong>{joinSlot.starts_at.slice(0,10)===nowIst.slice(0,10)?"Join today’s class":"Your next class"} · Day {joinSlot.day}</strong></div>
   <p className="sd-line">{new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(joinSlot.starts_at+"+05:30"))} IST{dayTitles?.[joinSlot.day-1]?" · "+dayTitles[joinSlot.day-1]:""}</p>
   {joinSlot.live_url?<div className="actions"><a className="btn primary" href={joinSlot.live_url} target="_blank" rel="noopener noreferrer">Join the class</a></div>:<p className="sd-line">The class link will appear here before the class starts.</p>}
   <p className="sd-line"><small>The same link is used for every day of this course.</small></p>
  </section>}
  <dl className="student-profile-facts" aria-label="Course identifiers">
   <div><dt>Course ID</dt><dd className="ref">{courseId}</dd></div>
   <div><dt>Batch ID</dt><dd className="ref">{batchId}</dd></div>
   <div><dt>Application reference</dt><dd className="ref">{application.id}</dd></div>
  </dl>

  <section className="k-journey-strip" aria-label="Your journey">
   <h4>Your journey</h4>
   <ol className="k-journey-steps">
    {steps.map(step=><li key={step.label} data-step-state={step.state}>
     <div className="k-journey-bar" aria-hidden="true"/>
     <strong>{step.label}</strong>
     <span>{step.sub}</span>
    </li>)}
   </ol>
  </section>

  <div className="k-student-split">
   <div>
    <section className="sd-card" data-tone="current" aria-label="Your progress" style={{margin:"0 0 20px"}}>
     <div className="sd-tl-head"><strong>Your progress</strong><em className="sd-pill" data-s={taskPercent>=100?"done":"live"}>{taskPercent}% done</em></div>
     <div className="sd-bar" role="progressbar" aria-label="Student task progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={taskPercent}><i style={{width:taskPercent+"%"}}/></div>
     <p className="sd-line">{progress.attended} of {timeline.length} classes attended · {assessmentRecorded?"Final assessment recorded":"Final assessment pending"}</p>
    </section>

    <h3>Your course journey</h3>
    <ol className="sd-tl" aria-label="Course journey timeline">
     <li data-stage="application" data-state={st["application"]}><span className="sd-node" aria-hidden="true">{st["application"]==="completed"?"✓":"1"}</span><div className="sd-tl-body">
      <div className="sd-tl-head"><strong>1. Application · {reviewLabels[application.review_state]??application.review_state}</strong><em className="sd-pill" data-s={st["application"]==="completed"?"done":st["application"]==="live"?"live":"wait"}>{st["application"]==="completed"?"Done":st["application"]==="live"?"In progress":"Upcoming"}</em></div>
      <span>{application.created_at?"Submitted "+application.created_at.slice(0,10)+" · ":""}Reference {application.id}</span>
      <div className="actions"><a className="textlink" href={"/apply?ref="+encodeURIComponent(application.id)}>View application receipt</a></div>
     </div></li>
     <li data-stage="payment" data-state={st["payment"]}><span className="sd-node" aria-hidden="true">{st["payment"]==="completed"?"✓":"2"}</span><div className="sd-tl-body">
      <div className="sd-tl-head"><strong>2. Payment · {paymentDetail(application.payment_state)}</strong><em className="sd-pill" data-s={st["payment"]==="completed"?"done":st["payment"]==="live"?"live":"wait"}>{st["payment"]==="completed"?"Done":st["payment"]==="live"?"In progress":"Upcoming"}</em></div>
      <span>Course fee: {feeLabel}</span>
      {application.payment_state==="unpaid"&&application.review_state!=="declined"&&<div className="actions"><a className="textlink" href={"/apply/billing?ref="+encodeURIComponent(application.id)}>Continue to billing &amp; payment</a></div>}
     </div></li>
     <li data-stage="access" data-state={st["access"]}><span className="sd-node" aria-hidden="true">{st["access"]==="completed"?"✓":"3"}</span><div className="sd-tl-body">
      <div className="sd-tl-head"><strong>3. Class access · {enrolled?"Granted":"Pending"}</strong><em className="sd-pill" data-s={st["access"]==="completed"?"done":st["access"]==="live"?"live":"wait"}>{st["access"]==="completed"?"Done":st["access"]==="live"?"In progress":"Upcoming"}</em></div>
      <span>{enrolled?"Your enrollment is active for the full course.":"Class links unlock once your application is accepted and class access is granted."}</span>
     </div></li>
     <li data-stage="classes" data-state={st["classes"]}><span className="sd-node" aria-hidden="true">{st["classes"]==="completed"?"✓":"4"}</span><div className="sd-tl-body">
      <div className="sd-tl-head"><strong>4. Day 1–{timeline.length} live/replay classes &amp; daily proctored tests</strong><em className="sd-pill" data-s={st["classes"]==="completed"?"done":st["classes"]==="live"?"live":"wait"}>{st["classes"]==="completed"?"Done":st["classes"]==="live"?"In progress":"Upcoming"}</em></div>
      <span>{progress.finished}/{timeline.length} classes finished · {attendance.length}/{timeline.length} attended</span>
      <CourseTimeline title={dayTitles} slots={slots} timeline={timeline} materials={materials} tests={tests} attempts={attempts} courseId={application.id}/>
      {classReminder&&<p className="mutedbox">{classReminder}</p>}
      {record&&<p>Attendance: {attendance.length}/{timeline.length} · Result: {record.result.replaceAll("_"," ")}{record.score===null?"":" · Score "+record.score+"%"}</p>}
      {perf&&<section className="portal-section" aria-label="Performance"><h4>Your performance</h4>
       <p><strong>{perf.average===null?"No tests taken yet":"Average score "+perf.average+"%"}</strong> · {perf.taken}/{perf.available} tests taken · {perf.passed} passed</p>
       <progress max={100} value={perf.available?Math.round(perf.taken*100/perf.available):0} aria-label="Tests completed"/>
       <ul className="portal-checklist">{perf.rows.map(row=><li key={row.day}><strong>Day {row.day} · {row.title}</strong><span>{row.score===null?"Not taken yet":row.score+"% · "+(row.passed?"passed":"below pass mark ("+row.pass+"%)")}</span></li>)}</ul>
      </section>}
     </div></li>
     <li data-stage="final-assessment" data-state={st["final-assessment"]}><span className="sd-node" aria-hidden="true">{st["final-assessment"]==="completed"?"✓":"5"}</span><div className="sd-tl-body">
      <div className="sd-tl-head"><strong>{timeline.length+1}. Final assessment · CodeChef{final?.assignment_title?" — "+final.assignment_title:""}</strong><em className="sd-pill" data-s={st["final-assessment"]==="completed"?"done":st["final-assessment"]==="live"?"live":"wait"}>{st["final-assessment"]==="completed"?"Done":st["final-assessment"]==="live"?"In progress":"Upcoming"}</em></div>
      {progress.finished===timeline.length&&final?.assignment_url?<div className="actions"><a className="btn primary" href={final.assignment_url} target="_blank" rel="noopener noreferrer">Open final assessment</a></div>:<span>{progress.finished===timeline.length?"Final assessment link to be announced.":"Unlocks after all classes are completed."}</span>}
      {record&&<span>Result: {record.result.replaceAll("_"," ")}{record.score===null?"":" · Score "+record.score+"%"}</span>}
     </div></li>
     <li data-stage="certificate" data-state={st["certificate"]}><span className="sd-node" aria-hidden="true">{st["certificate"]==="completed"?"✓":"6"}</span><div className="sd-tl-body">
      <div className="sd-tl-head"><strong>6. Course completion certificate</strong><em className="sd-pill" data-s={st["certificate"]==="completed"?"done":st["certificate"]==="live"?"live":"wait"}>{st["certificate"]==="completed"?"Done":st["certificate"]==="live"?"In progress":"Upcoming"}</em></div>
      {record?.certificate_id?<>
       <span>Issued {record.issued_at?.slice(0,10)} · {record.certificate_id}</span>
       <div className="actions"><a className="btn secondary" href={"/certificate?id="+encodeURIComponent(record.certificate_id)}>View / print certificate</a></div>
      </>:revokedCert?<>
       <span>Certificate {revokedCert.certificate_id} was revoked on {revokedCert.created_at.slice(0,10)}.</span>
       <div className="actions"><a className="textlink" href={"/certificate?id="+encodeURIComponent(revokedCert.certificate_id)}>Check verification status</a></div>
      </>:<span>Available once your certificate is issued.</span>}
     </div></li>
    </ol>
   </div>

   <aside className="k-stand-aside" aria-label="Course standing and papers">
    <section className="k-stand-card">
     <h4>Where you stand</h4>
     <div className="k-stand-bar-label"><span>Attendance</span><span><strong>{attendance.length} of {timeline.length} days</strong> (need 75%)</span></div>
     <div className="k-stand-track" role="img" aria-label={`Attendance ${attendance.length} of ${timeline.length} days`}><div className="k-stand-fill" style={{width:`${attendancePct}%`}}/></div>
     <div className="k-stand-bar-label"><span>Test average</span><span><strong>{perf?.average===null||perf?.average===undefined?"—":`${testAvg}%`}</strong> (need 50%)</span></div>
     <div className="k-stand-track" role="img" aria-label={`Test average ${testAvg} percent`}><div className="k-stand-fill" style={{width:`${Math.min(100,testAvg)}%`}}/></div>
     <p style={{margin:"10px 0 0",fontSize:13,color:"var(--k-muted)"}}>Meet 75% attendance, 50% daily test average and pass the CodeChef final to earn your certificate.</p>
    </section>

    <section className="k-stand-card">
     <h4>Your papers</h4>
     <ul style={{margin:0,padding:0,listStyle:"none",display:"grid",gap:10,fontSize:14}}>
      <li style={{display:"flex",justifyContent:"space-between",gap:10,alignItems:"baseline"}}><a className="textlink" style={{marginTop:0}} href={"/apply?ref="+encodeURIComponent(application.id)}>Application confirmation</a><span className="mono" style={{fontSize:12,color:"var(--k-muted)"}}>{application.id.slice(0,12)}</span></li>
      <li style={{display:"flex",justifyContent:"space-between",gap:10,alignItems:"baseline"}}><a className="textlink" style={{marginTop:0}} href={"/apply/receipt?ref="+encodeURIComponent(application.id)}>Printable fee receipt</a><span style={{fontSize:12,color:"var(--k-muted)"}}>{feeLabel}</span></li>
      <li style={{display:"flex",justifyContent:"space-between",gap:10,alignItems:"baseline"}}><a className="textlink" style={{marginTop:0}} href={"/application-status?ref="+encodeURIComponent(application.id)}>Receipt &amp; status</a><span style={{fontSize:12,color:"var(--k-muted)"}}>Live status</span></li>
      {deviceCheckEnabled&&<li style={{display:"flex",justifyContent:"space-between",gap:10,alignItems:"baseline"}}><a className="textlink" style={{marginTop:0}} href={"/student/assessment/device-check?course="+encodeURIComponent(application.id)}>Test rules &amp; device check</a><span style={{fontSize:12,color:"var(--k-muted)"}}>Before Day 1</span></li>}
      {withdrawEnabled&&(application.payment_state==="paid"||application.payment_state==="test_paid")&&<li style={{display:"flex",justifyContent:"space-between",gap:10,alignItems:"baseline"}}><a className="textlink" style={{marginTop:0}} href={"/student/withdraw?course="+encodeURIComponent(application.id)}>Withdraw / request refund</a><span style={{fontSize:12,color:"var(--k-muted)"}}>Refund policy</span></li>}
     </ul>
    </section>

    <section className="k-help-mint-card">
     <h4>Need help?</h4>
     <p>Pick a topic and we reply here. We will never ask for your OTP or private tracking code.</p>
     <a className="btn secondary" href="/student?view=support">Open Student Support</a>
    </section>
   </aside>
  </div>
 </section>;
}
