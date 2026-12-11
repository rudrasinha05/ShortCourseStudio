import {priceText} from "@/lib/admin-controls";
import {adminTarget} from "@/lib/admin-navigation";
import type {FeatureFlags} from "@/lib/feature-flags";
import {latePaymentQueue,openDisputes,refundQueue} from "@/lib/payment-lifecycle";

// Finance queues for Swarm 2 payment features. Rendered only when at least one payment flag is ON.
// Uses existing token-based classes only.
const action=(op:string)=>"/admin/payments/lifecycle?op="+op;
const refundStatus:Record<string,string>={requested:"Waiting for admin approval",pending:"Approved; issue the refund in Razorpay",approved:"Approved"};
const lateReason:Record<string,string>={hold_expired:"Paid after the seat hold ended",batch_closed:"Paid after the batch closed"};

export async function PaymentCases({flags,admin,filters}:{flags:FeatureFlags;admin:boolean;filters:Record<string,string>}){
 const [refunds,late,disputes]=await Promise.all([
  flags.refund_flow?refundQueue():Promise.resolve([]),
  flags.late_payment?latePaymentQueue():Promise.resolve([]),
  flags.chargeback_dispute?openDisputes():Promise.resolve([]),
 ]);
 const hidden=Object.entries(filters).map(([key,value])=><input type="hidden" key={key} name={key} value={value}/>);
 const appLink=(id:string)=>admin?<a className="textlink am-mono" href={adminTarget("applications",{application:id})}>{id}</a>:<span className="am-mono">{id}</span>;
 return <>
  {flags.refund_flow&&<section className="panel formpanel am-card" aria-labelledby="refund-queue-heading">
   <h2 id="refund-queue-heading">Refund queue</h2>
   <p>Only an administrator can approve a refund. Total refunds can never be more than the amount paid.</p>
   {refunds.length?<ul className="portal-checklist am-checklist">{refunds.map(refund=><li key={refund.id}>
    <strong>{priceText(refund.amount)} · {refund.kind}</strong>
    <span>{appLink(refund.application_id)} · {refundStatus[refund.status]??refund.status}{refund.payment_id?" · Payment "+refund.payment_id:""}{refund.reason?" · "+refund.reason:""}</span>
    {admin&&refund.status==="requested"&&<div className="actions am-actions">
     <form method="post" action={action("refund-approve")}><input type="hidden" name="refund" value={refund.id}/>{hidden}<button className="btn secondary">Approve refund</button></form>
     <form method="post" action={action("refund-reject")}><input type="hidden" name="refund" value={refund.id}/>{hidden}<button className="btn secondary">Reject</button></form>
    </div>}
    {admin&&refund.status==="pending"&&<div className="actions am-actions">
     <form method="post" action={action("refund-processed")}><input type="hidden" name="refund" value={refund.id}/>{hidden}<button className="btn secondary">Mark refunded</button></form>
     <form method="post" action={action("refund-failed")}><input type="hidden" name="refund" value={refund.id}/>{hidden}<button className="btn secondary">Mark failed</button></form>
    </div>}
    {!admin&&<small>Admin approval needed.</small>}
   </li>)}</ul>:<p className="mutedbox">No refunds waiting.</p>}
  </section>}
  {flags.late_payment&&<section className="panel formpanel am-card" aria-labelledby="late-queue-heading">
   <h2 id="late-queue-heading">Late payments</h2>
   <p>Money that arrived after a seat hold ended or a batch closed. Nothing is refunded automatically.</p>
   {late.length?<ul className="portal-checklist am-checklist">{late.map(item=><li key={item.id}>
    <strong>{priceText(item.amount)} · {lateReason[item.reason]??item.reason}</strong>
    <span>{appLink(item.application_id)} · Payment {item.payment_id} · {item.payment_mode} mode</span>
    {admin?<div className="actions am-actions">
     <form className="formpanel" method="post" action={action("late-move")}><input type="hidden" name="late" value={item.id}/>{hidden}
      <label>Move to batch ID<input name="batch" maxLength={30} required/></label><button className="btn secondary">Move to batch</button></form>
     <form method="post" action={action("late-refund")}><input type="hidden" name="late" value={item.id}/>{hidden}<button className="btn secondary">Start refund</button></form>
    </div>:<small>Admin decision needed.</small>}
   </li>)}</ul>:<p className="mutedbox">No late payments waiting.</p>}
  </section>}
  {flags.chargeback_dispute&&<section className="panel formpanel am-card" aria-labelledby="dispute-heading">
   <h2 id="dispute-heading">Chargeback cases</h2>
   <p>New live classes pause while a case is open. Past recordings and certificates stay available.</p>
   {disputes.length?<ul className="portal-checklist am-checklist">{disputes.map(item=><li key={item.id}>
    <strong>{item.gateway_dispute_id??item.id} · {item.status.replace("_"," ")}</strong>
    <span>{appLink(item.application_id)}{item.payment_id?" · Payment "+item.payment_id:""} · {item.access_paused?"New classes paused":"Access not paused"}</span>
    {item.notes&&<small>{item.notes}</small>}
    {admin&&<form className="formpanel" method="post" action={action("dispute-note")}><input type="hidden" name="dispute" value={item.id}/>{hidden}
     <label>Case note<input name="note" maxLength={500}/></label>
     <label><input type="checkbox" name="status" value="evidence_submitted"/> Evidence sent to the bank</label>
     <button className="btn secondary">Save case note</button></form>}
   </li>)}</ul>:<p className="mutedbox">No open chargebacks.</p>}
  </section>}
 </>;
}

// Refund request form for one verified ledger row. Admin only; shown only when refund_flow is ON.
export function RefundRequestForm({id,amount,filters}:{id:string;amount:number;filters:Record<string,string>}){
 const key=crypto.randomUUID();
 return <details className="admin-detail am-detail"><summary>Request refund</summary>
  <form className="formpanel" method="post" action={action("refund-request")}>
   <input type="hidden" name="id" value={id}/><input type="hidden" name="requestKey" value={key}/>
   {Object.entries(filters).map(([k,v])=><input type="hidden" key={k} name={k} value={v}/>)}
   <label>Refund amount (₹)<input type="number" name="amount" min={1} step=".01" max={amount/100} defaultValue={amount/100} required/></label>
   <label>Type<select name="kind" defaultValue="standard"><option value="standard">Course refund</option><option value="duplicate">Duplicate payment</option></select></label>
   <label>Duplicate payment ID (only for duplicate)<input name="paymentId" maxLength={60} placeholder="pay_..."/></label>
   <label>Reason<input name="reason" maxLength={300}/></label>
   <small>A full course refund removes class access and the certificate. A duplicate-payment refund does not.</small>
   <button className="btn secondary">Send for approval</button>
  </form>
 </details>;
}
