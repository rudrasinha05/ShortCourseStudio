import "../../support-data.css";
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
 return <Frame portalHeader={{role:"Admin",path:"/admin/data-requests",signedIn:true}}><div className="wrap portal">
  <a className="textlink" href="/admin">Back to admin</a>
  <section className="panel formpanel" aria-labelledby="dr-heading">
   <h1 id="dr-heading">Data requests</h1>
   <p>Students who paid or hold a certificate are archived, never deleted.</p>
   {p.message&&Object.hasOwn(notes,p.message)&&<p role="status" className="success">{notes[p.message]}</p>}
   {rows.length?<ul className="sd-table">{rows.map(r=><li key={r.id}>
    <strong>{r.email}</strong> {r.status}{r.has_paid_or_certified?" (paid or certified: will be archived)":""}
    <p>{r.created_at.slice(0,10)}{r.note?" - "+r.note:""}</p>
    {r.resolution_note&&<p>{r.resolution_note}</p>}
    {r.status==="requested"&&<form className="sd-form" method="post" action="/admin/data-requests/decide">
     <input type="hidden" name="id" value={r.id}/>
     <label>Note (optional)<input name="note" maxLength={500}/></label>
     <div className="sd-actions"><button className="btn primary" name="decision" value="approve">Approve</button><button className="btn secondary" name="decision" value="reject">Decline</button></div>
    </form>}
   </li>)}</ul>:<p className="mutedbox">No data requests.</p>}
  </section>
 </div></Frame>;
}
