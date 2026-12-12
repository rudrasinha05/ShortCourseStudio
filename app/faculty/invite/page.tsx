import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {facultyDesk,listInvites} from "@/lib/faculty-missing";
import {FacultyShell} from "../faculty-missing-shell";
export const dynamic="force-dynamic";
export const metadata={title:"Batch invites",robots:{index:false,follow:false}};

export default async function Page({searchParams}:{searchParams:Promise<{notice?:string}>}){
 const [h,p]=await Promise.all([headers(),searchParams]),desk=await facultyDesk(h);
 if(!desk)redirect("/faculty/login");
 if(!await flagEnabled(db(),"faculty_invites"))notFound();
 const invites=await listInvites(desk);
 const pendingCount=invites.filter(i=>i.status==="pending").length;
 return <FacultyShell title="Batch invites" subtitle="Review batch teaching assignments before they open to students." badge={`${pendingCount} pending`} active="/faculty/invite" notice={typeof p.notice==="string"?p.notice:undefined}>
  <div className="k-fs-two-col">
   <div className="ax-stack">
    {!invites.length&&<div className="k-fs-card"><p className="mutedbox" style={{margin:0}}>You have no batch invites right now.</p></div>}
    {invites.map(i=>{
     const chipCls=i.status==="pending"?"k-fs-chip warn":i.status==="accepted"?"k-fs-chip":"k-fs-chip neutral";
     const statusLabel=i.status==="pending"?"Waiting for your reply":i.status==="accepted"?"Accepted":"Declined";
     return <section key={i.id} className="k-fs-card ax-stack" aria-label={i.slug+" "+i.batch}>
      <div className="k-fs-record-top">
       <div className="k-fs-record-title">
        <h2 style={{margin:0}}>{i.slug} · {i.batch}</h2>
        <span className="k-fs-record-meta">{i.created_at?`Invited ${i.created_at.slice(0,10)}`:""}</span>
       </div>
       <span className={chipCls}>{statusLabel}</span>
      </div>
      <dl className="s4-dl">
       <dt>Course</dt><dd>{i.slug}</dd>
       <dt>Batch</dt><dd className="k-fs-mono">{i.batch}</dd>
       <dt>Status</dt><dd>{statusLabel}{i.decided_at?" on "+i.decided_at.slice(0,10):""}</dd>
      </dl>
      {i.status==="pending"&&<form method="post" action="/faculty/invite/act" className="ax-form"><input type="hidden" name="id" value={i.id}/>
       <label>Note (optional)<textarea name="note" maxLength={500} placeholder="Share availability notes or reason if declining"/></label>
       <div className="ax-inline"><button name="decision" value="accepted" className="btn primary">Accept batch</button><button name="decision" value="declined" className="btn secondary">Decline</button></div></form>}
     </section>;
    })}
   </div>
   <aside className="k-fs-aside-stack" aria-label="Invite guidelines">
    <div className="k-fs-card">
     <div className="k-fs-mint-callout">
      <strong>How batch invites work</strong>
      Accepting assigns the batch to your Faculty workspace so you can upload slides, schedule live links, and author daily proctored tests.
     </div>
    </div>
    <div className="k-fs-card">
     <h2 style={{margin:"0 0 8px",fontSize:16}}>Your invite summary</h2>
     <dl className="s4-dl">
      <dt>Pending reply</dt><dd>{pendingCount}</dd>
      <dt>Accepted</dt><dd>{invites.filter(i=>i.status==="accepted").length}</dd>
      <dt>Declined</dt><dd>{invites.filter(i=>i.status==="declined").length}</dd>
     </dl>
    </div>
   </aside>
  </div>
 </FacultyShell>;
}
