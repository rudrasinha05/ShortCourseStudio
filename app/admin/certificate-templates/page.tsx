import "../batch-ops/batch-ops.css";
import "../s3-admin.css";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {isAdminIdentity} from "@/lib/enrollment";
import {portalRoleHeader} from "@/lib/portal-session";
import {listTemplates} from "@/lib/certificate-templates";

export const dynamic="force-dynamic";
export const metadata={title:"Certificate templates",robots:{index:false,follow:false},referrer:"same-origin" as const};
type Q={[k:string]:string|undefined};

// Owner only. STEP certificates keep their fixed layout and are not listed here.
export default async function CertificateTemplates({searchParams}:{searchParams:Promise<Q>}){
 const h=await headers(),q=await searchParams;
 if(!(h.get(portalRoleHeader)==="admin"&&isAdminIdentity(h)))redirect("/admin/login");
 const rows=await listTemplates();
 return <Frame portalHeader={{role:"Admin",path:"/admin/certificate-templates",signedIn:true}}><div className="wrap portal batch-ops s3a-page-shell">
  <a className="textlink s3a-back-link" href="/admin">Back to admin</a>
  <div className="s3a-page-head"><div className="s3a-page-head-copy"><span className="s3a-badge">Certificates</span><h1>Certificate templates</h1>
   <p>Independent programme certificates show Short Course Studio only: the programme authority, logo, student, course, duration, issue date, certificate ID, an authorised signatory and a verification QR. No institution names, logos or signatures appear. STEP and certificates already issued are not affected.</p></div></div>
  {q.msg&&<p role={q.ok==="1"?"status":"alert"} className={q.ok==="1"?"bo-note":"bo-error"}>{q.msg}</p>}
  {rows.length?rows.map(r=><section key={r.slug} className="panel bo-card s3a-card" aria-labelledby={"ct-"+r.slug}>
   <div className="s3a-card-head"><h2 id={"ct-"+r.slug}>{r.name}</h2><span className="s3a-badge s3a-badge--muted">{r.kind}</span></div>
   <form method="post" action="/admin/certificate-templates/action" className="bo-form">
    <input type="hidden" name="programme" value={r.slug}/>
    <label>Certifying authority<input name="authority" defaultValue={r.template.authority} maxLength={120} required/></label>
    <label>Authorised signatory name (optional)<input name="signatory" defaultValue={r.template.signatory} maxLength={120}/></label>
    <label><input type="checkbox" name="showLogo" value="yes" defaultChecked={r.template.showLogo}/> Show Short Course Studio logo</label>
    <label><input type="checkbox" name="showQr" value="yes" defaultChecked={r.template.showQr}/> Show verification QR code</label>
    <button className="btn primary">Save template</button>
   </form></section>):<p className="bm-empty">No programmes besides STEP yet.</p>}
 </div></Frame>;
}
