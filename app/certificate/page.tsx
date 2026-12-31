import "@/app/public-restyle.css";
import {Frame} from "@/app/ui";
import {verifyCertificate,certificateProgram,verifyCertificateRevocation} from "@/lib/admin-controls";
import {db} from "@/lib/enrollment";
import {checkRateLimit} from "@/lib/rate-limit";
import {headers} from "next/headers";
import {flagEnabled} from "@/lib/feature-flags";
import {certificateLifecycleFor} from "@/lib/academic-extensions";
import {encodeQrMatrix,qrSvgPath} from "@/lib/qr-svg";
import {getSiteBaseUrl} from "@/lib/seo";
import {CertificateShare} from "./certificate-links";
import {CertificateSheet} from "./certificate-sheet";
import {IndependentCertificateSheet} from "./independent-sheet";
import {independentCertificate} from "@/lib/certificate-templates";
export const dynamic="force-dynamic";
export const metadata={title:"Verify a certificate",robots:{index:false,follow:false},referrer:"no-referrer"};
const issuedLong=(v?:string|null)=>{const d=v?new Date(v):null;return d&&!isNaN(+d)?d.toLocaleDateString("en-IN",{day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Kolkata"}):v?.slice(0,10)};
export default async function Certificate({searchParams}:{searchParams:Promise<{id?:string}>}){
 const p=await searchParams,id=typeof p.id==="string"?p.id.trim().toUpperCase():"";
 // Certificate numbers follow a pattern, so lookups are limited per visitor to make bulk harvesting of names slow.
 const lookupAllowed=!id||await checkRateLimit(await headers(),{action:"certificate-verify",ipLimit:60,unknownIpLimit:300});
 if(!lookupAllowed)return <Frame><section className="wrap prose cs-page"><h1>Certificate verification</h1><p role="alert">Too many verification requests from this connection. Please wait a few minutes and try again.</p></section></Frame>;
 const record=id?await verifyCertificate(id):null;
 const prog=id&&record?await certificateProgram(id):null;
 const indep=id&&record?await independentCertificate(id):null;
 const life=id&&await flagEnabled(db(),"certificate_lifecycle")?await certificateLifecycleFor(id):null;
 const revoked=!record&&id?await verifyCertificateRevocation(id):null;
 const parts=id.match(/^SCS-([A-Z0-9]{2,6})-(\d{4}-(?:B\d{1,4}|\d{2})|B\d{2})-\d{4,6}$/);
 const showShare=!!record&&life?.state!=="held";
 const verifyOrigin=showShare?(await getSiteBaseUrl())?.origin??"https://www.shortcoursestudio.in":"";
 const verifyUrl=showShare?`${verifyOrigin}/certificate?id=${encodeURIComponent(id)}`:"";
 const qr=showShare?qrSvgPath(encodeQrMatrix(verifyUrl)):null;
 return <Frame><section className="wrap prose cs-page"><h1>Certificate verification</h1>
 {!record&&life?.state==="reissued"&&life.replaced_by_certificate_id?<div className="panel formpanel" role="alert"><h2>Certificate replaced</h2><p>The number <strong>{id}</strong> was replaced on {life.updated_at.slice(0,10)}. The current certificate number is <strong>{life.replaced_by_certificate_id}</strong>.</p><div className="actions"><a className="textlink" href={"/certificate?id="+encodeURIComponent(life.replaced_by_certificate_id)}>Verify the new number</a></div></div>:record?<div className="panel formpanel"><h2 className="no-print">Certificate verified</h2>{life?.state==="held"&&<p role="alert" className="error">This certificate is on hold. It is not valid until the hold is lifted.</p>}{life?.state==="corrected"&&<p>This certificate was corrected on {life.updated_at.slice(0,10)}.</p>}{life?.replaces_certificate_id&&<p>This certificate replaces <strong>{life.replaces_certificate_id}</strong>.</p>}<p className="cs-sr">This certifies that <strong>{record.issued_name}</strong> completed <strong>{record.issued_course}</strong>. Issued {record.issued_at?.slice(0,10)} · {id}.{parts&&<> Course ID <strong>{parts[1]}</strong> · Batch ID <strong>{parts[1]}-{parts[2]}</strong></>}</p>{life?.state!=="held"&&(indep?<IndependentCertificateSheet name={record.issued_name??""} course={record.issued_course??""} issuedOn={issuedLong(record.issued_at)} certId={id} duration={indep.duration} verifyUrl={verifyUrl} qr={qr} authority={indep.template.authority} signatory={indep.template.signatory} showLogo={indep.template.showLogo} showQr={indep.template.showQr}/>:<CertificateSheet name={record.issued_name??""} course={record.issued_course??""} issuedOn={issuedLong(record.issued_at)} certId={id} courseId={parts?.[1]} batchId={parts?parts[1]+"-"+parts[2]:undefined} verifyUrl={verifyUrl} qr={qr} programName={prog?.name} glb={prog?.glb}/>)}{showShare&&qr&&<CertificateShare verifyUrl={verifyUrl} certId={id} issuedName={record.issued_name??""} issuedCourse={record.issued_course??""} qrViewBox={qr.viewBoxSize} qrPath={qr.pathData}/>}<div className="actions"><a className="textlink" href="/certificate">Verify another certificate</a></div></div>:<>
  {revoked?<div className="panel formpanel" role="alert"><h2>Certificate revoked</h2><p>No valid certificate found for <strong>{id}</strong>. This certificate was revoked on {revoked.created_at.slice(0,10)}.</p>{parts&&<p>Course ID <strong>{parts[1]}</strong> · Batch ID <strong>{parts[1]}-{parts[2]}</strong></p>}</div>:id&&<p role="alert" className="error">No valid certificate found for this ID.{parts&&<> Course ID <strong>{parts[1]}</strong> · Batch ID <strong>{parts[1]}-{parts[2]}</strong>.</>}</p>}
  <form className="panel formpanel" method="get"><label>Certificate ID<input name="id" required maxLength={40} defaultValue={id}/></label><button className="btn primary">Verify certificate</button></form>
 </>}
 {!indep&&<section className="panel formpanel cs-sample-panel" aria-labelledby="sample-certificate-heading">
  <h2 id="sample-certificate-heading">Sample completion certificate</h2>
  <p>See the standard certificate layout for Short Course Studio courses. The sample includes the department and signature lines for the Head of CDC, the Head of CSE (AI), and the Director of GL Bajaj. The sample below uses a demo name and is not a verified credential.</p>
  <CertificateSheet sample name="Demo Student" course="[Course Title]"/><div className="actions"><a className="btn secondary" href="/sample-certificate.pdf?v=cdc-cell" target="_blank" rel="noopener">View sample certificate (PDF)</a></div>
 </section>}
 </section></Frame>;
}
