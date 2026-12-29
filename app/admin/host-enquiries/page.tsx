import "../admin-money-restyle.css";
import "../s3-admin.css";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {isPortalAdmin} from "@/lib/enrollment";
import {ENQUIRY_STATUSES,listEnquiries} from "@/lib/institution-enquiries";

export const dynamic="force-dynamic";
export const metadata={title:"Institution enquiries",robots:{index:false,follow:false},referrer:"same-origin" as const};
export default async function HostEnquiries(){
 if(!isPortalAdmin(await headers()))redirect("/admin/login");
 const rows=await listEnquiries();
 return <Frame portalHeader={{role:"Admin",path:"/admin/host-enquiries",signedIn:true}}><div className="wrap portal s3a-page-shell">
  <a className="textlink s3a-back-link" href="/admin">← Admin Portal</a>
  <div className="s3a-page-head"><div className="s3a-page-head-copy"><span className="s3a-badge">Programs</span><h1>Institution enquiries</h1><p>Enquiries sent from the Host your program page, newest first.</p></div></div>
  {rows.length===0?<p className="mutedbox">No enquiries yet.</p>:rows.map(r=><article key={r.id} className="panel formpanel">
   <h2>{r.institution} <small>· {r.kind}</small></h2>
   <p><strong>{r.person}</strong>{r.role?", "+r.role:""} · <a className="textlink" href={"mailto:"+r.email}>{r.email}</a>{r.phone?" · "+r.phone:""}</p>
   <p>{[r.city,r.audience&&"Learners: "+r.audience,r.expected_students&&"Students: "+r.expected_students].filter(Boolean).join(" · ")}</p>
   <p style={{whiteSpace:"pre-wrap"}}>{r.message}</p>
   <form action="/admin/host-enquiries/update" method="post"><input type="hidden" name="id" value={r.id}/>
    <label>Status ({r.created_at.slice(0,10)})<select name="status" defaultValue={r.status}>{ENQUIRY_STATUSES.map(s=><option key={s}>{s}</option>)}</select></label>
    <button className="btn secondary">Save status</button>
   </form>
  </article>)}
 </div></Frame>;
}
