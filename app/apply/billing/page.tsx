import "@/app/s3-public-apply.css";
import {StudentPrivacyConsent} from "@/app/student-privacy-consent";
import {ArrowRight} from "lucide-react";
import {Frame} from "@/app/ui";
import {priceText} from "@/lib/admin-controls";
import {batchCode,courseIdFor} from "@/lib/ids";
import {publicCourseTitle} from "@/lib/programme";
import {checkoutUrl,getBillingAddress,checkoutStatus} from "@/lib/billing";
import {CheckoutProgress,CheckoutSummary,requireCheckout} from "../checkout-ui";

export const dynamic="force-dynamic";
export const metadata={title:"Billing address",referrer:"same-origin",robots:{index:false,follow:false}};

export default async function BillingPage({searchParams}:{searchParams:Promise<{ref?:string;error?:string}>}){
 const p=await searchParams;
 const {row,id}=await requireCheckout(p.ref);
 const [billing,status]=await Promise.all([getBillingAddress(id),checkoutStatus(row)]);
 const title=status.course?.title??row.slug;
 const [displayCourseId,batchInfo]=await Promise.all([courseIdFor(row.slug,title),batchCode(row.slug,row.batch,title)]);
 return <Frame><section className="wrap s3-checkout-wrap prose checkout-page">
  <div className="s3-checkout-head">
   <div><span className="k-step-pill">Step 2 of 3 · Billing address</span></div>
   <h1>Billing address</h1>
   <p>Your application is saved. Add the address for your payment record, then continue to payment.</p>
   <CheckoutProgress step={2}/>
  </div>
  <div className="s3-two-col">
   <div className="s3-two-col-main">
    {!status.available&&<p className="mutedbox">{status.message}</p>}
    <form className="panel formpanel s3-card" action="/apply/billing/save" method="post" aria-label="Billing address">
     <h2>Billing details</h2>
     {p.error==="consent"&&<p className="error" role="alert">Read the Student Privacy Notice and confirm your consent before saving.</p>}
     {p.error==="invalid"&&<p className="error" role="alert">Check the billing details and enter a valid 6-digit Indian PIN code.</p>}
     {p.error==="retry"&&<p className="error" role="alert">We couldn’t save the address. Please try again.</p>}
     <input type="hidden" name="ref" value={id}/>
     <label>Billing name<input name="name" autoComplete="billing name" required minLength={2} maxLength={100} defaultValue={billing?.name??row.name}/></label>
     <label>Address line 1<input name="addressLine" autoComplete="billing address-line1" required minLength={4} maxLength={180} defaultValue={billing?.addressLine}/></label>
     <label>Address line 2 <span className="apply-optional">Optional</span><input name="addressExtra" autoComplete="billing address-line2" maxLength={150} defaultValue={billing?.addressExtra}/></label>
     <div className="portal-fields">
      <label>City<input name="city" autoComplete="billing address-level2" required minLength={2} maxLength={80} defaultValue={billing?.city}/></label>
      <label>State or union territory<input name="state" autoComplete="billing address-level1" required minLength={2} maxLength={80} defaultValue={billing?.state}/></label>
      <label>PIN code<input name="pin" autoComplete="billing postal-code" inputMode="numeric" pattern="[1-9][0-9]{5}" required maxLength={6} defaultValue={billing?.pin}/></label>
      <label>Country<input value="India" autoComplete="billing country-name" readOnly/></label>
     </div>
     <StudentPrivacyConsent>I consent to Short Course Studio saving my billing name and address for this payment record and using them to respond to billing or refund questions.</StudentPrivacyConsent>
     <div className="actions"><button className="btn primary">Continue to payment <ArrowRight size={16} aria-hidden="true"/></button><a className="btn secondary" href={checkoutUrl("receipt",id)}>View application status</a></div>
    </form>
   </div>
   <div className="s3-two-col-aside">
    <CheckoutSummary course={status.course?publicCourseTitle(status.course):"Short course"} batch={row.batch} fee={priceText(status.amount)} id={id}/>
    <p className="mutedbox">Course ID <strong className="s3-mono-val">{displayCourseId}</strong> · Batch ID <strong className="s3-mono-val">{batchInfo.code}</strong></p>
   </div>
  </div>
 </section></Frame>;
}
