import "./admin-money-restyle.css";
import "./s3-admin.css";
import {ArrowRight, Download, Search, UserRoundPlus} from "lucide-react";
import {priceText} from "@/lib/admin-controls";
import {adminTarget,adminUrl} from "@/lib/admin-navigation";
import {cDayNumber} from "@/lib/courses";
import {financeData,financeView,financeViews,staffFinanceUrl,type FinanceParams,type FinanceRecord} from "@/lib/finance";
import {getCourses,paymentMode,db} from "@/lib/enrollment";
import {paymentLabels,reviewLabels} from "@/lib/form-workflows";
import {readFlags} from "@/lib/feature-flags";
import {anyPaymentFlag} from "@/lib/payment-lifecycle";
import {PaymentCases,RefundRequestForm} from "./payments/payment-cases";

type Course=Awaited<ReturnType<typeof getCourses>>[number];
const dates=new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeZone:"Asia/Kolkata"});
const displayDate=(value:string)=>Number.isFinite(Date.parse(value))?dates.format(new Date(value)):"Not recorded";
const labels={online:"Razorpay",offline:"Offline","":"No payment reference"} as const;
const refundNote="Refunded records are counted separately. Amounts shown are recorded course fees, and verified fees are not a bank settlement balance.";

export async function FinanceWorkspace({courses,params,admin}:{courses:Course[];params:FinanceParams&{financeMessage?:string};admin:boolean}) {
 const view=financeView(params.financeView),[report,flags]=await Promise.all([financeData(params,view),readFlags(db())]);
 const caseAlert=anyPaymentFlag(flags)?params.financeMessage==="case-saved"?"Payment case updated.":params.financeMessage==="case-invalid"?"That change was not saved. Check the amount, batch and current status.":"":"";
 const {filters,totals,rows,batches,next,page}=report;
 // eslint-disable-next-line @typescript-eslint/no-unused-vars -- financePage is dropped so filter links reset to page 1
 const {financePage:_financePage,...base}=filters;
 const link=(target= view,values:Record<string,string>={})=>admin
  ?adminUrl("finance",{view:target,...base,...values},"finance-workspace")
  :staffFinanceUrl({financeView:target,...base,...values});
 const coursesBySlug=new Map(courses.map(course=>[course.slug,course.title]));
 const mode=paymentMode();
 const alert=params.financeMessage==="saved"?"Verified offline payment recorded.":params.financeMessage==="order-reset"?"Pending payment order reset. The student can now start a fresh checkout in the current payment mode.":params.financeMessage==="invalid"?"Payment was not recorded. Check the reference, fee and current payment status.":"";
 const alertOk=params.financeMessage==="saved"||params.financeMessage==="order-reset";
 const totalExceptions=(totals?.awaiting??0)+(totals?.wrongMode??0)+(totals?.refundDue??0);
 return <section className="portal-section am-section" id="finance-workspace" aria-label="Finance workspace">
  {!admin&&<nav className="admin-tabs" aria-label="Finance views">{financeViews.map(([key,label])=><a key={key} href={link(key)} aria-current={key===view?"page":undefined}>{label}</a>)}</nav>}
  {alert&&<p role="status" className={alertOk?"success":"error"}>{alert}</p>}
   {caseAlert&&<p role="status" className={params.financeMessage==="case-saved"?"success":"error"}>{caseAlert}</p>}
  {admin&&<div className="actions am-actions">
   <a className="btn primary" href={adminTarget("permissions-dashboard",{permissionAssign:"staff",permissionRole:"finance"})}><UserRoundPlus size={16} aria-hidden="true"/> Assign Finance role</a>
   <a className="textlink" href={adminTarget("permissions-dashboard",{permissionPortal:"staff",permissionRole:"finance"})}>Review Finance access</a>
   {flags.refund_flow&&<a className="textlink" href={adminUrl("finance",{view:"refunds"},"finance-workspace")}>Refunds queue</a>}
   {flags.chargeback_dispute&&<a className="textlink" href={adminUrl("finance",{view:"chargebacks"},"finance-workspace")}>Chargeback cases</a>}
  </div>}
  <section className="panel formpanel am-card" aria-labelledby="finance-filter-heading">
   <h2 id="finance-filter-heading">Filter finance records</h2>
   <form className="filter-form admin-filters" method="get" action={(admin?"/admin":"/staff")+"#finance-workspace"}>
    {admin?<><input type="hidden" name="section" value="finance"/><input type="hidden" name="view" value={view}/></>:<input type="hidden" name="financeView" value={view}/>}
    <label>Application, order or payment reference<input name="financeQ" defaultValue={filters.financeQ} maxLength={120} placeholder="Search by reference"/></label>
    <label>Course<select name="financeCourse" defaultValue={filters.financeCourse}>
     <option value="">All courses</option>
     {courses.filter(course=>!cDayNumber(course.slug)).map(course=><option value={course.slug} key={course.slug}>{course.title}</option>)}
     {filters.financeCourse&&!coursesBySlug.has(filters.financeCourse)&&<option value={filters.financeCourse}>{filters.financeCourse}</option>}
    </select></label>
    <label>Batch ID<input name="financeBatch" defaultValue={filters.financeBatch} maxLength={30}/></label>
    <label>Payment status<select name="financeState" defaultValue={filters.financeState}><option value="">All statuses</option>{Object.entries(paymentLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
    <label>Payment channel<select name="financeChannel" defaultValue={filters.financeChannel}><option value="">All channels</option><option value="online">Razorpay</option><option value="offline">Offline</option></select></label>
    <label>Reconciliation<select name="financeCheck" defaultValue={filters.financeCheck}>
     <option value="">All records</option>
     <option value="exceptions">All payment exceptions</option>
     <option value="awaiting">Online orders awaiting payment</option>
     <option value="wrong-mode">Wrong payment mode orders</option>
     <option value="refund-due">Declined paid applications needing refund</option>
    </select></label>
    <div className="actions am-actions"><button className="btn secondary"><Search size={15} aria-hidden="true"/> Apply filters</button>
     <a className="textlink" href={admin?adminUrl("finance",{view},"finance-workspace"):staffFinanceUrl({financeView:view})}>Clear filters</a></div>
   </form>
  </section>
  {totals&&<dl className="student-profile-metrics permission-metrics am-metrics">
   <div><dt>Verified fees</dt><dd>{priceText(totals.paidAmount)}</dd><small>{totals.paid} paid applications</small></div>
   <div><dt>Unpaid fees</dt><dd>{priceText(totals.unpaidAmount)}</dd><small>{totals.unpaid} open payment records</small></div>
   <div><dt>Refunded / waived</dt><dd>{totals.refunded} / {totals.waived}</dd><small>Application counts</small></div>
   <div><dt>Test payments</dt><dd>{priceText(totals.testAmount)}</dd><small>{totals.testPaid} test records</small></div>
  </dl>}
  {view==="finance-overview"&&<section className="panel formpanel am-card s3a-card">
   <div className="s3a-card-head">
    <h2>Payment reconciliation</h2>
    <div className="s3a-app-card-chips">
     <span className={mode==="live"?"s3a-badge":"s3a-badge s3a-badge--warn"}>{mode==="live"?"Live checkout":mode==="test"?"Test mode":"Checkout not configured"}</span>
     <span className={totalExceptions>0?"s3a-badge s3a-badge--danger":"s3a-badge s3a-badge--muted"}>{totalExceptions} exception{totalExceptions===1?"":"s"}</span>
    </div>
   </div>
   <p>Checkout mode <strong>{mode==="live"?"Live":mode==="test"?"Test only":"Not configured"}</strong> · <strong>{totalExceptions}</strong> payment exception{totalExceptions===1?"":"s"} in this filter.</p>
   <ul className="portal-checklist am-checklist">
    <li><strong>Online orders awaiting payment: {totals?.awaiting??0}</strong><span>Compare the order or payment reference in Razorpay before recording offline payment or resetting a stuck order.</span><a className="textlink" href={link("finance-ledger",{financeCheck:"awaiting",financeState:"unpaid",financeChannel:"online"})}>Review awaiting orders</a></li>
    <li><strong>Wrong-mode payment orders: {totals?.wrongMode??0}</strong><span>Unpaid orders created in another checkout mode (for example test orders on a live site) must be reset before the student can pay.</span><a className="textlink" href={link("finance-ledger",{financeCheck:"wrong-mode",financeState:"unpaid"})}>Review wrong-mode orders</a></li>
    <li><strong>Declined paid applications (refund review): {totals?.refundDue??0}</strong><span>Applications declined after payment require issuing a refund in Razorpay so the webhook marks them Refunded.</span><a className="textlink" href={link("finance-ledger",{financeCheck:"refund-due"})}>Review refund exceptions</a></li>
   </ul>
   <div className="actions am-actions">
    <a className="btn secondary" href={link("finance-ledger",{financeCheck:"exceptions"})}>Review all payment exceptions <ArrowRight size={15} aria-hidden="true"/></a>
    <a className="textlink" href={link("finance-batches")}>View batch reconciliation</a>
    {admin&&<a className="textlink" href={adminTarget("assignments")}>Instructor assignments and recorded payouts</a>}
   </div>
   <p className="am-note s3a-callout s3a-callout--muted">{refundNote}</p>
  </section>}
  {view==="finance-overview"&&anyPaymentFlag(flags)&&<PaymentCases flags={flags} admin={admin} filters={filters}/>}
   {view==="finance-ledger"&&<section className="panel formpanel am-card s3a-card">
   <div className="s3a-card-head">
    <div><h2>Payment ledger</h2><p>{totals?.applications??0} matching payment records. Dates show when the application was submitted.</p></div>
    <span className="s3a-badge s3a-badge--muted">{rows.length} on page {page}</span>
   </div>
   {rows.length?<><div className="actions am-actions"><a className="btn secondary" href={"/forms/admin/finance-export?"+new URLSearchParams(filters)}><Download size={16} aria-hidden="true"/> Download this page as CSV</a></div>
    <div className="student-table-wrap am-table-wrap" role="region" aria-label="Payment ledger" tabIndex={0}>
     <table className="student-table finance-table am-table"><thead><tr><th scope="col">Application</th><th scope="col">Course and batch</th><th scope="col">Fee and status</th><th scope="col">Payment references</th><th scope="col">Reconciliation</th></tr></thead>
     <tbody>{rows.map(row=>{
      const orderMode=row.payment_order_mode??null;
      const wrongMode=!!(row.payment_state==="unpaid"&&row.order_id&&(!row.payment_id||!row.payment_id.startsWith("offline:"))&&orderMode!==mode);
      const refundDue=row.review_state==="declined"&&(row.payment_state==="paid"||row.payment_state==="test_paid");
      const testMismatch=row.payment_state==="test_paid"&&mode==="live";
      return <tr key={row.id}>
       <th scope="row">{admin?<a className="textlink am-mono" href={adminTarget("applications",{application:row.id})}>{row.id}</a>:<span className="am-mono">{row.id}</span>}<small>{displayDate(row.created_at)}</small></th>
       <td>{coursesBySlug.get(row.slug)??row.slug}<small>{row.batch}</small></td>
       <td><strong>{priceText(row.amount)}</strong><small>{paymentLabels[row.payment_state as keyof typeof paymentLabels]??row.payment_state} · {reviewLabels[row.review_state]??row.review_state}</small><small>{row.billingSaved?"Billing address recorded":"No billing address recorded"}</small></td>
       <td>{labels[row.channel]}{row.order_id&&<small className="am-mono">Order {row.order_id}{orderMode?` (${orderMode} mode)`:""}</small>}{wrongMode&&<small className="error">Wrong payment mode — reset required</small>}{refundDue&&<small className="error">Declined after payment — refund review</small>}{testMismatch&&!refundDue&&<small className="error">Test payment on live checkout</small>}{row.payment_id&&<small className="am-mono">Payment {row.payment_id}</small>}</td>
       <td><LedgerAction row={row} filters={filters} admin={admin} orderMode={orderMode} currentMode={mode} refundFlow={flags.refund_flow}/></td>
      </tr>;
     })}</tbody></table>
    </div></>:<p className="mutedbox">No payment records match these filters.</p>}
   <p className="am-note s3a-callout s3a-callout--muted">{refundNote}</p>
  </section>}
  {view==="finance-batches"&&<section className="panel formpanel am-card s3a-card"><div className="s3a-card-head"><h2>Batch reconciliation</h2><span className="s3a-badge s3a-badge--muted">{batches.length} batch{batches.length===1?"":"es"}</span></div>
   {batches.length?<div className="student-table-wrap am-table-wrap" role="region" aria-label="Batch reconciliation" tabIndex={0}>
    <table className="student-table finance-table am-table"><thead><tr><th scope="col">Course and batch</th><th scope="col">Verified fees</th><th scope="col">Unpaid fees</th><th scope="col">Refunded / waived</th><th scope="col">Test payments</th></tr></thead>
     <tbody>{batches.map(batch=><tr key={batch.slug+"/"+batch.batch}>
      <th scope="row"><a className="textlink" href={link("finance-ledger",{financeCourse:batch.slug,financeBatch:batch.batch})}>{coursesBySlug.get(batch.slug)??batch.slug}</a><small>{batch.batch} · {batch.applications} applications{batch.wrongMode>0?` · ${batch.wrongMode} wrong-mode`:""}{batch.refundDue>0?` · ${batch.refundDue} refund due`:""}</small></th>
      <td>{priceText(batch.paidAmount)}<small>{batch.paid} paid</small></td>
      <td>{priceText(batch.unpaidAmount)}<small>{batch.unpaid} unpaid · {batch.awaiting} online orders</small></td>
      <td>{batch.refunded} / {batch.waived}</td><td>{priceText(batch.testAmount)}<small>{batch.testPaid} test records</small></td>
     </tr>)}</tbody>
    </table></div>:<p className="mutedbox">No batches match these filters.</p>}
   </section>}
  {view!=="finance-overview"&&(page>1||next)&&<nav className="actions am-actions" aria-label="Finance result pages">
   {page>1&&<a className="btn secondary" href={link(view,{financePage:page>2?String(page-1):""})}>Previous page</a>}
   <span>Page {page}</span>{next&&<a className="btn secondary" href={link(view,{financePage:String(page+1)})}>Next page</a>}
  </nav>}
 </section>;
}

function LedgerAction({row,filters,admin,orderMode,currentMode,refundFlow=false}:{row:FinanceRecord;filters:Record<string,string>;admin:boolean;orderMode:string|null;currentMode:"test"|"live"|null;refundFlow?:boolean}) {
 const isDay=!!cDayNumber(row.slug);
 const offlineEligible=!isDay&&row.payment_state==="unpaid"&&row.review_state!=="declined"&&!row.payment_id&&row.amount>=100;
 const canReset=admin&&row.payment_state==="unpaid"&&!row.payment_id&&!!row.order_id;
 const wrongMode=row.payment_state==="unpaid"&&!row.payment_id&&!!row.order_id&&orderMode!==currentMode;
 const refundDue=row.review_state==="declined"&&(row.payment_state==="paid"||row.payment_state==="test_paid");
 const appLink=admin?<a className="textlink" href={adminTarget("applications",{application:row.id})}>Open application &amp; history</a>:null;
 if(!offlineEligible&&!canReset){
   const refundForm=refundFlow&&admin&&(row.payment_state==="paid"||row.payment_state==="test_paid")&&row.amount>0?<RefundRequestForm id={row.id} amount={row.amount} filters={filters}/>:null;
  if(refundDue){
   return <div className="formpanel">
    <small className="error">Refund review required: application declined after payment. Issue full refund in Razorpay; webhook marks it Refunded.</small>
    <button type="button" className="btn secondary" disabled>Offline payment disabled</button>
    {appLink}
    {refundForm}
   </div>;
  }
  if(!admin&&wrongMode){
   return <div className="formpanel">
    <small className="error">Resetting wrong-mode order ({orderMode??"unknown"} mode) requires an Administrator. Ask an Admin to reset this order in Admin → Finance.</small>
    <button type="button" className="btn secondary" disabled>Reset payment order (Admin only)</button>
   </div>;
  }
  if(row.payment_state==="unpaid"&&row.review_state==="declined"){
   return <div className="formpanel">
    <small>Offline payment is disabled because review status is Declined. {admin?"Change review status on the application screen if the student should still enroll.":"Ask Admissions or an Admin to update review status before recording payment."}</small>
    <button type="button" className="btn secondary" disabled>Offline payment disabled</button>
    {appLink}
   </div>;
  }
  if(row.payment_state==="test_paid"&&currentMode==="live"){
   return <div className="formpanel">
    <small className="error">Test-mode payment does not grant live access. Offline payment and order reset are disabled; refund in Razorpay test dashboard or start a new application if needed.</small>
    {appLink}
   </div>;
  }
  const done=<small>{row.payment_state==="refunded"?"Refund recorded — offline payment and order reset disabled.":row.payment_state==="waived"?"No fee due (fee waived) — payment actions disabled.":row.payment_state==="paid"?"Payment verified — offline payment and order reset disabled.":isDay?"Managed on the full C Programming application.":"No payment action available."}</small>;
  return refundForm?<div className="formpanel">{done}{refundForm}</div>:done;
 }
 return <div className="actions am-actions">
  {canReset&&<details className="admin-detail am-detail" open={wrongMode||undefined}><summary>{wrongMode?"Reset wrong-mode order":"Reset unpaid order"}</summary>
   <form className="formpanel" method="post" action="/admin/payments/reset">
    <input type="hidden" name="id" value={row.id}/>
    {Object.entries(filters).map(([key,value])=><input type="hidden" key={key} name={key} value={value}/>)}
    <small>{wrongMode
     ?`Order ${row.order_id} was created in ${orderMode??"unknown"} mode while checkout is ${currentMode??"disabled"}. Resetting clears this order so the student can start a fresh checkout.`
     :`Clears stuck unpaid order ${row.order_id} so the student can create a fresh checkout order.`}</small>
    <label>Reason (optional)<input name="reason" maxLength={120} placeholder={wrongMode?"Wrong payment mode":"Stuck unpaid order"}/></label>
    <button className="btn secondary">Reset payment order</button>
   </form>
  </details>}
  {!admin&&wrongMode&&<div className="formpanel">
   <small className="error">Resetting wrong-mode order ({orderMode??"unknown"} mode) requires an Administrator. Ask an Admin to reset this order in Admin → Finance.</small>
   <button type="button" className="btn secondary" disabled>Reset payment order (Admin only)</button>
  </div>}
  {offlineEligible&&<details className="admin-detail am-detail"><summary>Record offline payment</summary>
   <form className="formpanel" method="post" action="/forms/admin/control/offline-payment">
    <input type="hidden" name="id" value={row.id}/><input type="hidden" name="returnFinance" value="yes"/>
    {!admin&&<input type="hidden" name="staff" value="yes"/>}
    {Object.entries(filters).map(([key,value])=><input type="hidden" key={key} name={key} value={value}/>)}
    <label>Verified reference<input name="reference" minLength={3} maxLength={64} required/></label>
    <label>Received amount (₹)<input type="number" name="amount" min={1} step=".01" defaultValue={row.amount/100} required/></label>
    <small>Enter a payment already received and independently verified. Saving accepts the application and grants class access.</small>
    <button className="btn secondary">Save verified payment</button>
   </form>
  </details>}
  {!offlineEligible&&row.payment_state==="unpaid"&&row.review_state==="declined"&&<small>Offline payment disabled (application declined — update review status on the application screen first).</small>}
 </div>;
}
