import "@/app/public-restyle.css";
import "@/app/s3-public-apply.css";
import {Frame} from "@/app/ui";
import {getSiteContent} from "@/lib/admin-controls";
import {INSTITUTE} from "@/lib/programme";
import {publicPageMetadata} from "@/lib/seo";

export const dynamic="force-dynamic";
export const metadata=publicPageMetadata({
 title:"Frequently asked questions",
 description:"Answers about student and faculty sign-up, GL Bajaj college ID fee waivers, applications, Razorpay payments and live classes.",
 path:"/faq",
});
const questions=[
 ["How do I sign up as a student?","Choose Student Login, then Create account or Continue with Google if configured. A Complete Profile popup opens for new accounts. You can update your profile later."],
 ["How do faculty members sign up?","Open Faculty Login and register with an account or the available social sign-in method. Complete the private faculty profile popup. Teaching access still needs verified email and an active matching faculty record approved by the administrator."],
 ["How long are Short Course Studio courses?","Course length depends on the course and is set by its instructor. The total hours and number of days are shown on each course page. Any separate institutional programme may have a different schedule."],
 ["When can I apply?","Only after the organiser announces and opens the batch. A published course listing alone does not mean its application window is open."],
 ["Are courses free for GL Bajaj students?","Yes, eligible GL Bajaj students can receive a ₹0 course fee after their college ID is reviewed and verified by an administrator. Simply choosing GL Bajaj or uploading an ID does not activate the waiver."],
 ["How do I upload my GL Bajaj college ID?","After student sign-up, select GL Bajaj in the Complete Profile popup and upload your current institutional ID (JPG, PNG, WebP or PDF, up to 4 MB). You can return to Edit your complete profile later."],
 ["What if my college ID is still pending or rejected?","A pending or rejected ID is not eligible for free enrollment. You can update the ID from your profile and request review again. The normal fee applies unless you have already been verified."],
 ["What happens after my college ID is approved?","When you apply to an open batch using the verified student account and matching email, the fee is ₹0. You skip billing and payment, receive an application record, and can open the course from My courses."],
 ["Do students from other colleges pay?","Yes. External students see the fee specified for each announced batch, and complete normal billing and Razorpay checkout when payment is enabled."],
 ["Does submitting a paid application reserve a seat?","No. A paid application is recorded first. Enrollment is confirmed only after the required payment is verified. Never share your payment reference or password publicly."],
 ["Where can I check my application status?","Sign in to Student Portal → My applications. Keep the application reference and private tracking code to recover older records."],
 ["Can I join a course with Google sign-in?","Yes, when Google sign-in is configured for the Student Portal. Google sign-in does not automatically verify your college or exempt course fees."],
 ["How do I join live classes and access recordings?","Open Student Portal → My courses after your enrollment is confirmed. Class timings, online meeting links, recordings, and resources appear when provided."],
 ["What is the difference between Regular and Exclusive courses?","Regular courses focus on one subject module in sessions planned by the instructor. Exclusive courses offer intensive guided learning across five related modules in one course."],
 ["Can I update my mobile number or academic details?","Yes. Open My profile → Edit your complete profile. Replacing a GL Bajaj ID starts a fresh administrator review."],
 ["What if payment fails or I need support?","Use My applications to inspect payment status or retry checkout when available. For help with an application, use Student Portal → Support or the Help page."]
];
export default async function FAQ(){
 const {faq,contact,phone,address}=await getSiteContent();
 return <Frame><section className="wrap s3-page-wrap prose info-page">
  <div className="s3-page-head"><div><span className="eyebrow">STUDENT GUIDE</span><h1>Frequently asked questions</h1><p>Answers about applying, payment, and joining a course.</p></div></div>
  <div className="s3-two-col">
   <div className="s3-two-col-main">
    <div className="info-questions">{questions.map(([question,answer])=><details className="panel portal-panel portal-details" key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>
    {faq&&<section className="panel portal-panel s3-card"><h2>Programme notes</h2><p className="info-preline">{faq}</p></section>}
   </div>
   <aside className="s3-two-col-aside" aria-label="Contact and help">
    <div className="s3-card">
     <h2>Contact us</h2>
     <dl className="s3-kv-dl">
      <div><dt>Email</dt><dd>{contact?<a className="textlink" href={"mailto:"+contact}>{contact}</a>:<a className="textlink" href="/student?view=support">Student Support</a>}</dd></div>
      {phone&&<div><dt>Phone</dt><dd><a className="textlink" href={"tel:"+phone.replace(/[^+0-9]/g,"")}>{phone}</a></dd></div>}
      <div><dt>Address</dt><dd>{address||INSTITUTE+", Greater Noida"}</dd></div>
     </dl>
     <div className="portal-links"><a className="btn primary" href="/help">Get help</a><a className="btn secondary" href="/contact">Contact us</a></div>
     <p className="s3-hint">We will never ask for your password, tracking code, or UPI PIN.</p>
    </div>
    <div className="s3-card s3-card-mint">
     <h3>Course questions</h3>
     <p>Not sure which course fits best? Browse the full syllabus list with prerequisites and fees.</p>
     <a className="btn secondary" href="/courses">Explore courses</a>
    </div>
   </aside>
  </div>
 </section></Frame>;
}
