import "@/app/academic-extras.css";
import {db} from "@/lib/enrollment";
import {readFlags} from "@/lib/feature-flags";
import {feedbackEligible,studentDisputes,studentFlagReviews,studentMakeups} from "@/lib/academic-extensions";

const notices:Record<string,string>={
 "dispute-saved":"Your question was sent. A teacher will reply here.","dispute-exists":"You already have an open question for this.","dispute-invalid":"Please write at least 5 characters and pick a valid question.","dispute-no-result":"There is no result to question yet.",
 "makeup-saved":"Your request was sent.","makeup-exists":"You already have a pending request like this.","makeup-invalid":"Please check the form and try again.",
 "reply-saved":"Your reply was sent to the reviewer.","reply-already":"This review no longer accepts a reply.","reply-invalid":"Please write a short reply.",
};
const when=(v:string)=>v.slice(0,10);

// Extra panel under a day test. Shows nothing at all while every related flag is OFF.
export async function AcademicExtras({course,slug,batch,day,hasResult,questionCount,notice}:{course:string;slug:string;batch:string;day:number;hasResult:boolean;questionCount:number;notice?:string}){
 const flags=await readFlags(db());
 const showDispute=flags.marks_dispute&&hasResult,showMakeup=flags.makeup_extension,showReview=flags.proctoring_review,showDevice=flags.device_check&&!hasResult,showFeedback=flags.student_feedback;
 if(!showDispute&&!showMakeup&&!showReview&&!showDevice&&!showFeedback)return null;
 const [disputes,makeups,reviews,fb]=await Promise.all([
  showDispute?studentDisputes(course,day):[],showMakeup?studentMakeups(course):[],showReview?studentFlagReviews(course,day):[],showFeedback?feedbackEligible(course,slug,batch):null,
 ]);
 const message=notice&&Object.hasOwn(notices,notice)?notices[notice]:"";
 const hidden=<><input type="hidden" name="course" value={course}/><input type="hidden" name="day" value={day}/></>;
 return <section id="academic-extras" className="ax-stack" aria-label="More options for this test">
  {message&&<p role="status" className="ax-note">{message}</p>}
  {showDevice&&<div className="ax-card"><h2>Check your device</h2><p>Test your camera, microphone and internet before you start. It is a guide only.</p><p><a className="btn secondary" href={"/student/assessment/device-check?course="+encodeURIComponent(course)+"&day="+day}>Open device check</a></p></div>}
  {showReview&&reviews.map(r=><div key={r.id} className="ax-card"><h2>Proctoring review</h2><p>{r.flag_summary}</p><p className="ax-meta">Status: {r.status}</p>
   {r.student_reply&&<p>Your reply: {r.student_reply}</p>}{r.reviewer_note&&<p>Reviewer note: {r.reviewer_note}</p>}
   {r.status==="pending"&&<form method="post" action="/student/academic/act" className="ax-form"><input type="hidden" name="intent" value="flag-reply"/>{hidden}<input type="hidden" name="review" value={r.id}/>
    <label>Your reply<textarea name="reply" required minLength={3} maxLength={1000}/></label><button className="btn primary">Send reply</button></form>}</div>)}
  {showDispute&&<div className="ax-card"><h2>Ask about your marks</h2><p>Think a question was marked wrongly? Send it to your teacher.</p>
   <form method="post" action="/student/academic/act" className="ax-form"><input type="hidden" name="intent" value="dispute"/>{hidden}
    <label>Which question<select name="question" defaultValue=""><option value="">Whole test</option>{Array.from({length:questionCount},(_,i)=><option key={i} value={i+1}>Question {i+1}</option>)}</select></label>
    <label>What is wrong<textarea name="note" required minLength={5} maxLength={1000}/></label><button className="btn primary">Send question</button></form>
   {disputes.map(x=><div key={x.id} className="ax-item"><p>{x.question_index===null?"Whole test":"Question "+(x.question_index+1)} · {when(x.created_at)} · {x.status}</p><p>{x.student_note}</p>{x.resolution_note&&<p>Teacher reply: {x.resolution_note}</p>}</div>)}</div>}
  {showMakeup&&<div className="ax-card"><h2>Make-up or extension</h2><p>Missed this test or need more time? Ask here.</p>
   <form method="post" action="/student/academic/act" className="ax-form"><input type="hidden" name="intent" value="makeup"/>{hidden}
    <label>Request<select name="kind"><option value="makeup">Make-up test</option><option value="extension">More time</option></select></label>
    <label>Reason<textarea name="reason" required minLength={5} maxLength={800}/></label>
    <label>Needed until (optional)<input type="date" name="until"/></label><button className="btn primary">Send request</button></form>
   {makeups.map(x=><div key={x.id} className="ax-item"><p>{x.kind==="makeup"?"Make-up":"Extension"}{x.day?" for day "+x.day:""} · {when(x.created_at)} · {x.status}</p>{x.decision_note&&<p>Reply: {x.decision_note}</p>}</div>)}</div>}
  {showFeedback&&fb?.eligible&&<div className="ax-card"><h2>Course feedback</h2>{fb.given?<p>Thank you. Your feedback was received.</p>:<p><a className="btn secondary" href={"/student/feedback?course="+encodeURIComponent(course)}>Give feedback</a></p>}</div>}
 </section>;
}
