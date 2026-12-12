import "@/app/public-restyle.css";
import "@/app/s3-public-apply.css";
import {getSiteContent} from "@/lib/admin-controls";
import {STUDENT_PRIVACY_VERSION} from "@/lib/student-privacy";
import {Frame} from "@/app/ui";
import {publicPageMetadata} from "@/lib/seo";

export const dynamic="force-dynamic";
export const metadata=publicPageMetadata({
 title:"Student Privacy Notice",
 description:"How Short Course Studio collects, stores and protects student account, college ID, application and billing information.",
 path:"/privacy",
});

export default async function Privacy() {
 const {contact} = await getSiteContent();
 return <Frame><section className="wrap s3-policy-wrap prose info-page">
  <div className="s3-page-head">
   <div>
    <span className="k-pill muted">Updated <time dateTime={STUDENT_PRIVACY_VERSION}>2 December 2026</time></span>
    <h1>Student Privacy Notice</h1>
    <p>Short Course Studio uses your information to run your student account, process course applications and manage your enrollment. We treat your account, application and billing information as confidential and limit access to people and services that need it for the purposes below.</p>
   </div>
  </div>
  <div className="s3-policy-card">
   <section className="s3-policy-block">
    <h2>Account and student profile</h2>
    <p>We use your name, username and email to create and identify your account. Passwords are stored as salted hashes. If you sign in with Google, we use your verified email and Google account identifier to sign you in. We use your mobile number for verification where available, and your college, programme and year of study to maintain your student profile.</p>
    <p>GL Bajaj students may upload a college ID for fee-waiver review. Upload is optional. The document is stored privately and is available only to authorised administrators reviewing eligibility.</p>
   </section>
   <section className="s3-policy-block">
    <h2>Applications and course communication</h2>
    <p>We use the contact and academic details you provide, any answers requested for your batch, and your application and enrollment status to review your submission, manage class access and respond to support requests. Keep your application reference and private tracking code safe.</p>
    <p>Optional interests, skills and experience can help match you with courses. You can change or clear your preferences in the Student Portal. Enrolled students may receive class reminders by email. WhatsApp reminders use the number you opt in with and can be turned off in Student Portal under Help &amp; support.</p>
   </section>
   <section className="s3-policy-block">
    <h2>Billing and payments</h2>
    <p>We save the billing name and address against your application for the payment record. Short Course Studio records the fee, payment status and transaction references to reconcile payments, manage enrollment and respond to payment or refund questions.</p>
    <p>When online payment is available, you enter payment credentials in Razorpay checkout. Short Course Studio does not ask for or store your card number, bank login credentials or UPI PIN.</p>
   </section>
   <section className="s3-policy-block">
    <h2>Your consent and choices</h2>
    <p>When you save your student profile, submit an application or save a billing address, we ask you to confirm that you are sharing those details for the purposes described here. You can leave optional information blank. If you choose not to provide the required details and consent, we cannot complete that step.</p>
    <p>Contact the organiser to ask about your data, request a correction or deletion, withdraw consent, raise a privacy concern or ask about a payment. If your request concerns a course, include your application reference. Keep your private tracking code and payment credentials to yourself.</p>
    <p>{contact?<a className="textlink" href={"mailto:"+contact}>Email the organiser</a>:<>Use the <a className="textlink" href="/contact">Contact us</a> page or visit <a className="textlink" href="/help">Help &amp; support</a>.</>}</p>
   </section>
  </div>
  <div className="portal-links s3-policy-footer"><a className="btn secondary" href="/terms">Terms &amp; conditions</a><a className="btn secondary" href="/refund-policy">Cancellation &amp; refunds</a><a className="btn secondary" href="/contact">Contact us</a></div>
 </section></Frame>;
}
