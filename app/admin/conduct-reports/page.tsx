import "../s3-admin.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {db,isPortalAdmin} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {adminConcerns,CONCERN_KINDS} from "@/lib/scenarios-staff";
export const dynamic="force-dynamic";
export const metadata={title:"Conduct reports",robots:{index:false,follow:false},referrer:"same-origin" as const};
const notes:Record<string,string>={saved:"Saved.",already:"Nothing changed. This was already done.",invalid:"Choose a status. Closing a report needs a note of at least 3 characters.",denied:"Report not found."};

export default async function Page({searchParams}:{searchParams:Promise<{notice?:string}>}){
 if(!await flagEnabled(db(),"conduct_reports"))notFound();
 const [h,p]=await Promise.all([headers(),searchParams]);
 if(!isPortalAdmin(h))redirect("/admin/login");
 const rows=await adminConcerns();
 const notice=p.notice&&Object.hasOwn(notes,p.notice)?notes[p.notice]:"";
 return <Frame portalHeader={{role:"Admin",path:"/admin/conduct-reports",signedIn:true}}><div className="wrap portal s3a-page-shell">
  <a className="textlink s3a-back-link" href="/admin">Back to admin</a>
  <section className="panel formpanel s3a-card" aria-labelledby="cr-h">
   <div className="s3a-page-head"><div className="s3a-page-head-copy"><span className="s3a-badge">Administrator only</span><h1 id="cr-h">Conduct reports</h1><p>Conflicts of interest, complaints and confidential reports from instructors. Staff cannot see this page.</p></div><span className="s3a-badge s3a-badge--muted">{rows.filter(r=>r.status!=="closed").length} open</span></div>
   {notice&&<p role="status" className={p.notice==="saved"?"success":"error"}>{notice}</p>}
   {rows.length?<ul className="s3a-record-list">{rows.map(r=><li key={r.id} className={"s3a-app-card"+(r.status==="open"?" has-alert":"")}>
    <div className="s3a-app-card-top"><strong>{CONCERN_KINDS[r.kind as keyof typeof CONCERN_KINDS]??r.kind}</strong><div className="s3a-app-card-chips"><span className={r.status==="closed"?"s3a-badge":"s3a-badge s3a-badge--warn"}>{r.status==="open"?"New":r.status==="reviewing"?"Reviewing":"Closed"}</span></div></div>
    <p className="s3a-mono">{r.slug?r.slug+" · "+r.batch+" · ":""}{r.application_id?r.application_id+(r.student_name?" · "+r.student_name:""):"No student named"} · filed {r.created_at.slice(0,10)}</p>
    <p style={{margin:0,whiteSpace:"pre-wrap"}}>{r.body}</p>
    {r.admin_note&&<p className="mutedbox" style={{margin:0}}>Admin note: {r.admin_note}</p>}
    {r.status!=="closed"&&<form className="formpanel" method="post" action="/admin/conduct-reports/act"><input type="hidden" name="id" value={r.id}/>
     <label>Note<textarea name="note" maxLength={1000} rows={2}/></label>
     <div className="actions"><button className="btn secondary" name="status" value="reviewing">Mark reviewing</button><button className="btn primary" name="status" value="closed">Close with note</button></div></form>}
   </li>)}</ul>:<p className="mutedbox">No reports yet.</p>}
  </section>
 </div></Frame>;
}
