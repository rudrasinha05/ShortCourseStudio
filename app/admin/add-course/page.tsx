import "../admin-money-restyle.css";
import "../s3-admin.css";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {isPortalAdmin} from "@/lib/enrollment";
import {teachingDays} from "@/lib/portals";
import {CourseIdentification,CurriculumFields} from "@/app/faculty/submission-fields";
import {selectableProgrammes} from "@/lib/course-approval";
export const dynamic="force-dynamic";
export const metadata={title:"Add a course",robots:{index:false,follow:false},referrer:"same-origin" as const};
const pdf="application/pdf,.pdf";
const messages:Record<string,string>={invalid:"The form has a problem. Check every required field. Theory plus practical hours must add up to the total hours, in steps of 0.25.",failed:"The course could not be saved. Try again.",programme:"Select an active programme for this course. The chosen programme is missing, inactive or archived.",policy:"The number of days or the delivery mode is outside what this programme allows. Check the programme rules and try again."};

// Admin enters a completed Faculty Course Submission Form. It is saved as a proposal and approved in one step.
export default async function AddCourse({searchParams}:{searchParams:Promise<{status?:string}>}){
 const h=await headers();
 if(!isPortalAdmin(h))redirect("/admin/login");
 const {status}=await searchParams;
 const programmes=await selectableProgrammes();
 return <Frame portalHeader={{role:"Admin",path:"/admin/add-course",signedIn:true}}><div className="wrap portal s3a-page-shell">
  <a className="textlink s3a-back-link" href="/admin">← Admin Portal</a>
  <div className="s3a-page-head"><div className="s3a-page-head-copy"><span className="s3a-badge">Courses</span><h1>Add a course from the submission form</h1><p>Enter the instructor&apos;s completed Instructor Course Submission Form below. When you save, the course is approved and appears in the catalogue as “Announcement soon”. Open applications from course management afterwards.</p></div></div>
  {status&&messages[status]&&<p className="mutedbox" role="alert">{messages[status]}</p>}
  <form action="/admin/add-course/submit" method="post" encType="multipart/form-data" className="panel formpanel faculty-proposal-form">
   <input type="hidden" name="submissionMode" value="online"/>
   <section className="faculty-proposal-part"><h4 aria-level={2}>Programme</h4>
    <label>Select Programme<select name="program" required defaultValue=""><option value="" disabled>Select a programme</option>{programmes.map(p=><option key={p.slug} value={p.slug}>{p.name}</option>)}</select></label>
    <p>Only active programmes are listed. Independent programmes need instructor and terms approval before applications can open; STEP courses are unaffected.</p></section>
   <section className="faculty-proposal-part"><h4 aria-level={2}>01 Course information</h4>
    <div className="portal-fields">
     <label>Instructor name<input name="facultyName" maxLength={120} required/></label>
     <label>Email ID<input name="email" type="email" maxLength={254} required/></label>
     <label>Phone number<input name="phone" type="tel" maxLength={32}/></label>
     <label>Currently working at<input name="employer" maxLength={160}/></label>
     <label>Highest qualification<input name="qualification" maxLength={160}/></label>
    </div>
    <CourseIdentification/>
    <div className="portal-fields">
     <label>Prerequisites<input name="level" required minLength={2} maxLength={80} placeholder="Enter None if there are no prerequisites"/></label>
     <label>Total hours<input name="hours" type="number" min="0.25" max="500" step="0.25" required/></label>
     <label>Number of days<input name="daysCount" type="number" min="1" max="365" required/></label>
     <label>Mode of delivery<select name="delivery"><option>Online</option><option>Offline</option><option>Hybrid</option></select></label>
    </div>
   </section>
   <section className="faculty-proposal-part"><h4 aria-level={2}>02 Course overview</h4>
    <label>Course purpose, scope and relevance (50–100 words)<textarea name="summary" rows={4} required minLength={2} maxLength={800}/></label></section>
   <section className="faculty-proposal-part"><h4 aria-level={2}>03 What will students gain from this course?</h4>
    {teachingDays.map(day=><label key={day}>CO{day}<textarea name={"co"+day} rows={2} maxLength={350} required/></label>)}</section>
   <section className="faculty-proposal-part"><h4 aria-level={2}>04 Detailed course curriculum</h4>
    <p>Theory and practical hours for each unit must add up to the total hours.</p><CurriculumFields hours followName="daysCount"/></section>
   <section className="faculty-proposal-part"><h4 aria-level={2}>05 Practical implementation and deliverables</h4>
    <label>Software / tools required<input name="tools" required minLength={2} maxLength={250}/></label>
    <label>Hardware / lab requirements<textarea name="hardware" rows={2} maxLength={500}/></label>
    <label>Hands-on activities<textarea name="activities" rows={2} maxLength={600}/></label>
    <label>Mini-project / case study (if applicable)<textarea name="project" rows={2} maxLength={600}/></label>
    <label>Expected final student deliverable<textarea name="outcome" required minLength={2} maxLength={300} rows={2}/></label>
    <label>Learning resources provided<textarea name="resources" rows={2} maxLength={500}/></label>
    <div className="portal-fields">
     <label>Supporting syllabus PDF (optional)<input name="syllabus" type="file" accept={pdf}/></label>
     <label>Assignment list PDF (optional)<input name="assignmentsPdf" type="file" accept={pdf}/></label>
    </div><p>Each upload can be up to 2 MB.</p></section>
   <section className="faculty-proposal-part"><h4 aria-level={2}>06 Instructor supporting credentials</h4><p>For internal verification only.</p>
    <label>Relevant project or previous work<input name="work" maxLength={500}/></label>
    <label>GitHub / portfolio / demonstration<input name="portfolio" maxLength={500}/></label>
    <label>Relevant publication or certification<input name="credential" maxLength={500}/></label></section>
   <section className="faculty-proposal-part"><h4 aria-level={2}>07 Submission and approval</h4>
    <div className="portal-fields">
     <label>Submitted by (instructor name)<input name="signedBy" maxLength={120} required/></label>
     <label>Submission date<input name="signedOn" type="date" required/></label>
    </div></section>
   <button className="btn primary">Save and approve course</button>
  </form>
 </div></Frame>;
}
