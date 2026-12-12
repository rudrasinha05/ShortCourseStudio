import "@/app/s3-public-apply.css";
import {redirect} from "next/navigation";
import {LockKeyhole} from "lucide-react";
import {Frame} from "@/app/ui";
import {priceText} from "@/lib/admin-controls";
import {publicCourseTitle} from "@/lib/programme";
import {checkoutStatus,checkoutUrl,getBillingAddress} from "@/lib/billing";
import {CheckoutProgress,CheckoutSummary,requireCheckout} from "../checkout-ui";
import PaymentCheckout from "../payment-checkout";
import {acquireSeatHold,holdMessage} from "@/lib/payment-lifecycle";
import {flagEnabled} from "@/lib/feature-flags";
import {db} from "@/lib/enrollment";
import {LivePaymentStatus} from "../live-payment-status";

export const dynamic="force-dynamic";
export const metadata={title:"Course payment",referrer:"same-origin",robots:{index:false,follow:false}};

export default async function PaymentPage({searchParams}:{searchParams:Promise<{ref?:string}>}){
 const {row,id,token}=await requireCheckout((await searchParams).ref);
 const [billing,status]=await Promise.all([getBillingAddress(id),checkoutStatus(row)]);
 if(!billing)redirect(checkoutUrl("billing",id));
 const receipt=checkoutUrl("receipt",id),fee=priceText(status.amount);
 // Seat hold (flag seat_hold, default OFF): null when the flag is off, so nothing below changes.
 const hold=status.available&&status.mode?await acquireSeatHold(row):null;
 const holdText=hold?holdMessage(hold):"";
 // Live status refresh (flag payment_live_status, default OFF): renders nothing when off.
 const live=await flagEnabled(db(),"payment_live_status");
 return <Frame><section className="wrap s3-checkout-wrap prose checkout-page">
  <div className="s3-checkout-head">
   <div><span className="k-step-pill">Step 3 of 3 · Payment</span></div>
   <h1>Course payment</h1>
   <p>Review your fee and continue with your preferred payment method.</p>
   <CheckoutProgress step={3}/>
  </div>
  <div className="s3-two-col">
   <div className="s3-two-col-main">
    <section className="panel formpanel s3-card" aria-labelledby="checkout-heading"><h2 id="checkout-heading">Payment options</h2>
     {live&&<LivePaymentStatus id={id} receipt={receipt}/>}
     {holdText&&<p role={hold?.state==="full"?"alert":"status"} className={hold?.state==="full"?"error":"mutedbox"}>{holdText}</p>}
     {status.available&&status.mode&&hold?.state!=="full"?<PaymentCheckout id={id} token={token} mode={status.mode} fee={fee} receipt={receipt}/>:status.wrongMode?<>
      <div role="alert" className="error">
       <p><strong>Checkout order needs a reset before payment.</strong></p>
       <p>{status.message}</p>
       <div className="actions">
        <a className="btn secondary" href={"/apply/payment?ref="+encodeURIComponent(id)}>Check checkout again</a>
        <a className="btn secondary" href="/contact">Contact support</a>
        <a className="textlink" href="/help">Help &amp; support</a>
       </div>
      </div>
     </>:<>
      <div role="status" className="mutedbox">
       <p>{status.message}</p>
       <div className="actions">
        <a className="btn secondary" href={"/apply/payment?ref="+encodeURIComponent(id)}>Check again</a>
        <a className="textlink" href="/contact">Contact support</a>
        <a className="textlink" href="/help">Help &amp; support</a>
       </div>
      </div>
      <ul className="checkout-method-list" aria-label="Supported methods when checkout is enabled"><li>UPI</li><li>Debit and credit cards</li><li>Net banking</li><li>Wallets</li></ul>
     </>}
     <p className="checkout-safety"><LockKeyhole size={15} aria-hidden="true"/> Payment details are entered only in Razorpay checkout.</p>
     <p className="checkout-terms">By paying, you agree to the <a className="textlink" href="/terms">Terms &amp; conditions</a> and the <a className="textlink" href="/refund-policy">Cancellation &amp; refund policy</a>.</p>
     <div className="actions"><a className="btn secondary" href={receipt}>View application status</a></div>
    </section>
   </div>
   <div className="s3-two-col-aside">
    <CheckoutSummary course={status.course?publicCourseTitle(status.course):"Short course"} batch={row.batch} fee={fee} id={id}/>
    <section className="panel formpanel s3-card" aria-labelledby="billing-summary"><h2 id="billing-summary">Bill to</h2><p>{billing.name}<br/>{billing.addressLine}{billing.addressExtra&&<><br/>{billing.addressExtra}</>}<br/>{billing.city}, {billing.state} {billing.pin}, India</p><a className="textlink" href={checkoutUrl("billing",id)}>Edit billing address</a></section>
   </div>
  </div>
 </section></Frame>;
}
