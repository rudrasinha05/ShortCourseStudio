import "../../../s3-admin.css";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {isAdminIdentity} from "@/lib/enrollment";
import {requestIdentity} from "@/lib/portals";
import {getStudentDeletionTarget} from "@/lib/student-deletion";
export const dynamic="force-dynamic";
export const metadata={title:"Delete selected students | Admin",robots:{index:false,follow:false}};
const MAX=50,ids=/^[A-Za-z0-9-]{1,64}$/;
type Params={item?:string|string[];done?:string;skipped?:string};
function parseItems(raw:string|string[]|undefined){
 const list=(Array.isArray(raw)?raw:raw?[raw]:[]).slice(0,MAX);
 const seen=new Set<string>(),out:{kind:"application"|"account";id:string}[]=[];
 for(const value of list){
  const [kind,id=""]=value.split(":");
  if((kind!=="application"&&kind!=="account")||!ids.test(id)||seen.has(kind+":"+id))continue;
  seen.add(kind+":"+id);out.push({kind,id});
 }
 return out;
}
export default async function BulkDeletePage({searchParams}:{searchParams:Promise<Params>}){
 const h=await headers(),identity=requestIdentity(h);
 if(!identity)redirect("/admin/login");
 if(!isAdminIdentity(h))return <Frame><section className="wrap narrow prose"><h1>Access denied</h1><p>Only administrators can delete student records.</p></section></Frame>;
 const params=await searchParams;
 const back="/admin?section=students&view=roster";
 if(params.done!==undefined){
  const done=Number(params.done)||0,skipped=Number(params.skipped)||0;
  return <Frame portalHeader={{role:"Admin",path:"/admin",signedIn:true}}><section className="wrap narrow portal prose s3a-page-shell">
   <div className="s3a-page-head"><div className="s3a-page-head-copy"><span className="s3a-badge">Completed</span><h1>Bulk delete finished</h1></div></div>
   <div className="panel formpanel s3a-card"><p role="status"><strong>{done}</strong> student{done===1?"":"s"} permanently deleted.{skipped>0&&<> <strong>{skipped}</strong> kept because they have paid, enrolled or learning records, or could not be deleted safely.</>}</p>
    <div className="actions"><a className="btn primary" href={back}>Back to Student Directory</a></div></div>
  </section></Frame>;
 }
 const items=parseItems(params.item);
 const targets=await Promise.all(items.map(async it=>({it,target:await getStudentDeletionTarget(it.kind==="account"?{account:it.id}:{application:it.id})})));
 const found=targets.filter(t=>t.target);
 const deletable=found.filter(t=>t.target!.protectedRecords===0);
 const blocked=found.filter(t=>t.target!.protectedRecords>0);
 return <Frame portalHeader={{role:"Admin",path:"/admin",signedIn:true}}><section className="wrap narrow portal prose s3a-page-shell">
  <a href={back} className="textlink s3a-back-link">Back to Student Directory</a>
  <div className="s3a-page-head">
   <div className="s3a-page-head-copy">
    <span className="s3a-badge s3a-badge--danger">Bulk deletion review</span>
    <h1>Delete selected students</h1>
   </div>
  </div>
  {!found.length?<div className="panel formpanel s3a-card"><p>No valid students were selected.</p></div>:<div className="panel formpanel s3a-card">
   <dl className="student-profile-metrics">
    <div><dt>Selected</dt><dd>{found.length}</dd></div>
    <div><dt>Eligible to delete</dt><dd>{deletable.length}</dd></div>
    <div><dt>Protected (kept)</dt><dd>{blocked.length}</dd></div>
   </dl>
   <p>{found.length} selected · <strong>{deletable.length}</strong> can be deleted · <strong>{blocked.length}</strong> will be kept.</p>
   {deletable.length>0&&<><h2>Will be permanently deleted</h2><ul className="portal-checklist">{deletable.map(({it,target})=><li key={it.kind+it.id}><strong>{target!.name}</strong><span>{target!.email} · {target!.accounts} account{target!.accounts===1?"":"s"} · {target!.applications} unpaid application{target!.applications===1?"":"s"}</span></li>)}</ul></>}
   {blocked.length>0&&<><h2>Kept (protected records)</h2><p className="mutedbox s3a-callout s3a-callout--warn">Paid, refunded, waived, enrolled or recorded-learning history is never deleted.</p><ul className="portal-checklist">{blocked.map(({it,target})=><li key={it.kind+it.id}><strong>{target!.name}</strong><span>{target!.email}</span><span className="admin-field-hint">Kept because of: {target!.reasons.join(" · ")}.</span><a className="textlink" href={"/admin?section=students&view=roster&studentQ="+encodeURIComponent(target!.email)}>Open in Student Directory</a></li>)}</ul><p className="admin-field-hint">These records protect payments, certificates and attendance, so they cannot be removed from here. To delete a student, first make sure they have no paid, accepted, enrolled or learning records.</p></>}
   {deletable.length>0?<form action="/admin/students/delete/bulk/confirm" method="post" className="formpanel">
    {deletable.map(({it})=><input key={it.kind+it.id} type="hidden" name="item" value={it.kind+":"+it.id}/>)}
    <p className="s3a-callout s3a-callout--danger" role="alert"><strong>Permanent action:</strong> removes each student’s account, unpaid applications, billing and contact details, wishlist, saved preferences and college ID. This cannot be undone.</p>
    <label>Type DELETE to confirm deleting {deletable.length} student{deletable.length===1?"":"s"}<input name="confirm_word" required pattern="DELETE" placeholder="DELETE" autoComplete="off"/></label>
    <div className="actions"><button className="btn student-delete-button" type="submit">Permanently delete {deletable.length}</button><a className="btn secondary" href={back}>Cancel</a></div>
   </form>:<div className="actions"><button type="button" className="btn secondary" disabled>Deletion blocked (protected records)</button><a className="btn secondary" href={back}>Back</a></div>}
  </div>}
 </section></Frame>;
}
