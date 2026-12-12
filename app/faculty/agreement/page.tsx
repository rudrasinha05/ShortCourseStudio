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
 return <FacultyShell title="Faculty agreement" subtitle="Review the teaching terms and record your e-signature." badge={signed?"Signed":"Action needed"} active="/faculty/agreement" notice={typeof p.notice==="string"?p.notice:undefined}>
  <div className="k-fs-two-col">
   <div className="ax-stack">
    <section className="k-fs-guideline-card" aria-labelledby="agr-h">
     <div className="k-fs-guideline-head">
      <h2 id="agr-h" style={{margin:0}}>Agreement version {AGREEMENT_VERSION}</h2>
      <span className="k-fs-chip mono">{AGREEMENT_VERSION}</span>
     </div>
     <ol>{AGREEMENT_CLAUSES.map(c=><li key={c}><span>{c}</span></li>)}</ol>
    </section>
    {signed?<section className="k-fs-card ax-stack">
     <div className="k-fs-record-top">
      <h2 style={{margin:0}}>Signed</h2>
      <span className="k-fs-chip">Verified signature</span>
     </div>
     <p>Signed by {signed.signed_name} on {signed.signed_at.slice(0,10)}.</p>
     <p className="k-fs-mono" style={{color:"var(--k-muted)"}}>Record reference: {signed.text_hash.slice(0,16)}</p>
    </section>
    :<form method="post" action="/faculty/agreement/act" className="k-fs-card ax-form">
     <h2 style={{margin:0}}>Sign agreement</h2>
     <label>Type your full name to sign<input name="name" required maxLength={80} autoComplete="name" defaultValue="" placeholder={desk.faculty.name}/></label>
     <label className="check" style={{display:"flex",alignItems:"center",gap:10,minHeight:"var(--tap)"}}><input type="checkbox" name="consent" value="yes" required style={{width:18,height:18}}/> I have read this agreement and agree to it.</label>
     <button className="btn primary">Sign agreement</button>
    </form>}
   </div>
   <aside className="k-fs-aside-stack" aria-label="Payout and privacy information">
    <div className="k-fs-card">
     <div className="k-fs-mint-callout">
      <strong>Bank details &amp; payouts</strong>
      Your payout bank details are encrypted at rest and only the last four digits are shown. Changing bank details requires administrator re-verification.
     </div>
    </div>
    <div className="k-fs-card ax-stack">
     <h2 style={{margin:0,fontSize:16}}>Payout setup</h2>
     <p className="k-fs-sub" style={{margin:0}}>Keep your bank account and PAN up to date in your Faculty income workspace.</p>
     <a className="btn secondary" href="/faculty?view=income">Open payout &amp; bank details</a>
    </div>
   </aside>
  </div>
 </FacultyShell>;
}
