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
 return <FacultyShell title="Course feedback">
  <section className="ax-card" aria-labelledby="fb-h"><h2 id="fb-h">Ratings by batch</h2>
   {!rows.length&&<p>No feedback has been submitted for your batches yet.</p>}
   {rows.map(r=><p key={r.slug+r.batch}><strong>{r.slug} · {r.batch}</strong> · {r.n} response{r.n===1?"":"s"} · Overall {r.rating}/5{r.pace!==null?" · Pace "+r.pace+"/5":""}{r.n<3?" · Too few responses to read much into this":""}</p>)}
  </section>
  <section className="ax-card" aria-labelledby="cm-h"><h2 id="cm-h">Comments</h2>
   {!comments.length&&<p>No written comments yet.</p>}
   {comments.map((c,i)=><p key={i}>{c.comment} <span className="ax-meta">{c.slug} · {c.batch}</span></p>)}
   <p className="ax-meta">Comments are anonymous. Student names are never shown here.</p>
  </section>
 </FacultyShell>;
}
