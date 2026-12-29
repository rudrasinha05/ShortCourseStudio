import "../batch-ops/batch-ops.css";
import "../s3-admin.css";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {isAdminIdentity} from "@/lib/enrollment";
import {portalRoleHeader} from "@/lib/portal-session";
import {blockedAttempts,listOwnership,owners} from "@/lib/content-ownership";

export const dynamic="force-dynamic";
export const metadata={title:"Content ownership",robots:{index:false,follow:false},referrer:"same-origin" as const};
type Q={[k:string]:string|undefined};
const safe=/^[A-Za-z0-9_-]{1,100}$/;

export default async function ContentOwnership({searchParams}:{searchParams:Promise<Q>}){
 const h=await headers(),q=await searchParams;
 if(!(h.get(portalRoleHeader)==="admin"&&isAdminIdentity(h)))redirect("/admin/login");
 const slug=q.course&&safe.test(q.course)?q.course:"",batch=q.batch&&safe.test(q.batch)?q.batch:"";
 const [rows,blocked]=await Promise.all([listOwnership(slug,batch),blockedAttempts()]);
 return <Frame portalHeader={{role:"Admin",path:"/admin/content-ownership",signedIn:true}}><div className="wrap portal batch-ops s3a-page-shell">
  <a className="textlink s3a-back-link" href="/admin">Back to admin</a>
  <div className="s3a-page-head"><div className="s3a-page-head-copy"><span className="s3a-badge">Independent programme</span><h1>Content ownership</h1>
   <p>Every material saved for an independent course is recorded here with its owner, creator and uploader. An expert&apos;s material cannot be reused in a different expert&apos;s batch unless reuse is allowed on its row.</p></div></div>
  {q.msg&&<p role={q.ok==="1"?"status":"alert"} className={q.ok==="1"?"bo-note":"bo-error"}>{q.msg}</p>}
  <form method="get" className="bo-form"><label>Course<input name="course" defaultValue={slug} maxLength={100}/></label><label>Batch<input name="batch" defaultValue={batch} maxLength={100}/></label><button className="btn secondary">Filter</button></form>
  {rows.length?rows.map(r=><section key={r.id} className="panel bo-card s3a-card" aria-label={"Ownership "+r.id}>
   <div className="s3a-card-head"><h2>{r.slug} / {r.batch}</h2><span className="s3a-badge s3a-badge--muted">{r.item.split(":").slice(0,2).join(" ")}</span></div>
   <p className="bo-note">Origin {r.origin} · creator {r.creator||"-"} · uploaded by {r.uploader||"-"} · {r.created_at.slice(0,10)}</p>
   <form method="post" action="/admin/content-ownership/action" className="bo-form">
    <input type="hidden" name="id" value={r.id}/><input type="hidden" name="course" value={slug}/><input type="hidden" name="batch" value={batch}/>
    <label>Owner<select name="owner" defaultValue={r.owner}>{owners.map(o=><option key={o} value={o}>{o}</option>)}</select></label>
    <label>Permitted usage<input name="usage" defaultValue={r.usage} maxLength={300}/></label>
    <label>Agreement reference<input name="agreementRef" defaultValue={r.agreement_ref} maxLength={160}/></label>
    <label><input type="checkbox" name="recordingAllowed" value="yes" defaultChecked={!!r.recording_allowed}/> Recording allowed</label>
    <label><input type="checkbox" name="reuseAllowed" value="yes" defaultChecked={!!r.reuse_allowed}/> Reuse in other batches allowed</label>
    <button className="btn primary">Save</button>
   </form></section>):<p className="bm-empty">No tracked materials yet.</p>}
  {blocked.length>0&&<section className="panel bo-card s3a-card" aria-labelledby="co-blocked"><h2 id="co-blocked">Blocked reuse attempts</h2><ul className="bm-feed">{blocked.map((b,i)=><li key={i}><span className="dot" aria-hidden="true"/><span><strong>{b.target}</strong><small>{b.actor} · {b.created_at.slice(0,16).replace("T"," ")} · {b.next}</small></span></li>)}</ul></section>}
 </div></Frame>;
}
