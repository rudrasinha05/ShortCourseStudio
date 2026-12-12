import "@/app/swarm4-ops.css";
import "@/app/s3-faculty-staff.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {portalLoginPath} from "@/app/site-auth";
import {Frame} from "@/app/ui";
import {PortalAccessDenied,PortalAccount,PortalNotice} from "@/app/portal-ui";
import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {requestIdentity} from "@/lib/portals";
import {defaultShiftLabel,handoverActor,listHandoverNotes} from "@/lib/staff-handover";

export const dynamic="force-dynamic";
export const metadata={title:"Shift handover",robots:{index:false,follow:false},referrer:"same-origin" as const};

const formatIst=(iso:string)=>{
 const t=Date.parse(iso);
 if(!Number.isFinite(t))return iso;
 return new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(t))+" IST";
};

export default async function StaffHandoverPage({searchParams}:{searchParams:Promise<{handover?:string}>}){
 if(!await flagEnabled(db(),"staff_handover"))notFound();
 const h=await headers(),user=requestIdentity(h);
 if(!user)redirect(portalLoginPath("/staff/handover"));
 const actor=await handoverActor(h);
 if(!actor){
  return <PortalAccessDenied role="Staff" path="/staff/handover" email={user.email}>
   <p>Shift handover notes are restricted to active staff members and administrators.</p>
  </PortalAccessDenied>;
 }
 const [p,notes]=await Promise.all([searchParams,listHandoverNotes(25)]);
 const latest=notes[0]??null;
 const shift=defaultShiftLabel();
 const notice=p.handover==="saved"?"Handover note saved for the next shift.":p.handover==="invalid"?"Write at least 3 characters before saving.":undefined;

 return <Frame portalHeader={{role:actor.isAdmin?"Admin":"Staff",path:"/staff/handover",signedIn:true}}>
  <section className="wrap portal k-fs-staff-shell s4-wrap">
   <div className="k-fs-back-row">
    <a className="textlink" href={actor.isAdmin?"/admin":"/staff"}>← {actor.isAdmin?"Back to Admin":"Back to Staff"}</a>
   </div>
   <header className="k-fs-page-head">
    <div>
     <span className="eyebrow">Operations desk</span>
     <h1>Shift handover</h1>
     <p className="k-fs-sub">{shift} · Signed in as {actor.role}</p>
    </div>
    <PortalAccount email={user.email} path="/staff/handover"/>
   </header>
   <PortalNotice message={notice} ok={p.handover==="saved"}/>

   <div className="k-fs-two-col">
    <section className="k-fs-card ax-stack" aria-labelledby="handover-history-h">
     <div className="k-fs-record-top">
      <h2 id="handover-history-h" style={{margin:0}}>Last shift&apos;s handover</h2>
      <span className="k-fs-chip neutral">{notes.length} {notes.length===1?"note":"notes"}</span>
     </div>
     {latest?<div className="s4-handover-box">
      <strong>{latest.shift_label}</strong>
      <p style={{margin:0}}>{latest.note}</p>
      <span className="s4-handover-meta">Written by {latest.author_email} ({latest.author_role}) · {formatIst(latest.created_at)}</span>
     </div>:<p className="mutedbox">No handover notes yet. Leave a note for the next shift on the right.</p>}

     {notes.length>1&&<>
      <h3>Earlier handovers</h3>
      <ul className="portal-checklist">
       {notes.slice(1).map(item=><li key={item.id}>
        <strong>{item.shift_label}</strong>
        <span>{item.note}</span>
        <small>{item.author_email} ({item.author_role}) · {formatIst(item.created_at)}</small>
       </li>)}
      </ul>
     </>}
    </section>

    <aside className="k-fs-aside-stack" aria-labelledby="handover-form-h">
     <div className="k-fs-card">
      <h2 id="handover-form-h" style={{margin:"0 0 6px"}}>Handover note for the next shift</h2>
      <p className="k-fs-sub" style={{margin:"0 0 12px"}}>Write what is half done and who you are waiting on.</p>
      <form className="formpanel" method="post" action="/staff/handover/save">
       <input type="hidden" name="returnTo" value="/staff/handover"/>
       <label>Shift label
        <input name="shiftLabel" maxLength={80} defaultValue={shift} placeholder="Friday morning shift"/>
       </label>
       <label>Handover note
        <textarea name="note" rows={5} required minLength={3} maxLength={1000} placeholder="Write what is pending, stuck payments, or students waiting for a reply."/>
       </label>
       <button className="btn primary" type="submit">Save handover note</button>
      </form>
     </div>
    </aside>
   </div>
  </section>
 </Frame>;
}
