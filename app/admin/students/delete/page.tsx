import "../../s3-admin.css";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {adminTarget,adminUrl} from "@/lib/admin-navigation";
import {isAdminIdentity} from "@/lib/enrollment";
import {requestIdentity} from "@/lib/portals";
import {getStudentDeletionScope,getStudentDeletionTarget} from "@/lib/student-deletion";
export const dynamic="force-dynamic";
export const metadata={title:"Delete student | Admin",robots:{index:false,follow:false}};
const reasons:Record<string,string>={
 protected:"This student has paid, refunded, waived, enrolled, or learning-related records. Permanent deletion is blocked to protect financial and academic history.",
 linked:"This account is linked to applications under a different email. The account cannot be deleted from this email group.",
 "storage-unavailable":"Private college ID storage is temporarily unavailable. Deletion was not performed.",
 retry:"The deletion could not be completed safely. No deletion was confirmed. Try again.",
};
export default async function DeleteStudentPage({searchParams}:{searchParams:Promise<{account?:string;application?:string;error?:string}>}){
 const h=await headers(),identity=requestIdentity(h);
 if(!identity)redirect("/admin/login");
 if(!isAdminIdentity(h))return <Frame><section className="wrap narrow prose"><h1>Access denied</h1><p>Only administrators can delete student records.</p></section></Frame>;
 const params=await searchParams;
 const account=typeof params.account==="string"?params.account:"";
 const application=typeof params.application==="string"?params.application:"";
 const target=await getStudentDeletionTarget({account,application});
 const scope=target?await getStudentDeletionScope(target.email):null;
 return <Frame portalHeader={{role:"Admin",path:"/admin",signedIn:true}}><section className="wrap portal prose s3a-page-shell">
  <a href="/admin?section=students&view=roster" className="textlink s3a-back-link">Back to Student Directory</a>
  <div className="s3a-page-head">
   <div className="s3a-page-head-copy">
    <span className="s3a-badge s3a-badge--danger">Record retention &amp; deletion</span>
    <h1>Delete student</h1>
    <p>Review record scope before permanently removing an unpaid student account.</p>
   </div>
   {target&&<span className={target.protectedRecords>0?"s3a-badge s3a-badge--warn":"s3a-badge s3a-badge--danger"}>{target.protectedRecords>0?"Protected records":"Eligible to delete"}</span>}
  </div>
  {!target?<div className="panel formpanel s3a-card"><p>Student record not found.</p></div>:
  <div className="s3a-split">
   <div className="panel formpanel s3a-card s3a-split-main">
    <div className="s3a-card-head"><div><h2>{target.name}</h2><p>{target.email}</p></div></div>
    <dl className="receipt-details s3a-kv"><dt>Registered accounts</dt><dd>{target.accounts}</dd><dt>Applications</dt><dd>{target.applications}</dd><dt>Protected records</dt><dd>{target.protectedRecords}</dd>{scope?.hasCollegeId&&<><dt>Uploaded college ID</dt><dd>{scope.collegeIdStatus||"stored"}</dd></>}</dl>
    {scope&&scope.applications.length>0&&<>
     <h3>Scope of records for {target.email}</h3>
     <ul className="portal-checklist">{scope.applications.map(a=>{
      const protectedApp=a.payment_state!=="unpaid"||!!a.payment_id||!!a.order_id||a.class_access!==0||a.review_state==="accepted"||!!a.has_learning;
      return <li key={a.id}>
       <strong>{a.id} · {a.slug} ({a.batch})</strong>
       <span>Review: {a.review_state} · Payment: {a.payment_state} · Access: {a.class_access?"Granted":"Not granted"}{a.has_learning?" · Learning recorded":""}{protectedApp?" · Protected":""}</span>
       <a className="textlink" href={adminTarget("applications",{application:a.id})}>Open application</a>
      </li>;
     })}</ul>
    </>}
    {params.error&&reasons[params.error]&&<p className="mutedbox s3a-callout s3a-callout--danger" role="alert">{reasons[params.error]}</p>}
    {target.protectedRecords>0?<>
     <p className="mutedbox s3a-callout s3a-callout--warn" role="alert">Permanent deletion unavailable: this student has paid, refunded, waived, enrolled or recorded-learning history ({target.reasons.join(" · ")}). Preserve these records for financial and academic accountability.</p>
     <p className="admin-field-hint">Where to review: inspect the protected records in <a className="textlink" href={adminTarget("applications",{q:target.email})}>Student applications</a> or <a className="textlink" href={adminUrl("finance",{view:"finance-ledger"},"finance-workspace")}>Finance → Payment ledger</a>.</p>
     <div className="actions"><button type="button" className="btn secondary" disabled>Deletion blocked (protected records)</button><a className="btn secondary" href="/admin?section=students&view=roster">Back to Student Directory</a></div>
    </>:
    <>
     <p className="s3a-callout s3a-callout--danger" role="alert"><strong>Permanent action:</strong> This removes {target.accounts} student account{target.accounts===1?"":"s"}, {target.applications} unpaid application{target.applications===1?"":"s"} for this email, attached billing/contact information, wishlist, saved preferences{scope?.hasCollegeId?", and the uploaded college ID":""}. The student will lose access and cannot recover these records.</p>
     <form action="/admin/students/delete/confirm" method="post" className="formpanel">
      {account&&<input type="hidden" name="account" value={account}/>}
      {application&&<input type="hidden" name="application" value={application}/>}
      <label>Type the exact student email to confirm<input name="confirm_email" type="email" required autoComplete="off" placeholder={target.email}/></label>
      <label>Type DELETE to confirm<input name="confirm_word" required pattern="DELETE" placeholder="DELETE" autoComplete="off"/></label>
      <div className="actions"><button className="btn student-delete-button" type="submit">Permanently delete student</button><a className="btn secondary" href="/admin?section=students&view=roster">Cancel</a></div>
     </form>
    </>}
   </div>
   <aside className="s3a-split-aside">
    <div className="s3a-card">
     <h3>Retention rules</h3>
     <p className="s3a-callout s3a-callout--warn">Paid, refunded, waived, enrolled, and learning-history records are protected and cannot be deleted permanently.</p>
    </div>
   </aside>
  </div>}
 </section></Frame>;
}
