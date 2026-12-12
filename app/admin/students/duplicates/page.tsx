import "@/app/swarm4-ops.css";
import "@/app/admin/s3-admin.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {PortalNotice} from "@/app/portal-ui";
import {db,isAdminIdentity,isPortalAdmin} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {requestIdentity} from "@/lib/portals";
import {findDuplicateGroups} from "@/lib/duplicate-review";

export const dynamic="force-dynamic";
export const metadata={title:"Duplicate students | Admin",robots:{index:false,follow:false},referrer:"same-origin" as const};

export default async function DuplicateStudentsPage({searchParams}:{searchParams:Promise<{requested?:string}>}){
 if(!await flagEnabled(db(),"duplicate_review"))notFound();
 const h=await headers();
 if(!requestIdentity(h)||!(isPortalAdmin(h)||isAdminIdentity(h)))redirect("/admin/login");
 const [p,groups]=await Promise.all([searchParams,findDuplicateGroups()]);
 const notice=p.requested==="1"?"Merge request recorded for the owner. No student data was changed."
  :p.requested==="exists"?"A merge request for this group was already recorded recently."
  :p.requested==="invalid"?"That duplicate group no longer exists.":undefined;
 return <Frame portalHeader={{role:"Admin",path:"/admin",signedIn:true}}>
  <section className="wrap portal s3a-page-shell s4-wrap">
   <a className="textlink s3a-back-link" href="/admin?section=students&view=roster">← Back to Student Directory</a>
   <header className="s3a-page-head">
    <div className="s3a-page-head-copy">
     <span className="s3a-badge">Read-only review</span>
     <h1>Duplicate students</h1>
     <p>Accounts that share an email, phone number, or college ID file. This list is read-only: requesting a merge only notifies the owner and never moves data.</p>
    </div>
    <span className={groups.length>0?"s3a-badge s3a-badge--warn":"s3a-badge s3a-badge--muted"}>{groups.length} {groups.length===1?"group":"groups"}</span>
   </header>
   <PortalNotice message={notice} ok={p.requested==="1"||p.requested==="exists"}/>
   <div className="s3a-callout s3a-callout--mint">
    <p><strong>Safety guarantee:</strong> Requesting a merge writes an audit entry for the owner. Paid applications, learning records, and certificates are never auto-merged.</p>
   </div>
   {!groups.length?<div className="s3a-card"><p className="mutedbox" style={{margin:0}}>No duplicate accounts found.</p></div>:groups.map(g=>{
    const showKey=g.kind==="college_id"?"(stored file reference)":g.key;
    return <section key={g.kind+g.key} className="panel formpanel s3a-card" aria-label={g.label}>
     <div className="s3a-card-head">
      <h2 style={{margin:0}}>{g.label}: {showKey}</h2>
      <span className="s3a-badge s3a-badge--muted">{g.members.length} records</span>
     </div>
     <ul className="portal-checklist">
      {g.members.map(m=><li key={m.source+m.id}>
       <strong>{m.name}</strong> <span>{m.email}</span> <small>{m.source==="student_account"?"Student account":"Application"} · {m.id}</small>
      </li>)}
     </ul>
     <form method="post" action="/admin/students/duplicates/request">
      <input type="hidden" name="kind" value={g.kind}/>
      <input type="hidden" name="key" value={g.key}/>
      <button className="btn secondary" type="submit">Request merge</button>
     </form>
    </section>;
   })}
  </section>
 </Frame>;
}
