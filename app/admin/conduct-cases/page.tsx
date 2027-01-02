import "../admin-money-restyle.css";
import "../s3-admin.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {db,isPortalAdmin} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {CASE_STATUSES,SUBJECT_KINDS,listConductCases} from "@/lib/conduct-cases";
export const dynamic="force-dynamic";
export const metadata={title:"Conduct cases",robots:{index:false,follow:false},referrer:"same-origin" as const};
const messages:Record<string,string>={opened:"Case opened.",updated:"Case updated.",invalid:"Check the details and try again.",rate:"Too many requests. Wait a few minutes."};

export default async function ConductCases({searchParams}:{searchParams:Promise<{status?:string}>}){
 if(!await flagEnabled(db(),"conduct_cases"))notFound();
 const h=await headers();
 if(!isPortalAdmin(h))redirect("/admin/login");
 const [{status},cases]=await Promise.all([searchParams,listConductCases()]);
 return <Frame portalHeader={{role:"Admin",path:"/admin/conduct-cases",signedIn:true}}><div className="wrap portal s3a-page-shell">
  <a className="textlink s3a-back-link" href="/admin">← Admin Portal</a>
  <div className="s3a-page-head"><div className="s3a-page-head-copy"><span className="s3a-badge">Confidential</span><h1>Conduct cases</h1><p>A private log for complaints about a student, staff member or instructor. Only administrators can see it. The change history records the case id, not the details.</p></div></div>
  {status&&Object.hasOwn(messages,status)&&<p role="status" className={status==="opened"||status==="updated"?"success":"error"}>{messages[status]}</p>}
  <section className="panel formpanel am-card s3a-card" aria-labelledby="cc-new"><h2 id="cc-new">Open a case</h2>
   <form className="formpanel" method="post" action="/admin/conduct-cases/save">
    <label>About<select name="kind" required defaultValue="student">{SUBJECT_KINDS.map(k=><option key={k} value={k}>{k==="faculty"?"instructor":k}</option>)}</select></label>
    <label>Name or email<input name="subject" required minLength={3} maxLength={254}/></label>
    <label>Summary<textarea name="summary" rows={4} required minLength={10} maxLength={2000}/></label>
    <button className="btn primary" type="submit">Open case</button>
   </form>
  </section>
  <section className="panel formpanel am-card s3a-card" aria-labelledby="cc-list"><h2 id="cc-list">Cases ({cases.length})</h2>
   {cases.length?<ul className="portal-checklist">{cases.map(c=><li key={c.id}>
    <strong>{c.subject_kind==="faculty"?"instructor":c.subject_kind} · {c.subject_ref}</strong><span className="s3a-badge s3a-badge--muted">{c.status}</span>
    <span>{c.summary}</span>
    {c.outcome&&<span>Outcome: {c.outcome}</span>}
    <small>Opened by {c.opened_by} · {c.created_at.slice(0,16).replace("T"," ")} UTC</small>
    <form className="formpanel" method="post" action="/admin/conduct-cases/update"><input type="hidden" name="id" value={c.id}/>
     <label>Status<select name="status" defaultValue={c.status}>{CASE_STATUSES.map(s=><option key={s} value={s}>{s}</option>)}</select></label>
     <label>Outcome<input name="outcome" maxLength={1000} defaultValue={c.outcome}/></label>
     <button className="btn" type="submit">Save</button></form>
   </li>)}</ul>:<p className="mutedbox">No cases yet.</p>}
  </section>
 </div></Frame>;
}
