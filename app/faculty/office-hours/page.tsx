import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {facultyDesk} from "@/lib/faculty-missing";
import {formatClassTime} from "@/lib/class-sessions";
import {ownBatches,ownSlots} from "@/lib/scenarios-staff";
import {FacultyShell} from "../faculty-missing-shell";
export const dynamic="force-dynamic";
export const metadata={title:"Office hours",robots:{index:false,follow:false}};

export default async function Page({searchParams}:{searchParams:Promise<{notice?:string}>}){
 const [h,p]=await Promise.all([headers(),searchParams]),desk=await facultyDesk(h);
 if(!desk)redirect("/faculty/login");
 if(!await flagEnabled(db(),"office_hours"))notFound();
 const [slots,batches]=await Promise.all([ownSlots(desk),ownBatches(desk)]);
 return <FacultyShell title="Office hours" subtitle="Open a doubt session slot. Enrolled students get a notification when you add one. Times are in IST." badge={`${slots.filter(s=>!s.cancelled).length} active`} active="/faculty/office-hours" notice={typeof p.notice==="string"?p.notice:undefined}>
  <div className="k-fs-two-col">
   <section className="k-fs-card ax-stack" aria-labelledby="o-new">
    <h2 id="o-new" style={{margin:0}}>New slot</h2>
    {!batches.length?<p className="mutedbox" style={{margin:0}}>You have no assigned batch yet.</p>:<form method="post" action="/faculty/office-hours/act" className="ax-form">
     <input type="hidden" name="intent" value="create"/>
     <fieldset className="ax-form" style={{border:0,padding:0,margin:0}}>
      <legend className="k-fs-sub">Batch</legend>
      {batches.map((b,i)=><label key={b.slug+b.batch} className="ax-inline"><input type="radio" name="pair" value={b.slug+"|"+b.batch} defaultChecked={i===0}/> {b.slug} · {b.batch}</label>)}
     </fieldset>
     <label>Starts<input type="datetime-local" name="start" required/></label>
     <label>Ends<input type="datetime-local" name="end" required/></label>
     <label>Join link (https, optional)<input name="url" type="url" maxLength={1500} placeholder="https://"/></label>
     <label>Topic or note<input name="note" maxLength={200}/></label>
     <button className="btn primary" type="submit">Add slot</button>
    </form>}
   </section>
   <section className="k-fs-card ax-stack" aria-labelledby="o-old">
    <h2 id="o-old" style={{margin:0}}>Your slots</h2>
    {!slots.length&&<p className="mutedbox" style={{margin:0}}>No slots yet.</p>}
    {slots.map(s=><div key={s.id} className="ax-item">
     <div className="k-fs-record-top"><strong>{s.slug} · {s.batch}</strong><span className={s.cancelled?"k-fs-chip neutral":"k-fs-chip"}>{s.cancelled?"Cancelled":"Open"}</span></div>
     <p className="k-fs-sub" style={{margin:0}}>{formatClassTime(s.starts_at)} to {formatClassTime(s.ends_at)}{s.note?" · "+s.note:""}</p>
     {!s.cancelled&&<form method="post" action="/faculty/office-hours/act"><input type="hidden" name="intent" value="cancel"/><input type="hidden" name="id" value={s.id}/><button className="btn secondary" type="submit">Cancel slot</button></form>}
    </div>)}
   </section>
  </div>
 </FacultyShell>;
}
