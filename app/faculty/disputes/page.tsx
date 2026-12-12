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
 return <FacultyShell title="Marks questions" notice={typeof p.notice==="string"?p.notice:undefined}>
  <section className="ax-card" aria-labelledby="d-h"><h2 id="d-h">Open questions</h2>
   {!open.length&&<p>No open questions.</p>}
   {open.map(d=><div key={d.id} className="ax-item"><p><strong>{d.name}</strong> · {d.slug} · {d.batch} · Day {d.day} · {d.question_index===null?"Whole test":"Question "+(d.question_index+1)}</p><p>{d.student_note}</p>
    <form method="post" action="/faculty/disputes/act" className="ax-form"><input type="hidden" name="id" value={d.id}/>
     <label>Your note<textarea name="note" required minLength={3} maxLength={1000}/></label>
     <div className="ax-inline"><button name="decision" value="resolved" className="btn primary">Mark resolved</button><button name="decision" value="rejected" className="btn secondary">Reject</button></div></form></div>)}
  </section>
  <section className="ax-card" aria-labelledby="c-h"><h2 id="c-h">Answered</h2>
   {!closed.length&&<p>Nothing answered yet.</p>}
   {closed.map(d=><div key={d.id} className="ax-item"><p><strong>{d.name}</strong> · {d.slug} · {d.batch} · Day {d.day} · {d.status==="resolved"?"Resolved":"Rejected"}</p><p>{d.resolution_note}</p></div>)}
  </section>
 </FacultyShell>;
}
