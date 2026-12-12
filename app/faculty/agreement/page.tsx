import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {AGREEMENT_CLAUSES,AGREEMENT_VERSION,facultyDesk,signedAgreement} from "@/lib/faculty-missing";
import {FacultyShell} from "../faculty-missing-shell";
export const dynamic="force-dynamic";
export const metadata={title:"Faculty agreement",robots:{index:false,follow:false}};

export default async function Page({searchParams}:{searchParams:Promise<{notice?:string}>}){
 const [h,p]=await Promise.all([headers(),searchParams]),desk=await facultyDesk(h);
 if(!desk||!desk.faculty)redirect("/faculty/login");
 if(!await flagEnabled(db(),"faculty_agreement"))notFound();
 const signed=await signedAgreement(desk);
 return <FacultyShell title="Faculty agreement" notice={typeof p.notice==="string"?p.notice:undefined}>
  <section className="ax-card" aria-labelledby="agr-h"><h2 id="agr-h">Agreement version {AGREEMENT_VERSION}</h2>
   <ol>{AGREEMENT_CLAUSES.map(c=><li key={c}>{c}</li>)}</ol>
  </section>
  {signed?<section className="ax-card"><h2>Signed</h2><p>Signed by {signed.signed_name} on {signed.signed_at.slice(0,10)}.</p><p>Record reference: {signed.text_hash.slice(0,16)}</p></section>
   :<form method="post" action="/faculty/agreement/act" className="ax-card ax-form">
    <label>Type your full name to sign<input name="name" required maxLength={80} autoComplete="name" defaultValue=""/></label>
    <label><input type="checkbox" name="consent" value="yes" required/> I have read this agreement and agree to it.</label>
    <button className="btn primary">Sign agreement</button></form>}
 </FacultyShell>;
}
