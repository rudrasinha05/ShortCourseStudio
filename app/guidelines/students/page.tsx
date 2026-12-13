import "@/app/public-restyle.css";
import "@/app/s3-public-apply.css";
import {Frame} from "@/app/ui";
import {publicPageMetadata} from "@/lib/seo";

export const metadata=publicPageMetadata({
 title:"Student Guidelines",
 description:"Guidelines for students before enrolling, during five-day live classes and labs, and for project completion and support.",
 path:"/guidelines/students",
});

export default function StudentGuidelines() {
 return <Frame><section className="wrap s3-policy-wrap prose info-page guidelines">
  <div className="s3-page-head"><div><span className="eyebrow">STUDENT GUIDE</span><h1>Student Guidelines</h1><p>What to expect before you enroll, during live sessions and labs, and when completing your course.</p></div></div>
  <section className="s3-card">
   <h2>Before you enroll</h2>
   <ol className="s3-guide-list">
    <li><span className="s3-guide-num" aria-hidden="true">01</span><div><strong>Choose a suitable course.</strong> Review the syllabus, level, prerequisites, schedule, delivery mode, tools and final-project expectations.</div></li>
    <li><span className="s3-guide-num" aria-hidden="true">02</span><div><strong>Apply with accurate details.</strong> Use your correct name and contact information. Keep your application reference and private tracking code for status checks and support.</div></li>
    <li><span className="s3-guide-num" aria-hidden="true">03</span><div><strong>Check your batch confirmation.</strong> Use the application tracker to check your status. Once class access is enabled, follow the schedule and joining instructions for your batch.</div></li>
    <li><span className="s3-guide-num" aria-hidden="true">04</span><div><strong>Follow official payment instructions.</strong> Where a fee applies, check the amount and deadline, keep your receipt, and review any cancellation, refund or batch-transfer terms before paying.</div></li>
    <li><span className="s3-guide-num" aria-hidden="true">05</span><div><strong>Prepare for the first session.</strong> Set up your laptop, internet connection, required accounts and software. Contact the coordinator in advance for technical or accessibility support.</div></li>
   </ol>
  </section>
  <section className="s3-card">
   <h2>During the course</h2>
   <ol className="s3-guide-list">
    <li><span className="s3-guide-num" aria-hidden="true">01</span><div><strong>Participate in sessions and guided labs.</strong> Join on time and complete the practical exercises. If you miss a session, check for a recording and ask the instructor about make-up work.</div></li>
    <li><span className="s3-guide-num" aria-hidden="true">02</span><div><strong>Follow your batch’s assignment instructions.</strong> Open My courses in the Student Portal and check the day-wise assignment links when provided. Use the specified format, submission channel and deadline. Keep a copy of your work and check with your instructor if any instructions are unclear.</div></li>
    <li><span className="s3-guide-num" aria-hidden="true">03</span><div><strong>Complete the final project listed on your course page.</strong> Check the required deliverables and be ready to explain your approach and results. For Python for Data Analytics, prepare a reproducible notebook with cleaned data, charts and three evidence-backed findings, and explain one limitation.</div></li>
    <li><span className="s3-guide-num" aria-hidden="true">04</span><div><strong>Observe academic integrity.</strong> Credit external code, datasets and other sources. When group work is permitted, identify your contribution. Follow the course’s rules on collaboration and AI tools.</div></li>
    <li><span className="s3-guide-num" aria-hidden="true">05</span><div><strong>Respect participants’ privacy.</strong> Communicate professionally and obtain permission before sharing recordings, screenshots, personal information or someone else’s work.</div></li>
   </ol>
  </section>
  <section className="s3-card">
   <h2>Completion and support</h2>
   <ol className="s3-guide-list">
    <li><span className="s3-guide-num" aria-hidden="true">01</span><div><strong>Check completion requirements.</strong> If a certificate is offered, confirm the applicable attendance, submission and assessment requirements and the name to appear on it.</div></li>
    <li><span className="s3-guide-num" aria-hidden="true">02</span><div><strong>Use the designated support channel.</strong> Contact the programme coordinator for application, access or payment questions and your instructor for coursework. Share your application reference when relevant and keep tracking codes, passwords, one-time codes and payment credentials private.</div></li>
   </ol>
  </section>
  <div className="portal-links s3-policy-footer"><a className="btn primary" href="/courses">Explore courses</a><a className="btn secondary" href="/apply">Apply or track an application</a><a className="btn secondary" href="/help">Help &amp; support</a></div>
 </section></Frame>;
}
