import {headers} from "next/headers";
import Link from "next/link";
import {redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {isAdminIdentity,db} from "@/lib/enrollment";
import {requestIdentity} from "@/lib/portals";
export const dynamic="force-dynamic";
export const metadata={title:"College ID verification",robots:{index:false,follow:false}};
type Entry={student_id:string;full_name:string;email:string;programme:string;academic_year:string;college_id_key:string;id_status:string;completed_at:string;reviewed_at:string};
export default async function CollegeIds(){
 const h=await headers(),user=requestIdentity(h);
 if(!user)redirect("/admin/login");
 if(!isAdminIdentity(h))return <Frame><section className="wrap narrow prose"><h1>Access denied</h1><p>College ID verification is restricted to administrators.</p></section></Frame>;
 const rows=(await db().prepare("SELECT o.student_id,a.full_name,a.email,o.programme,o.academic_year,o.college_id_key,o.id_status,o.completed_at,o.reviewed_at FROM student_onboarding o JOIN student_accounts a ON a.id=o.student_id WHERE o.college_type='glbajaj' AND o.college_id_key<>'' ORDER BY CASE o.id_status WHEN 'pending' THEN 0 ELSE 1 END,o.completed_at DESC LIMIT 100").all<Entry>()).results;
 return <Frame portalHeader={{role:"Admin",path:"/admin",signedIn:true}}><section className="wrap prose">
 <Link href="/admin?section=students&view=roster" className="textlink">Back to Student directory</Link>
 <span className="eyebrow">ADMIN — STUDENT VERIFICATION</span><h1>GL Bajaj college ID review</h1>
 <p>Confirm the student's identity and current GL Bajaj enrollment from a trusted institutional source before approving free course access. The uploaded document alone is not enough.</p>
 <p className="mutedbox">Pending requests: {rows.filter(r=>r.id_status==="pending").length}. Approval applies to subsequent applications and never charges an external student's fee to the institution.</p>
 <div className="info-questions">{rows.map(r=><section className="panel portal-panel" key={r.student_id}>
   <h2>{r.full_name}</h2><p>{r.email} · {r.programme} · Year {r.academic_year}</p>
   <p>Status: <strong>{r.id_status}</strong></p>
   <div className="actions"><a className="btn secondary" href={"/admin/college-ids/"+r.student_id} target="_blank" rel="noopener noreferrer">View private college ID</a>
   {r.id_status==="pending"&&<><form action={"/admin/college-ids/"+r.student_id} method="post"><button className="btn primary" name="decision" value="verify">Approve verified ID</button></form>
   <form action={"/admin/college-ids/"+r.student_id} method="post"><button className="btn secondary" name="decision" value="reject">Reject ID</button></form></>}</div>
  </section>)}</div>
  {!rows.length&&<p className="mutedbox">No college IDs have been submitted.</p>}
 </section></Frame>;
}
