import "@/app/academic-extras.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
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

export default async function Feedback({searchParams}:{searchParams:Promise<{course?:string;notice?:string}>}){
 if(!await flagEnabled(db(),"student_feedback"))notFound();
 const [p,h]=await Promise.all([searchParams,headers()]),user=wishlistStudentIdentity(h);
 if(!user)redirect("/login?return_to=%2Fstudent");
 const app=(await studentApplications(user)).find(r=>r.id===p.course&&hasClassAccess(r));
 if(!app)redirect("/student?view=courses");
 const state=await feedbackEligible(app.id,app.slug,app.batch),message=p.notice&&Object.hasOwn(notices,p.notice)?notices[p.notice]:"";
 const scale=[1,2,3,4,5];
 return <Frame portalHeader={{role:"Student",path:"/student?view=courses",signedIn:true}}><div className="wrap portal admin-shell">
  <a className="textlink" href={"/student?view=courses&course="+encodeURIComponent(app.id)}>← Back to course</a>
  <section className="panel portal-panel ax-stack" aria-labelledby="feedback-heading">
   <h1 id="feedback-heading">Course feedback</h1>
   {message&&<p role="status" className="ax-note">{message}</p>}
   {state.given?<p>Thank you. Your feedback was received.</p>:!state.eligible?<p>Feedback opens after you finish the course.</p>
   :<form method="post" action="/student/academic/act" className="ax-form"><input type="hidden" name="intent" value="feedback"/><input type="hidden" name="course" value={app.id}/>
    <label>How was the course overall?<select name="rating" required defaultValue=""><option value="" disabled>Choose 1 to 5</option>{scale.map(n=><option key={n} value={n}>{n}</option>)}</select></label>
    <label>How was the pace? (1 slow, 5 fast)<select name="pace" defaultValue=""><option value="">Skip</option>{scale.map(n=><option key={n} value={n}>{n}</option>)}</select></label>
    <label>Comments (optional)<textarea name="comment" maxLength={1000}/></label>
    <button className="btn primary">Send feedback</button></form>}
  </section>
 </div></Frame>;
}
