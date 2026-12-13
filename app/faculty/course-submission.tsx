import {type Faculty,teachingDays} from "@/lib/portals";
import {CourseIdentification,CurriculumFields} from "./submission-fields";

const pdf="application/pdf,.pdf";
export function CourseSubmission({faculty}:{faculty:Faculty}){
 return <section className="panel formpanel faculty-proposal-form" aria-labelledby="submission-form-title">
  <header className="faculty-proposal-heading">
   <div><h3 id="submission-form-title">Faculty Course Submission Form</h3><p>Choose how to submit your course for academic review.</p></div>
   <a className="btn secondary" href="/faculty/course-submission-form">Download fillable PDF</a>
  </header>
  <details className="portal-details faculty-proposal-part">
   <summary>Upload a completed PDF form</summary>
   <form action="/forms/faculty/proposal" method="post" encType="multipart/form-data" className="formpanel">
    <input type="hidden" name="submissionMode" value="pdf"/>
    <p>Enter the course details below so the review team can identify your submission. Each PDF can be up to 2 MB.</p>
    <CourseIdentification/>
    <label>Completed Faculty Course Submission Form<input type="file" name="submissionPdf" accept={pdf} required/></label>
    <label>Syllabus PDF<input type="file" name="syllabus" accept={pdf} required/></label>
    <label>Assignment list PDF<input type="file" name="assignmentsPdf" accept={pdf} required/></label>
    <button className="btn primary">Submit PDF package for review</button>
   </form>
  </details>
  <details className="portal-details faculty-proposal-part">
   <summary>Fill out the form online</summary>
   <form action="/forms/faculty/proposal" method="post" encType="multipart/form-data" className="formpanel">
    <input type="hidden" name="submissionMode" value="online"/>
    <section className="faculty-proposal-part">
     <h4>01 Course information</h4>
     <div className="portal-fields">
      <label>Faculty name<input name="facultyName" defaultValue={faculty.name} maxLength={120} required/></label>
      <label>Email ID<input name="email" type="email" defaultValue={faculty.email} maxLength={254} required/></label>
      <label>Phone number<input name="phone" type="tel" maxLength={32}/></label>
      <label>Currently working at<input name="employer" maxLength={160}/></label>
      <label>Highest qualification<input name="qualification" defaultValue={faculty.qualification} maxLength={160}/></label>
     </div>
     <CourseIdentification/>
     <div className="portal-fields">
      <label>Prerequisites<input name="level" required minLength={2} maxLength={80} placeholder="Enter None if there are no prerequisites"/></label>
      <label>Total hours<input name="hours" type="number" min="0.25" max="500" step="0.25" required/></label>
      <label>Number of days<input name="daysCount" type="number" min="1" max="365" required/></label>
      <label>Mode of delivery<select name="delivery"><option>Online</option><option>Offline</option><option>Hybrid</option></select></label>
     </div>
    </section>
    <section className="faculty-proposal-part"><h4>02 Course overview</h4>
     <label>Course purpose, scope and relevance (50–100 words)<textarea name="summary" rows={4} required minLength={2} maxLength={800}/></label>
    </section>
    <section className="faculty-proposal-part"><h4>03 What will students gain from this course?</h4>
     {teachingDays.map(day=><label key={day}>CO{day}<textarea name={"co"+day} rows={2} maxLength={350} required/></label>)}
    </section>
    <section className="faculty-proposal-part"><h4>04 Detailed course curriculum</h4>
     <p>Enter theory and practical hours for each unit. Together they must equal the course total.</p><CurriculumFields hours/>
    </section>
    <section className="faculty-proposal-part"><h4>05 Practical implementation and deliverables</h4>
     <label>Software / tools required<input name="tools" required minLength={2} maxLength={250}/></label>
     <label>Hardware / lab requirements<textarea name="hardware" rows={2} maxLength={500}/></label>
     <label>Hands-on activities<textarea name="activities" rows={2} maxLength={600}/></label>
     <label>Mini-project / case study (if applicable)<textarea name="project" rows={2} maxLength={600}/></label>
     <label>Expected final student deliverable<textarea name="outcome" required minLength={2} maxLength={300} rows={2}/></label>
     <label>Learning resources provided<textarea name="resources" rows={2} maxLength={500}/></label>
     <div className="portal-fields">
      <label>Supporting syllabus PDF (optional)<input name="syllabus" type="file" accept={pdf}/></label>
      <label>Assignment list PDF<input name="assignmentsPdf" type="file" accept={pdf} required/></label>
     </div><p>Submit the assignment list as a separate PDF. Each upload can be up to 2 MB.</p>
    </section>
    <section className="faculty-proposal-part"><h4>06 Faculty supporting credentials</h4><p>For internal verification only.</p>
     <label>Relevant project or previous work<input name="work" maxLength={500}/></label>
     <label>GitHub / portfolio / demonstration<input name="portfolio" maxLength={500}/></label>
     <label>Relevant publication or certification<input name="credential" maxLength={500}/></label>
    </section>
    <section className="faculty-proposal-part"><h4>07 Submission and approval</h4>
     <div className="portal-fields">
      <label>Submitted by (type your name)<input name="signedBy" defaultValue={faculty.name} maxLength={120} required/></label>
      <label>Submission date<input name="signedOn" type="date" required/></label>
     </div><p>The programme team records the approval decision after review.</p>
    </section>
    <button className="btn primary">Submit online form for review</button>
   </form>
  </details>
 </section>;
}
