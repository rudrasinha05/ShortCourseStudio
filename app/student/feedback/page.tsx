import "@/app/academic-extras.css";
import "@/app/s3-student.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {CheckCircle2,Clock,MessageSquareHeart} from "lucide-react";
import {Frame} from "@/app/ui";
import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {wishlistStudentIdentity} from "@/lib/wishlist";
import {studentApplications} from "@/lib/portals";
import {hasClassAccess} from "@/lib/class-sessions";
import {feedbackEligible} from "@/lib/academic-extensions";
export const dynamic="force-dynamic";
export const metadata={title:"Course feedback",robots:{index:false,follow:false}};
const notices:Record<string,string>={"feedback-saved":"Thank you. Your feedback was received.","feedback-exists":"You already sent feedback for this course.","feedback-invalid":"Please choose a rating from 1 to 5.","feedback-locked":"Feedback opens after you finish the course."};
const ratingLabels:Record<number,string>={1:"1 — Needs improvement",2:"2 — Below expectations",3:"3 — Good",4:"4 — Very good",5:"5 — Excellent"};
const paceLabels:Record<number,string>={1:"1 — Too slow",2:"2 — Slightly slow",3:"3 — Just right",4:"4 — Slightly fast",5:"5 — Too fast"};

export default async function Feedback({searchParams}:{searchParams:Promise<{course?:string;notice?:string}>}){
 if(!await flagEnabled(db(),"student_feedback"))notFound();
 const [p,h]=await Promise.all([searchParams,headers()]),user=wishlistStudentIdentity(h);
 if(!user)redirect("/login?return_to=%2Fstudent");
 const app=(await studentApplications(user)).find(r=>r.id===p.course&&hasClassAccess(r));
 if(!app)redirect("/student?view=courses");
 const state=await feedbackEligible(app.id,app.slug,app.batch),message=p.notice&&Object.hasOwn(notices,p.notice)?notices[p.notice]:"";
 const scale=[1,2,3,4,5];
 return <Frame hideInstitution portalHeader={{role:"Student",path:"/student?view=courses",signedIn:true}}><div className="wrap portal admin-shell s3-shell">
  <div className="s3-back-row"><a className="textlink s3-back-link" href={"/student?view=courses&course="+encodeURIComponent(app.id)}>← Back to course</a></div>
  <header className="s3-page-head">
   <div className="s3-page-head-copy">
    <div className="s3-chip-row"><span className="k-pill">Anonymous feedback</span><span className="k-pill muted">Takes one minute</span></div>
    <h1 id="feedback-heading">Course feedback</h1>
    <p>Share how the classes and pace worked for you. Instructors see anonymous batch summaries only.</p>
   </div>
  </header>
  <section className="s3-feedback-wrap ax-stack" aria-labelledby="feedback-heading">
   {message&&<p role="status" className="ax-note">{message}</p>}
   {state.given?<div className="s3-empty-card">
    <span className="s3-empty-icon" aria-hidden="true"><CheckCircle2 size={24}/></span>
    <h2>Feedback received</h2>
    <p>Thank you. Your feedback was received.</p>
   </div>:!state.eligible?<div className="s3-empty-card">
    <span className="s3-empty-icon" aria-hidden="true"><Clock size={24}/></span>
    <h2>Not open yet</h2>
    <p>Feedback opens after you finish the course.</p>
   </div>
   :<form method="post" action="/student/academic/act" className="ax-form s3-feedback-form"><input type="hidden" name="intent" value="feedback"/><input type="hidden" name="course" value={app.id}/>
    <div className="s3-feedback-row">
     <label>How was the course overall?
      <select name="rating" required defaultValue=""><option value="" disabled>Choose 1 to 5</option>{scale.map(n=><option key={n} value={n}>{ratingLabels[n]}</option>)}</select>
     </label>
     <span className="s3-muted">Rate the teaching clarity, live sessions and practical exercises.</span>
    </div>
    <div className="s3-feedback-row">
     <label>How was the pace? (1 slow, 5 fast)
      <select name="pace" defaultValue=""><option value="">Skip</option>{scale.map(n=><option key={n} value={n}>{paceLabels[n]}</option>)}</select>
     </label>
     <span className="s3-muted">Optional — helps us calibrate future batches.</span>
    </div>
    <div className="s3-feedback-row">
     <label>Comments (optional)
      <textarea name="comment" maxLength={1000} placeholder="What worked well, or what should we improve for the next batch?"/>
     </label>
     <div className="actions"><button className="btn primary"><MessageSquareHeart size={16} aria-hidden="true"/> Send feedback</button></div>
    </div>
   </form>}
  </section>
 </div></Frame>;
}
