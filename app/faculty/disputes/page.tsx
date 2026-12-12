import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {listDisputes} from "@/lib/academic-extensions";
import {facultyDesk} from "@/lib/faculty-missing";
import {FacultyShell} from "../faculty-missing-shell";
export const dynamic="force-dynamic";
export const metadata={title:"Marks questions",robots:{index:false,follow:false}};

export default async function Page({searchParams}:{searchParams:Promise<{notice?:string}>}){
 const [h,p]=await Promise.all([headers(),searchParams]),desk=await facultyDesk(h);
 if(!desk)redirect("/faculty/login");
 if(!await flagEnabled(db(),"marks_dispute"))notFound();
 const [open,resolved,rejected]=await Promise.all([listDisputes(desk,"open"),listDisputes(desk,"resolved"),listDisputes(desk,"rejected")]);
 const closed=[...resolved,...rejected].sort((a,b)=>b.created_at.localeCompare(a.created_at));
 return <FacultyShell title="Marks questions" subtitle="Review student questions on daily test scoring and record your response." badge={`${open.length} open`} active="/faculty/disputes" notice={typeof p.notice==="string"?p.notice:undefined}>
  <div className="k-fs-two-col">
   <div className="ax-stack">
    <section className="k-fs-card ax-stack" aria-labelledby="d-h">
     <div className="k-fs-record-top"><h2 id="d-h" style={{margin:0}}>Open questions</h2><span className="k-fs-chip warn">{open.length} waiting</span></div>
     {!open.length&&<p className="mutedbox" style={{margin:0}}>No open questions.</p>}
     {open.map(d=><div key={d.id} className="ax-item">
      <div className="k-fs-record-top">
       <p style={{margin:0}}><strong>{d.name}</strong> · {d.slug} · {d.batch} · Day {d.day}</p>
       <span className="k-fs-chip mono">{d.question_index===null?"Whole test":"Question "+(d.question_index+1)}</span>
      </div>
      <p style={{margin:0}}>{d.student_note}</p>
      <form method="post" action="/faculty/disputes/act" className="ax-form"><input type="hidden" name="id" value={d.id}/>
       <label>Your note<textarea name="note" required minLength={3} maxLength={1000} placeholder="Explain your decision clearly to the student"/></label>
       <div className="ax-inline"><button name="decision" value="resolved" className="btn primary">Mark resolved</button><button name="decision" value="rejected" className="btn secondary">Reject</button></div></form></div>)}
    </section>
    <section className="k-fs-card ax-stack" aria-labelledby="c-h">
     <div className="k-fs-record-top"><h2 id="c-h" style={{margin:0}}>Answered</h2><span className="k-fs-chip neutral">{closed.length} closed</span></div>
     {!closed.length&&<p className="mutedbox" style={{margin:0}}>Nothing answered yet.</p>}
     {closed.map(d=><div key={d.id} className="ax-item">
      <div className="k-fs-record-top">
       <p style={{margin:0}}><strong>{d.name}</strong> · {d.slug} · {d.batch} · Day {d.day}</p>
       <span className={d.status==="resolved"?"k-fs-chip":"k-fs-chip danger"}>{d.status==="resolved"?"Resolved":"Rejected"}</span>
      </div>
      <p style={{margin:0}}>{d.resolution_note}</p></div>)}
    </section>
   </div>
   <aside className="k-fs-aside-stack" aria-label="Marks review guidance">
    <div className="k-fs-card">
     <div className="s4-callout">If an answer key was wrong, you can also void or fix the question from Assigned batches so all affected students are re-scored fairly.</div>
    </div>
    <div className="k-fs-card">
     <h2 style={{margin:"0 0 8px",fontSize:16}}>Summary</h2>
     <dl className="s4-dl">
      <dt>Open questions</dt><dd>{open.length}</dd>
      <dt>Resolved</dt><dd>{resolved.length}</dd>
      <dt>Rejected</dt><dd>{rejected.length}</dd>
     </dl>
    </div>
   </aside>
  </div>
 </FacultyShell>;
}
