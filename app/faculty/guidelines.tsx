import "@/app/s3-faculty-staff.css";

export function FacultyGuidelines() {
 return <section className="panel portal-panel guidelines faculty-guidelines k-fs-guidelines" aria-label="Faculty guidelines">
  <div className="k-fs-commitments" aria-label="Core commitments">
   <div className="k-fs-commitment-pill"><span className="k-fs-commitment-check" aria-hidden="true">✓</span><div><strong>Practical, structured format</strong>Clear sessions with defined outcomes and tested labs.</div></div>
   <div className="k-fs-commitment-pill"><span className="k-fs-commitment-check" aria-hidden="true">✓</span><div><strong>Transparent assessment</strong>Clear submission rules, attendance tracking and timely feedback.</div></div>
   <div className="k-fs-commitment-pill"><span className="k-fs-commitment-check" aria-hidden="true">✓</span><div><strong>Participant privacy</strong>Approved channels for records and strict protection of student data.</div></div>
  </div>
  <div className="k-fs-guideline-card">
   <div className="k-fs-guideline-head">
    <h3>Faculty enrolling as participants</h3>
    <span className="k-fs-chip neutral">5 checkpoints</span>
   </div>
   <ol>
    <li><div><strong>Review the course fit and workload.</strong> Check the learning outcomes, prerequisites, lab requirements and project expectations against your professional development goals and teaching schedule.</div></li>
    <li><div><strong>Provide accurate enrollment details.</strong> Enter your institution, department and designation when requested. Keep your application reference and follow the official confirmation and joining instructions.</div></li>
    <li><div><strong>Prepare for practical work.</strong> Set up the required tools and accounts. Obtain permission before using institutional data or student information in an exercise or project.</div></li>
    <li><div><strong>Follow the submission and completion requirements.</strong> Use the assignment instructions and final-project brief for your course. If a certificate is offered, confirm the details to appear on it.</div></li>
    <li><div><strong>Check permissions before reusing course materials.</strong> Verify what you may share, adapt or redistribute before using slides, notebooks, datasets or templates in your teaching.</div></li>
   </ol>
  </div>
  <div className="k-fs-guideline-card">
   <div className="k-fs-guideline-head">
    <h3>Faculty teaching or mentoring a batch</h3>
    <span className="k-fs-chip">6 responsibilities</span>
   </div>
   <ol>
    <li><div><strong>Share expectations before the batch begins.</strong> Publish the learning outcomes, session plan, prerequisites, lab setup, assignment schedule and final-project deliverables. If submitting a course proposal, include total hours, number of days, required tools and the learning outcome or final project. Submit the proposal for administrator review before it appears in the catalogue.</div></li>
    <li><div><strong>Check materials and assignment links.</strong> Test lab instructions, sample files and exercises. Make sure each assignment is listed under the correct day and batch and that enrolled participants can open it.</div></li>
    <li><div><strong>Specify assignment and final-project requirements.</strong> State what participants must submit, the format, where and when to submit it, and how it will be assessed. Share the applicable rules on late work, collaboration and AI tools. Specify any required demonstration, walkthrough or supporting evidence.</div></li>
    <li><div><strong>Track attendance, progress and submissions.</strong> Apply the approved criteria consistently. Document authorised extensions, make-up work and exceptions with the coordinator.</div></li>
    <li><div><strong>Provide feedback and confirm completion.</strong> Explain what participants completed and where they can improve. Report completion status to the programme team for any certificate processing.</div></li>
    <li><div><strong>Protect participant data and escalate issues promptly.</strong> Use approved channels for records and submissions. Obtain permission for recordings or reuse of participant work. Refer schedule changes, unresolved access issues, conduct concerns and assessment disputes to the coordinator.</div></li>
   </ol>
  </div>
 </section>;
}
