import "@/app/public-restyle.css";
import "@/app/s3-public-apply.css";
import {Frame} from "@/app/ui";
import {PolicyText} from "@/app/policy-text";
import {getSiteContent} from "@/lib/admin-controls";
import {INSTITUTE,SITE_NAME} from "@/lib/programme";
import {publicPageMetadata} from "@/lib/seo";

export const dynamic="force-dynamic";
export const metadata=publicPageMetadata({
 title:"Terms and conditions",
 description:"Terms and conditions covering applications, course fees, Razorpay payments, live class access, certificates and student conduct.",
 path:"/terms",
});
export default async function Terms(){
 const {terms}=await getSiteContent();
 return <Frame><section className="wrap s3-policy-wrap prose info-page">
  <div className="s3-page-head"><div><span className="eyebrow">POLICIES</span><h1>Terms &amp; conditions</h1><p>Applies when you apply for, pay for or attend a course offered by {SITE_NAME} at {INSTITUTE}.</p></div></div>
  <div className="s3-policy-card">
   {terms?<div className="s3-policy-block"><PolicyText text={terms}/></div>:<>
    <div className="s3-policy-block"><p>These terms apply when you apply for, pay for or attend a course offered by {SITE_NAME} at {INSTITUTE}.</p></div>
    <div className="s3-policy-block"><h2>Applications</h2><p>Give accurate details in your application. One application is accepted per email address for each batch. The organiser reviews applications and may decline an application that is incomplete or does not meet the course prerequisites.</p></div>
    <div className="s3-policy-block"><h2>Fees and payment</h2><p>The course fee is shown in Indian rupees before you pay. Eligible GL Bajaj students receive a ₹0 fee waiver once their institutional college ID is verified by an administrator. Online payments are processed by Razorpay. This website does not receive or store your card, bank or UPI details. For paid applications, enrollment and class access are confirmed after the required payment is verified.</p></div>
    <div className="s3-policy-block"><h2>Classes and schedule</h2><p>The batch schedule and delivery mode are shown on the course page. If the organiser changes a class time or delivery mode, the update is posted in the Student Portal. Class and recording links are for enrolled students only and must not be shared.</p></div>
    <div className="s3-policy-block"><h2>Certificates</h2><p>Certificates are issued according to each course&rsquo;s attendance and assessment records. Anyone with a certificate number can check its validity on the certificate verification page.</p></div>
    <div className="s3-policy-block"><h2>Conduct</h2><p>Treat instructors and other students with respect. The organiser may remove class access for misuse of class links, recordings or the portal.</p></div>
   </>}
   <div className="s3-policy-block"><h2>Cancellations and refunds</h2><p>See the <a className="textlink" href="/refund-policy">Cancellation &amp; refund policy</a> and <a className="textlink" href="/privacy">Student Privacy Notice</a>.</p></div>
   <div className="s3-policy-block"><h2>Contact</h2><p>Questions about these terms can be sent to the organiser through the <a className="textlink" href="/contact">Contact us</a> page or <a className="textlink" href="/student?view=support">Student Support</a>.</p></div>
  </div>
 </section></Frame>;
}
