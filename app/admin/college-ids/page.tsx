import "../s3-admin.css";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {PortalNotice} from "@/app/portal-ui";
import {Frame} from "@/app/ui";
import {adminTarget} from "@/lib/admin-navigation";
import {isAdminIdentity,db} from "@/lib/enrollment";
import {requestIdentity} from "@/lib/portals";
export const dynamic="force-dynamic";
export const metadata={title:"College ID verification",robots:{index:false,follow:false}};
type Entry={student_id:string;full_name:string;email:string;programme:string;academic_year:string;college_id_key:string;id_status:string;completed_at:string;reviewed_at:string};
const fmt=new Intl.DateTimeFormat("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Kolkata"});
const when=(s:string)=>Number.isFinite(Date.parse(s))?fmt.format(new Date(s)):"Not recorded";
export default async function CollegeIds({searchParams}:{searchParams:Promise<{status?:string;filter?:string;q?:string}>}){
 const h=await headers(),user=requestIdentity(h);
 if(!user)redirect("/admin/login");
 if(!isAdminIdentity(h))return <Frame><section className="wrap narrow prose"><h1>Access denied</h1><p>College ID verification is restricted to administrators.</p></section></Frame>;
 const p=await searchParams;
 const filter=p.filter==="pending"||p.filter==="verified"||p.filter==="rejected"?p.filter:"all";
 const q=typeof p.q==="string"?p.q.trim().slice(0,120):"";
 const term=q.toLowerCase();
 const rows=(await db().prepare("SELECT o.student_id,a.full_name,a.email,o.programme,o.academic_year,o.college_id_key,o.id_status,o.completed_at,o.reviewed_at FROM student_onboarding o JOIN student_accounts a ON a.id=o.student_id WHERE o.college_type='glbajaj' AND o.college_id_key<>'' ORDER BY CASE o.id_status WHEN 'pending' THEN 0 ELSE 1 END,o.completed_at DESC LIMIT 100").all<Entry>()).results;
 const counts={
  all:rows.length,
  pending:rows.filter(r=>r.id_status==="pending").length,
  verified:rows.filter(r=>r.id_status==="verified").length,
  rejected:rows.filter(r=>r.id_status==="rejected").length,
 };
 const filtered=rows.filter(r=>(filter==="all"||r.id_status===filter)&&(!term||`${r.full_name} ${r.email} ${r.programme}`.toLowerCase().includes(term)));
 const notice=p.status==="verified"?"College ID marked as verified. Subsequent applications from this student receive the GL Bajaj fee waiver.":p.status==="rejected"?"College ID rejected. The student will see the rejection in their profile and can upload a replacement ID.":undefined;
 return <Frame portalHeader={{role:"Admin",path:"/admin",signedIn:true}}><section className="wrap portal prose s3a-page-shell">
 <a href="/admin?section=students&view=roster" className="textlink s3a-back-link">Back to Student directory</a>
 <div className="s3a-page-head">
  <div className="s3a-page-head-copy">
   <span className="eyebrow">ADMIN — STUDENT VERIFICATION</span>
   <h1>GL Bajaj college ID review</h1>
   <p>Confirm student identity and current GL Bajaj enrollment from a trusted institutional source before approving free course access. The uploaded document alone is not enough.</p>
  </div>
  <span className={counts.pending>0?"s3a-badge s3a-badge--warn":"s3a-badge"}>{counts.pending} pending review</span>
 </div>
 <PortalNotice message={notice} ok={p.status==="verified"||p.status==="rejected"}/>
 <dl className="student-profile-metrics">
  <div><dt>Pending review</dt><dd>{counts.pending}</dd><small>Awaiting decision</small></div>
  <div><dt>Verified</dt><dd>{counts.verified}</dd><small>Fee waiver enabled</small></div>
  <div><dt>Rejected</dt><dd>{counts.rejected}</dd><small>Can upload replacement</small></div>
 </dl>
 <nav className="admin-tabs s3a-chip-bar" aria-label="College ID status filters">
  {(["all","pending","verified","rejected"] as const).map(f=>{
   const label={all:`All (${counts.all})`,pending:`Pending (${counts.pending})`,verified:`Verified (${counts.verified})`,rejected:`Rejected (${counts.rejected})`}[f];
   return <a key={f} aria-current={filter===f?"page":undefined} href={"/admin/college-ids?"+new URLSearchParams({...(f!=="all"?{filter:f}:{}),...(q?{q}:{})})}>{label}</a>;
  })}
 </nav>
 <form className="panel formpanel admin-filters s3a-toolbar" method="get" action="/admin/college-ids">
  {filter!=="all"&&<input type="hidden" name="filter" value={filter}/>}
  <label>Search student or programme<input name="q" maxLength={120} defaultValue={q} placeholder="Name, email or programme"/></label>
  <div className="actions"><button className="btn secondary">Filter</button>{(filter!=="all"||q)&&<a className="textlink" href="/admin/college-ids">Clear filters</a>}</div>
 </form>
 <p className="mutedbox s3a-callout s3a-callout--warn">Pending requests: {counts.pending}. Approval applies to subsequent applications and never charges an external student fee to the institution.</p>
 <div className="info-questions s3a-record-list">{filtered.map(r=>{
  const badgeCls=r.id_status==="verified"?"s3a-badge":r.id_status==="rejected"?"s3a-badge s3a-badge--danger":"s3a-badge s3a-badge--warn";
  return <section className="panel portal-panel s3a-card" key={r.student_id}>
   <div className="s3a-card-head">
    <div><h2>{r.full_name}</h2><p>{r.email} · {r.programme} · Year {r.academic_year}</p></div>
    <span className={badgeCls}>{r.id_status}</span>
   </div>
   <p>Status: <strong>{r.id_status}</strong> · Submitted {when(r.completed_at)}{r.reviewed_at?` · Reviewed ${when(r.reviewed_at)}`:""}</p>
   <div className="actions">
    <a className="btn secondary" href={"/admin/college-ids/"+r.student_id} target="_blank" rel="noopener noreferrer">View private college ID</a>
    <a className="textlink" href={adminTarget("applications",{q:r.email})}>View applications</a>
    {r.id_status==="pending"?<>
     <form action={"/admin/college-ids/"+r.student_id} method="post"><button className="btn primary" name="decision" value="verify">Approve verified ID</button></form>
     <form action={"/admin/college-ids/"+r.student_id} method="post"><button className="btn secondary s3a-btn-danger" name="decision" value="reject">Reject ID</button></form>
    </>:<>
     <button type="button" className="btn secondary" disabled>Approve verified ID</button>
     <button type="button" className="btn secondary" disabled>Reject ID</button>
    </>}
   </div>
   <small className="admin-field-hint">{r.id_status==="pending"
    ?"What this changes: Approving waives fees on future applications from this verified account; rejecting keeps fees required until a new ID is uploaded."
    :`Why disabled & where to fix: This ID is already ${r.id_status}. Verification actions stay disabled until the student uploads a replacement ID at /profile/complete.`}</small>
  </section>;})}</div>
  {!filtered.length&&<p className="mutedbox">{rows.length?"No college ID requests match these filters.":"No college IDs have been submitted."}</p>}
 </section></Frame>;
}
