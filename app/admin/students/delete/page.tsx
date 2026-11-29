import Link from "next/link";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {isAdminIdentity} from "@/lib/enrollment";
import {requestIdentity} from "@/lib/portals";
import {getStudentDeletionTarget} from "@/lib/student-deletion";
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
 return <Frame portalHeader={{role:"Admin",path:"/admin",signedIn:true}}><section className="wrap narrow prose">
  <Link href="/admin?section=students&view=roster" className="textlink">Back to Student Directory</Link>
  <h1>Delete student</h1>
  {!target?<div className="panel formpanel"><p>Student record not found.</p></div>:
  <div className="panel formpanel">
   <h2>{target.name}</h2><p>{target.email}</p>
   <dl className="receipt-details"><dt>Registered accounts</dt><dd>{target.accounts}</dd><dt>Applications</dt><dd>{target.applications}</dd><dt>Protected records</dt><dd>{target.protectedRecords}</dd></dl>
   {params.error&&reasons[params.error]&&<p className="mutedbox" role="alert">{reasons[params.error]}</p>}
   {target.protectedRecords>0?<p className="mutedbox" role="alert">Permanent deletion unavailable: this student has paid, refunded, waived, enrolled or recorded-learning history. Preserve these records for financial and academic accountability.</p>:
   <>
    <p role="alert"><strong>Permanent action:</strong> This removes the student account, all unpaid applications for this email, attached billing/contact information, wishlist, saved preferences and associated college ID where available. The student will lose access and cannot recover these records.</p>
    <form action="/admin/students/delete/confirm" method="post" className="formpanel">
     {account&&<input type="hidden" name="account" value={account}/>}
     {application&&<input type="hidden" name="application" value={application}/>}
     <label>Type the exact student email to confirm<input name="confirm_email" type="email" required autoComplete="off" placeholder={target.email}/></label>
     <label>Type DELETE to confirm<input name="confirm_word" required pattern="DELETE" placeholder="DELETE" autoComplete="off"/></label>
     <div className="actions"><button className="btn student-delete-button" type="submit">Permanently delete student</button><Link className="btn secondary" href="/admin?section=students&view=roster">Cancel</Link></div>
    </form>
   </>}
  </div>}
 </section></Frame>;
}
