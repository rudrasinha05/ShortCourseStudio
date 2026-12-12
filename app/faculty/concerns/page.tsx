import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {facultyDesk} from "@/lib/faculty-missing";
import {CONCERN_KINDS,ownConcerns} from "@/lib/scenarios-staff";
import {FacultyShell} from "../faculty-missing-shell";
export const dynamic="force-dynamic";
export const metadata={title:"Concerns",robots:{index:false,follow:false}};
const statusLabel:Record<string,string>={open:"Sent to admin",reviewing:"Being reviewed",closed:"Closed"};

export default async function Page({searchParams}:{searchParams:Promise<{notice?:string}>}){
 const [h,p]=await Promise.all([headers(),searchParams]),desk=await facultyDesk(h);
 if(!desk)redirect("/faculty/login");
 if(!await flagEnabled(db(),"conduct_reports"))notFound();
 const mine=await ownConcerns(desk);
 return <FacultyShell title="Concerns" subtitle="Tell the administrator about a conflict of interest, a complaint, or something that must stay confidential. Staff cannot read these." badge={`${mine.length} sent`} active="/faculty/concerns" notice={typeof p.notice==="string"?p.notice:undefined}>
  <div className="k-fs-two-col">
   <section className="k-fs-card ax-stack" aria-labelledby="c-new">
    <h2 id="c-new" style={{margin:0}}>New report</h2>
    <form method="post" action="/faculty/concerns/act" className="ax-form">
     <label>What is this about
      <select name="kind" required>{Object.entries(CONCERN_KINDS).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>
     </label>
     <label>Student application ID <span className="k-fs-sub">(needed for a conflict or complaint, optional for a confidential report)</span>
      <input name="application" maxLength={80} autoComplete="off" placeholder="Application reference of a student in your batch"/>
     </label>
     <label>Details<textarea name="body" required minLength={10} maxLength={1500} rows={5} placeholder="Describe what happened or why you cannot review this student fairly"/></label>
     <button className="btn primary" type="submit">Send to administrator</button>
    </form>
    <p className="ax-note" style={{margin:0}}>For a conflict of interest the administrator arranges a separate review for that student.</p>
   </section>
   <section className="k-fs-card ax-stack" aria-labelledby="c-old">
    <h2 id="c-old" style={{margin:0}}>Your reports</h2>
    {!mine.length&&<p className="mutedbox" style={{margin:0}}>You have not sent any report.</p>}
    {mine.map(c=><div key={c.id} className="ax-item">
     <div className="k-fs-record-top"><strong>{CONCERN_KINDS[c.kind as keyof typeof CONCERN_KINDS]??c.kind}</strong><span className={c.status==="closed"?"k-fs-chip":"k-fs-chip warn"}>{statusLabel[c.status]??c.status}</span></div>
     <p className="k-fs-sub" style={{margin:0}}>{c.slug?c.slug+" · "+c.batch+" · ":""}{new Date(c.created_at).toISOString().slice(0,10)}</p>
    </div>)}
   </section>
  </div>
 </FacultyShell>;
}
