import "../../support-data.css";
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
 return <Frame portalHeader={{role:"Student",path:"/student/withdraw",signedIn:true}}><div className="wrap portal">
  <a className="textlink" href="/student?view=courses">Back to my courses</a>
  <section className="panel formpanel" aria-labelledby="withdraw-heading">
   <h1 id="withdraw-heading">Withdraw and request a refund</h1>
   {notice&&<p role="status" className={notice==="saved"||notice==="exists"?"success":"error"}>{notes[notice]}</p>}
   <dl className="receipt-details"><dt>Application reference</dt><dd className="ref">{row.id}</dd><dt>Amount paid</dt><dd>₹{(row.amount/100).toFixed(2)}</dd></dl>
   {state.refund?<p role="status" className="mutedbox">Refund request: {refundLabels[state.refund.status]??state.refund.status}</p>
   :!state.eligible?<p className="mutedbox">Only a paid enrolment can be withdrawn.</p>
   :<form method="post" action="/student/withdraw/request" className="ax-form">
    <input type="hidden" name="course" value={row.id}/>
    <p>Withdrawing asks the team to cancel your seat and refund your fee under the <a className="textlink" href="/refund-policy">refund policy</a>. An administrator approves every refund.</p>
    <label>Reason (optional)<textarea name="reason" maxLength={250}/></label>
    <label>Type WITHDRAW to confirm<input name="confirm" required autoComplete="off"/></label>
    <button className="btn primary" type="submit">Send withdrawal request</button>
   </form>}
  </section>
 </div></Frame>;
}
