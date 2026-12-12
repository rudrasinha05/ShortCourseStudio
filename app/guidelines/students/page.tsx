import "@/app/public-restyle.css";
import {Frame} from "@/app/ui";
import {publicPageMetadata} from "@/lib/seo";

export const metadata=publicPageMetadata({
 title:"Student Guidelines",
 description:"Guidelines for students before enrolling, during five-day live classes and labs, and for project completion and support.",
 path:"/guidelines/students",
});

export default function StudentGuidelines() {
 return <Frame><section className="wrap narrow prose info-page guidelines">
  <span className="eyebrow">STUDENT GUIDE</span>
  <h1>Student Guidelines</h1>
  <h2>Before you enroll</h2>
  <ol>
   <li><strong>Choose a suitable course.</strong> Review the syllabus, level, prerequisites, schedule, delivery mode, tools and final-project expectations.</li>
   <li><strong>Apply with accurate details.</strong> Use your correct name and contact information. Keep your application reference and private tracking code for status checks and support.</li>
   <li><strong>Check your batch confirmation.</strong> Use the application tracker to check your status. Once class access is enabled, follow the schedule and joining instructions for your batch.</li>
   <li><strong>Follow official payment instructions.</strong> Where a fee applies, check the amount and deadline, keep your receipt, and review any cancellation, refund or batch-transfer terms before paying.</li>
   <li><strong>Prepare for the first session.</strong> Set up your laptop, internet connection, required accounts and software. Contact the coordinator in advance for technical or accessibility support.</li>
  </ol>
  <h2>During the course</h2>
  <ol>
   <li><strong>Participate in sessions and guided labs.</strong> Join on time and complete the practical exercises. If you miss a session, check for a recording and ask the instructor about make-up work.</li>
   <li><strong>Follow your batch’s assignment instructions.</strong> Open My courses in the Student Portal and check the day-wise assignment links when provided. Use the specified format, submission channel and deadline. Keep a copy of your work and check with your instructor if any instructions are unclear.</li>
   <li><strong>Complete the final project listed on your course page.</strong> Check the required deliverables and be ready to explain your approach and results. For Python for Data Analytics, prepare a reproducible notebook with cleaned data, charts and three evidence-backed findings, and explain one limitation.</li>
   <li><strong>Observe academic integrity.</strong> Credit external code, datasets and other sources. When group work is permitted, identify your contribution. Follow the course’s rules on collaboration and AI tools.</li>
   <li><strong>Respect participants’ privacy.</strong> Communicate professionally and obtain permission before sharing recordings, screenshots, personal information or someone else’s work.</li>
  </ol>
  <h2>Completion and support</h2>
  <ol>
   <li><strong>Check completion requirements.</strong> If a certificate is offered, confirm the applicable attendance, submission and assessment requirements and the name to appear on it.</li>
   <li><strong>Use the designated support channel.</strong> Contact the programme coordinator for application, access or payment questions and your instructor for coursework. Share your application reference when relevant and keep tracking codes, passwords, one-time codes and payment credentials private.</li>
  </ol>
  <div className="portal-links"><a className="btn primary" href="/courses">Explore courses</a><a className="btn secondary" href="/apply">Apply or track an application</a><a className="btn secondary" href="/help">Help &amp; support</a></div>
 </section></Frame>;
}
