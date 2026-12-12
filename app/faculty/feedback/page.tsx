import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {feedbackSummary} from "@/lib/academic-extensions";
import {facultyDesk} from "@/lib/faculty-missing";
import {FacultyShell} from "../faculty-missing-shell";
export const dynamic="force-dynamic";
export const metadata={title:"Course feedback",robots:{index:false,follow:false}};

export default async function Page(){
 const desk=await facultyDesk(await headers());
 if(!desk)redirect("/faculty/login");
 if(!await flagEnabled(db(),"student_feedback"))notFound();
 const {rows,comments}=await feedbackSummary(desk);
 const totalResponses=rows.reduce((s,r)=>s+r.n,0);
 const avgRating=totalResponses?Math.round((rows.reduce((s,r)=>s+r.rating*r.n,0)/totalResponses)*10)/10:null;
 return <FacultyShell title="Course feedback" subtitle="Batch ratings and anonymous student comments across your assigned batches." badge={`${totalResponses} ${totalResponses===1?"response":"responses"}`} active="/faculty/feedback">
  <ul className="k-fs-stat-grid" aria-label="Feedback summary">
   <li className="k-fs-stat-card"><span className="k-fs-stat-label">Total responses</span><strong className="k-fs-stat-value">{totalResponses}</strong></li>
   <li className="k-fs-stat-card"><span className="k-fs-stat-label">Average rating</span><strong className="k-fs-stat-value">{avgRating!==null?`${avgRating}/5`:"—"}</strong></li>
   <li className="k-fs-stat-card"><span className="k-fs-stat-label">Batches rated</span><strong className="k-fs-stat-value">{rows.length}</strong></li>
  </ul>
  <div className="k-fs-two-col">
   <section className="k-fs-card ax-stack" aria-labelledby="fb-h">
    <div className="k-fs-record-top"><h2 id="fb-h" style={{margin:0}}>Ratings by batch</h2><span className="k-fs-chip neutral">{rows.length} batches</span></div>
    {!rows.length&&<p className="mutedbox" style={{margin:0}}>No feedback has been submitted for your batches yet.</p>}
    {rows.map(r=><div key={r.slug+r.batch} className="ax-item">
     <div className="k-fs-record-top">
      <strong>{r.slug} · {r.batch}</strong>
      <span className="k-fs-chip">{r.n} response{r.n===1?"":"s"}</span>
     </div>
     <p style={{margin:0}}>Overall {r.rating}/5{r.pace!==null?" · Pace "+r.pace+"/5":""}{r.n<3?" · Too few responses to read much into this":""}</p>
    </div>)}
   </section>
   <aside className="k-fs-aside-stack" aria-label="Student comments">
    <section className="k-fs-card ax-stack" aria-labelledby="cm-h">
     <h2 id="cm-h" style={{margin:0,fontSize:18}}>Comments</h2>
     {!comments.length&&<p className="mutedbox" style={{margin:0}}>No written comments yet.</p>}
     {comments.map((c,i)=><div key={i} className="ax-item"><p style={{margin:0}}>{c.comment}</p><span className="ax-meta">{c.slug} · {c.batch}</span></div>)}
     <p className="ax-meta">Comments are anonymous. Student names are never shown here.</p>
    </section>
   </aside>
  </div>
 </FacultyShell>;
}
