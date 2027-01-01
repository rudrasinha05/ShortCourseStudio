import "../../support-data.css";
import "@/app/s3-student.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {db,getOwnedApplication} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {studentFrom} from "@/lib/support-data-http";
import {refPattern,withdrawState} from "@/lib/student-missing";
export const dynamic="force-dynamic";
export const metadata={title:"Withdraw and refund request",robots:{index:false,follow:false}};
const notes:Record<string,string>={saved:"Your withdrawal and refund request was sent. The team will review it.",exists:"You already have a refund request for this course.",confirm:"Type WITHDRAW to confirm.",error:"We could not send that request. Check the details or contact support."};
const refundLabels:Record<string,string>={requested:"Waiting for approval",approved:"Approved, refund processing",processed:"Refund issued",rejected:"Declined",failed:"Refund failed"};

export default async function Withdraw({searchParams}:{searchParams:Promise<{course?:string;notice?:string}>}){
 if(!await flagEnabled(db(),"student_withdraw"))notFound();
 const [p,h]=await Promise.all([searchParams,headers()]);
 const user=studentFrom(h);
 if(!user)redirect("/login?return_to=%2Fstudent%2Fwithdraw");
 const row=p.course&&refPattern.test(p.course)?await getOwnedApplication(p.course,user.id):null;
 if(!row)redirect("/student?view=courses");
 const state=await withdrawState(row);
 const notice=p.notice&&Object.hasOwn(notes,p.notice)?p.notice:"";
 const statusLabel=state.refund?(refundLabels[state.refund.status]??state.refund.status):state.eligible?"Eligible for request":"Not eligible";
 return <Frame hideInstitution portalHeader={{role:"Student",path:"/student/withdraw",signedIn:true}}><div className="wrap portal s3-shell">
  <div className="s3-back-row">
   <a className="s3-back-link" href="/student?view=courses">← Back to my courses</a>
  </div>
  <header className="s3-page-head">
   <div className="s3-page-head-copy">
    <div className="s3-chip-row">
     <span className="k-pill muted">Enrollment withdrawal</span>
     <span className={state.refund?.status==="processed"?"k-pill":state.refund?"k-pill warn":"k-pill muted"}>{statusLabel}</span>
    </div>
    <h1 id="withdraw-heading">Withdraw and request a refund</h1>
    <p>Application <span className="s3-mono">{row.id}</span> · Amount paid ₹{(row.amount/100).toFixed(2)}</p>
   </div>
  </header>
  {notice&&<p role="status" className={notice==="saved"||notice==="exists"?"success":"error"}>{notes[notice]}</p>}
  <div className="s3-two-col">
   <div className="s3-main-col">
    <section className="panel formpanel s3-card" aria-labelledby="withdraw-heading">
     <h2>Refund summary</h2>
     <dl className="receipt-details">
      <dt>Application reference</dt><dd className="ref">{row.id}</dd>
      <dt>Amount paid</dt><dd>₹{(row.amount/100).toFixed(2)}</dd>
      <dt>Refund status</dt><dd>{statusLabel}</dd>
     </dl>
     {state.refund?<p role="status" className="mutedbox">Refund request: {refundLabels[state.refund.status]??state.refund.status}</p>
     :!state.eligible?<p className="mutedbox">Only a paid enrolment can be withdrawn.</p>
     :<form method="post" action="/student/withdraw/request" className="ax-form">
      <input type="hidden" name="course" value={row.id}/>
      <div className="s3-card s3-card-mint" style={{padding:"12px 16px"}}>
       <p>Withdrawing asks the team to cancel your seat and refund your fee under the <a className="textlink" style={{marginTop:0}} href="/fee-policy">refund policy</a>. An administrator approves every refund.</p>
      </div>
      <label>Reason (optional)<textarea name="reason" maxLength={250} placeholder="Share a short reason for your withdrawal"/></label>
      <label>Type WITHDRAW to confirm<input name="confirm" required autoComplete="off" placeholder="WITHDRAW"/></label>
      <div className="s3-check-actions">
       <button className="btn primary" type="submit">Send withdrawal request</button>
       <a className="btn secondary" href="/student?view=courses">Keep my seat</a>
      </div>
     </form>}
    </section>
   </div>
   <aside className="s3-aside-col" aria-label="Before you withdraw">
    <div className="s3-card s3-card-tinted">
     <h2>Before you go</h2>
     <ul className="portal-checklist">
      <li><strong>Your seat opens for the next student</strong><span>Once approved, your batch seat is released.</span></li>
      <li><strong>Certificate rule</strong><span>If a certificate was issued, a full refund withdraws it.</span></li>
      <li><strong>Re-applying later</strong><span>You can apply for a future batch whenever you are ready.</span></li>
     </ul>
     <a className="textlink" href="/fee-policy">Read cancellation &amp; refund policy</a>
    </div>
   </aside>
  </div>
 </div></Frame>;
}
