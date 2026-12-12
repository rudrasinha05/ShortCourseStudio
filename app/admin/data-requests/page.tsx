import "../../support-data.css";
import "../s3-admin.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {db,isAdminIdentity} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {portalRoleHeader} from "@/lib/portal-session";
import {listDataRequests} from "@/lib/support-and-data";
export const dynamic="force-dynamic";
export const metadata={title:"Data requests",robots:{index:false,follow:false},referrer:"same-origin" as const};
const notes:Record<string,string>={completed:"Account deleted.",archived_protected:"Account archived. Paid and certified records were kept.",rejected:"Request declined.",blocked:"Deletion was blocked. The request is back in the queue.",invalid:"Invalid decision.","not-found":"That request was already handled."};

export default async function DataRequests({searchParams}:{searchParams:Promise<{message?:string}>}){
 if(!await flagEnabled(db(),"student_data_requests"))notFound();
 const [p,h]=await Promise.all([searchParams,headers()]);
 if(h.get(portalRoleHeader)!=="admin"||!isAdminIdentity(h))redirect("/admin/login");
 const rows=await listDataRequests();
 const pendingCount=rows.filter(r=>r.status==="requested").length;
 return <Frame portalHeader={{role:"Admin",path:"/admin/data-requests",signedIn:true}}><div className="wrap portal s3a-page-shell">
  <a className="textlink s3a-back-link" href="/admin">Back to admin</a>
  <div className="s3a-page-head">
   <div className="s3a-page-head-copy">
    <span className="s3a-badge">Privacy &amp; retention</span>
    <h1 id="dr-heading">Data requests</h1>
    <p>Students who paid or hold a certificate are archived, never deleted.</p>
   </div>
   <span className={pendingCount>0?"s3a-badge s3a-badge--warn":"s3a-badge s3a-badge--muted"}>{pendingCount} pending · {rows.length} total</span>
  </div>
  {p.message&&Object.hasOwn(notes,p.message)&&<p role="status" className="success">{notes[p.message]}</p>}
  <div className="s3a-split">
   <section className="panel formpanel s3a-card s3a-split-main" aria-labelledby="dr-heading">
    {rows.length?<ul className="sd-table s3a-record-list">{rows.map(r=><li key={r.id} className="s3a-app-card">
     <div className="s3a-app-card-top">
      <strong>{r.email}</strong>
      <div className="s3a-app-card-chips">
       <span className={r.status==="requested"?"s3a-badge s3a-badge--warn":r.status==="rejected"?"s3a-badge s3a-badge--danger":"s3a-badge"}>{r.status}</span>
       {r.has_paid_or_certified?<span className="s3a-badge s3a-badge--muted">Archive only</span>:null}
      </div>
     </div>
     <p>{r.created_at.slice(0,10)}{r.has_paid_or_certified?" · paid or certified: will be archived":""}{r.note?" - "+r.note:""}</p>
     {r.resolution_note&&<p>{r.resolution_note}</p>}
     {r.status==="requested"&&<form className="sd-form" method="post" action="/admin/data-requests/decide">
      <input type="hidden" name="id" value={r.id}/>
      <label>Note (optional)<input name="note" maxLength={500}/></label>
      <div className="sd-actions"><button className="btn primary" name="decision" value="approve">Approve</button><button className="btn secondary" name="decision" value="reject">Decline</button></div>
     </form>}
    </li>)}</ul>:<p className="mutedbox">No data requests.</p>}
   </section>
   <aside className="s3a-split-aside">
    <div className="s3a-card">
     <h2>Retention policy</h2>
     <p className="s3a-callout s3a-callout--warn">Deleting removes name, phone and email from active use. Records tied to payments or certificates stay archived for legal and verification integrity.</p>
    </div>
   </aside>
  </div>
 </div></Frame>;
}
