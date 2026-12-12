import "@/app/public-restyle.css";
import {CRASH_TITLE} from "@/lib/courses";
import {Frame} from "@/app/ui";
import {verifyCertificate,verifyCertificateRevocation} from "@/lib/admin-controls";
import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {certificateLifecycleFor} from "@/lib/academic-extensions";
import {SITE_NAME} from "@/lib/programme";
export const dynamic="force-dynamic";
export const metadata={title:"Verify a certificate",robots:{index:false,follow:false},referrer:"no-referrer"};
export default async function Certificate({searchParams}:{searchParams:Promise<{id?:string}>}){
 const p=await searchParams,id=typeof p.id==="string"?p.id.trim().toUpperCase():"";
 const record=id?await verifyCertificate(id):null;
 const life=id&&await flagEnabled(db(),"certificate_lifecycle")?await certificateLifecycleFor(id):null;
 const revoked=!record&&id?await verifyCertificateRevocation(id):null;
 const parts=id.match(/^SCS-([A-Z0-9]{2,6})-(\d{4}-(?:B\d{1,4}|\d{2}))-\d{4,6}$/);
 return <Frame><section className="wrap narrow prose">
  <span className="k-pill" style={{marginBottom:10}}>Public credential check</span>
  <h1>Certificate verification</h1>
  <p style={{marginBottom:20}}>Type the certificate number printed under the QR code or at the bottom of the certificate.</p>
  {!record&&life?.state==="reissued"&&life.replaced_by_certificate_id?<div className="panel formpanel" role="alert"><h2>Certificate replaced</h2><p>The number <strong>{id}</strong> was replaced on {life.updated_at.slice(0,10)}. The current certificate number is <strong>{life.replaced_by_certificate_id}</strong>.</p><div className="actions"><a className="textlink" href={"/certificate?id="+encodeURIComponent(life.replaced_by_certificate_id)}>Verify the new number</a></div></div>:record?<div className="k-cert-frame">
   <div className="k-cert-frame-inner">
    <div style={{display:"flex",justifyContent:"center",gap:8,alignItems:"center"}}>
     <span className="k-pill"><span className="k-pill-dot" aria-hidden="true"/>Verified credential</span>
     {life?.state==="corrected"&&<span className="k-pill warn">Corrected {life.updated_at.slice(0,10)}</span>}
    </div>
    <p className="k-cert-kicker">{SITE_NAME} · Certificate of Completion</p>
    <h2 className="k-cert-recipient">{record.issued_name}</h2>
    {life?.state==="held"&&<p role="alert" className="error">This certificate is on hold. It is not valid until the hold is lifted.</p>}
    {life?.replaces_certificate_id&&<p>This certificate replaces <strong>{life.replaces_certificate_id}</strong>.</p>}
    <p>This certifies that <strong>{record.issued_name}</strong> completed <strong>{record.issued_course}</strong>.</p>
    <p className="mono" style={{fontSize:14,color:"var(--k-muted)"}}>Issued {record.issued_at?.slice(0,10)} · {id}</p>
    {parts&&<p style={{fontSize:14}}>Course ID <strong className="mono">{parts[1]}</strong> · Batch ID <strong className="mono">{parts[1]}-{parts[2]}</strong></p>}
    <div className="actions" style={{justifyContent:"center",marginTop:8}}><a className="btn secondary" href="/certificate">Verify another certificate</a></div>
   </div>
  </div>:<>
   {revoked?<div className="panel formpanel" role="alert"><h2>Certificate revoked</h2><p>No valid certificate found for <strong>{id}</strong>. This certificate was revoked on {revoked.created_at.slice(0,10)}.</p>{parts&&<p>Course ID <strong>{parts[1]}</strong> · Batch ID <strong>{parts[1]}-{parts[2]}</strong></p>}</div>:id&&<p role="alert" className="error">No valid certificate found for this ID.{parts&&<> Course ID <strong>{parts[1]}</strong> · Batch ID <strong>{parts[1]}-{parts[2]}</strong>.</>}</p>}
   <form className="panel formpanel" method="get"><label>Certificate ID<input name="id" required maxLength={40} defaultValue={id} placeholder="SCS-PDA-2612-01-0042"/></label><button className="btn primary">Verify certificate</button></form>
  </>}
  <section className="panel formpanel" aria-labelledby="sample-certificate-heading">
   <h2 id="sample-certificate-heading">Sample completion certificate</h2>
   <p>See the certificate layout for {CRASH_TITLE}. The sample includes the department and spaces for the head of CDC, head of department and director to sign. It uses a demo name and is not a verified credential.</p>
   <div className="actions"><a className="btn secondary" href="/sample-certificate.pdf?v=signatories" target="_blank" rel="noopener">View sample certificate (PDF)</a></div>
  </section>
 </section></Frame>;
}
