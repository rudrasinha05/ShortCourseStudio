import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {flaggedAttempts,listFlagReviews} from "@/lib/academic-extensions";
import {facultyDesk} from "@/lib/faculty-missing";
import {FacultyShell} from "../faculty-missing-shell";
export const dynamic="force-dynamic";
export const metadata={title:"Proctoring flags",robots:{index:false,follow:false}};

export default async function Page({searchParams}:{searchParams:Promise<{notice?:string}>}){
 const [h,p]=await Promise.all([headers(),searchParams]),desk=await facultyDesk(h);
 if(!desk)redirect("/faculty/login");
 if(!await flagEnabled(db(),"proctoring_review"))notFound();
 const [reviews,flagged]=await Promise.all([listFlagReviews(desk),flaggedAttempts(desk)]);
 const totalWaiting=reviews.length+flagged.length;
 return <FacultyShell title="Proctoring flags" subtitle="A system flag is only a signal. Review the warning log and decide fairly." badge={`${totalWaiting} waiting`} active="/faculty/flags" notice={typeof p.notice==="string"?p.notice:undefined}>
  <ul className="k-fs-stat-grid" aria-label="Proctoring queue counts">
   <li className="k-fs-stat-card"><span className="k-fs-stat-label">Reviews waiting decision</span><strong className="k-fs-stat-value">{reviews.length}</strong></li>
   <li className="k-fs-stat-card"><span className="k-fs-stat-label">Flagged test attempts</span><strong className="k-fs-stat-value">{flagged.length}</strong></li>
  </ul>
  <section className="k-fs-card ax-stack" aria-labelledby="fl-h">
   <div className="k-fs-record-top"><h2 id="fl-h" style={{margin:0}}>Reviews waiting</h2><span className="k-fs-chip warn">{reviews.length} open</span></div>
   {!reviews.length&&<p className="mutedbox" style={{margin:0}}>No reviews waiting.</p>}
   {reviews.map(r=><div key={r.id} className="ax-item">
    <div className="k-fs-record-top">
     <p style={{margin:0}}><strong>{r.name}</strong> · {r.slug} · {r.batch} · Day {r.day}</p>
     <span className={r.status==="replied"?"k-fs-chip":"k-fs-chip warn"}>{r.status==="replied"?"Student replied":"Waiting for the student"}</span>
    </div>
    <p style={{margin:0}}>{r.flag_summary}</p>
    {r.student_reply&&<p style={{margin:0}}><strong>Student reply:</strong> {r.student_reply}</p>}
    <form method="post" action="/faculty/flags/act" className="ax-form"><input type="hidden" name="intent" value="flag-decide"/><input type="hidden" name="id" value={r.id}/>
     <label>Your note<textarea name="note" required minLength={3} maxLength={1000} placeholder="Write a clear explanation for the student"/></label>
     <div className="ax-inline"><button name="decision" value="cleared" className="btn primary">Clear flag</button><button name="decision" value="upheld" className="btn secondary">Uphold flag</button></div></form></div>)}
  </section>
  <section className="k-fs-card ax-stack" aria-labelledby="fa-h">
   <div className="k-fs-record-top"><h2 id="fa-h" style={{margin:0}}>Flagged attempts</h2><span className="k-fs-chip neutral">{flagged.length} attempts</span></div>
   {!flagged.length&&<p className="mutedbox" style={{margin:0}}>No flagged attempts in your batches.</p>}
   {flagged.map(a=><div key={a.application_id+a.day} className="ax-item">
    <div className="k-fs-record-top">
     <p style={{margin:0}}><strong>{a.name}</strong> · {a.slug} · {a.batch} · Day {a.day}</p>
     <span className="k-fs-chip danger">{a.violations} warning{a.violations===1?"":"s"}{a.status==="terminated"?" · test ended by the system":""}</span>
    </div>
    <form method="post" action="/faculty/flags/act" className="ax-form"><input type="hidden" name="intent" value="flag-open"/><input type="hidden" name="application" value={a.application_id}/><input type="hidden" name="day" value={a.day}/>
     <button className="btn secondary">Ask the student to explain</button></form></div>)}
  </section>
 </FacultyShell>;
}
