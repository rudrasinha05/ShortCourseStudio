import "./certificate-sheet.css";
import {encodeQrMatrix,qrSvgPath} from "@/lib/qr-svg";

export type CertificateQr={viewBoxSize:number;pathData:string};
export type CertificateSheetProps={
 name:string;course:string;issuedOn?:string;certId?:string;
 // Optional issuer-recorded values. Never infer course duration or dates from the credential ID.
 duration?:string;coursePeriod?:string;verifyUrl?:string;qr?:CertificateQr|null;sample?:boolean;
 // Retained for compatibility with existing callers; not displayed on the certificate.
 courseId?:string;batchId?:string;
 // Programme the certificate belongs to. Defaults to STEP with the GL Bajaj marks.
 programName?:string;glb?:boolean;
};
const SAMPLE_VERIFY_URL="https://www.shortcoursestudio.in/certificate";
const SAMPLE_QR=qrSvgPath(encodeQrMatrix(SAMPLE_VERIFY_URL));
const authorities=["Head, CSE (AI)","Director","Head, CDC"];

function fittedFont(value:string,base:number,min:number,limit:number){
 return `${Math.max(min,Math.min(base,base*limit/Math.max(value.length,1)))}cqw`;
}

export function CertificateSheet({name,course,issuedOn,certId,duration,coursePeriod,verifyUrl,qr,sample=false,programName="STEP",glb=true}:CertificateSheetProps){
 const verification=verifyUrl||SAMPLE_VERIFY_URL;
 const shortUrl=verification.replace(/^https?:\/\//,"");
 const shownQr=sample?SAMPLE_QR:qr;
 const displayedName=sample?"Demo Student":name;
 const displayedCourse=sample?"[Course Title]":course;
 const metadata=[
  {label:"Course duration",value:sample?"XX hours | XX sessions":duration},
  {label:"Course period",value:sample?"DD MMM - DD MMM YYYY":coursePeriod},
  {label:"Issued on",value:sample?"DD MMM YYYY":issuedOn}
 ].filter(field=>Boolean(field.value));
 return <div className="cs-viewport"><figure className={"cs-sheet"+(sample?" is-sample":"")} aria-label={sample?"Sample certificate of completion, not issued":"Certificate of completion"}>
  <div className="cs-frame" aria-hidden="true"><div className="cs-frame-in"/></div>
  {["tl","tr","bl","br"].map(c=><span key={c} className={"cs-corner "+c} aria-hidden="true"/>)}
  <div className="cs-body">
   <header className="cs-head">
    {glb?<div className="cs-brand"><img src="/gl-bajaj-emblem.png" alt="GL Bajaj emblem" width="420" height="423"/><strong>GL Bajaj</strong><span>Institute of Technology &amp; Management</span></div>:<div className="cs-brand"><strong>Short Course Studio</strong></div>}
    <div className="cs-brand cs-brand-center"><img src="/logo-shield.svg" alt="Short Course Studio shield" width="64" height="64"/><strong>Short Course Studio</strong><span>Classroom to career-ready skills</span></div>
    <div className="cs-brand cs-brand-codechef"><img src="/certificate-codechef.webp" alt="CodeChef" width="258" height="100"/></div>
   </header>
   <p className="cs-depts">Department of Computer Science and Engineering (Artificial Intelligence)<br/>Career Development Cell (CDC)</p>
   <p className="cs-program">Skill Training and Enhancement Program (STEP)</p>
   <h2 className="cs-title">Certificate of Completion</h2>
   <div className="cs-title-rule" aria-hidden="true"><span/></div>
   <p className="cs-award">This is awarded to</p>
   <p className="cs-name" style={{fontSize:fittedFont(displayedName,5,2.6,36)}}>{displayedName}</p>
   <p className="cs-lead">for successfully completing the instructor-led short-term course</p>
   <p className="cs-course" style={{fontSize:fittedFont(displayedCourse,3.4,1.8,48)}}>{displayedCourse}</p>
   <p className="cs-requirements">and meeting the prescribed learning and assessment requirements under {programName},<br/>including guided practical training, course assessments and the final assessment{glb?" on CodeChef":""}.</p>
   <dl className="cs-meta" style={{gridTemplateColumns:`repeat(${metadata.length||1}, minmax(0, 1fr))`}}>
    {metadata.map(field=><div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}
   </dl>
   <div className="cs-signatures">{authorities.map(authority=><div className="cs-sign" key={authority}><i/><strong>{authority}</strong><span>{glb?"GL Bajaj Institute of Technology & Management":"Short Course Studio"}</span></div>)}</div>
   <footer className="cs-foot">
    <div className="cs-credential"><span>Credential ID</span><strong>{sample?"SCS-SAMPLE-0001":certId}</strong>{sample&&<b>Specimen - not issued</b>}</div>
    <div className="cs-verify-copy"><strong>Verify a certificate online</strong><a href={verification}>{sample?"www.shortcoursestudio.in/certificate":shortUrl}</a>{sample&&<><span>Sample QR opens the verification portal only.</span><span>Signature and logo usage subject to institutional approval.</span></>}</div>
    <div className="cs-verify-qr">{shownQr?<svg viewBox={`0 0 ${shownQr.viewBoxSize} ${shownQr.viewBoxSize}`} role="img" aria-label={sample?"QR code for certificate verification portal":"QR code to verify certificate "+certId} shapeRendering="crispEdges"><rect width={shownQr.viewBoxSize} height={shownQr.viewBoxSize} fill="#fff"/><path d={shownQr.pathData} fill="#173044"/></svg>:null}</div>
   </footer>
  </div>
  {sample&&<div className="cs-watermark" aria-hidden="true"><div>{Array.from({length:42},(_,i)=><span key={i}>SAMPLE - NOT ISSUED</span>)}</div></div>}
 </figure></div>;
}
