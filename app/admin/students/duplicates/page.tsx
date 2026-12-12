import "@/app/swarm4-ops.css";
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
  <section className="wrap portal s4-wrap">
   <a className="textlink" href="/admin?section=students&view=roster">Back to Student Directory</a>
   <header className="s4-head"><div>
    <h1>Duplicate students</h1>
    <p className="s4-sub">Accounts that share an email, phone number, or college ID file. This list is read-only: requesting a merge only notifies the owner and never moves data.</p>
   </div></header>
   <PortalNotice message={notice} ok={p.requested==="1"||p.requested==="exists"}/>
   {!groups.length?<p className="mutedbox">No duplicate accounts found.</p>:groups.map(g=>{
    const showKey=g.kind==="college_id"?"(stored file reference)":g.key;
    return <section key={g.kind+g.key} className="panel formpanel" aria-label={g.label}>
     <h2>{g.label}: {showKey}</h2>
     <ul className="portal-checklist">
      {g.members.map(m=><li key={m.source+m.id}>
       <strong>{m.name}</strong> <span>{m.email}</span> <small>{m.source==="student_account"?"Student account":"Application"} · {m.id}</small>
      </li>)}
     </ul>
     <form method="post" action="/admin/students/duplicates/request">
      <input type="hidden" name="kind" value={g.kind}/>
      <input type="hidden" name="key" value={g.key}/>
      <button className="btn" type="submit">Request merge</button>
     </form>
    </section>;
   })}
  </section>
 </Frame>;
}
