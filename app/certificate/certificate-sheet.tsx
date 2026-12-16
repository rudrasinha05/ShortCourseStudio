import "./certificate-sheet.css";

export type CertificateQr={viewBoxSize:number;pathData:string};
export type CertificateSheetProps={
 name:string;course:string;issuedOn?:string;certId?:string;courseId?:string;batchId?:string;
 verifyUrl?:string;qr?:CertificateQr|null;sample?:boolean;
};

const Corner=({className}:{className:string})=><svg className={"cs-corner "+className} viewBox="0 0 60 60" aria-hidden="true"><path d="M2 58V2h56" fill="none" stroke="currentColor" strokeWidth="2.2"/><path d="M9 58V9h49" fill="none" stroke="currentColor" strokeWidth=".8"/><circle cx="16" cy="16" r="2.6" fill="currentColor"/><circle cx="16" cy="16" r="5.4" fill="none" stroke="currentColor" strokeWidth=".8"/></svg>;

/** Gold rosette seal. Pure SVG so it prints sharply at any size. */
const Seal=()=><svg className="cs-seal" viewBox="0 0 120 120" role="img" aria-label="Short Course Studio seal">
 <defs><radialGradient id="cs-seal-g" cx="50%" cy="38%" r="70%"><stop offset="0" stopColor="#f3dc9a"/><stop offset=".55" stopColor="#c9993a"/><stop offset="1" stopColor="#8a6320"/></radialGradient></defs>
 <g fill="url(#cs-seal-g)">{Array.from({length:24},(_,i)=><circle key={i} cx={60+49*Math.cos(i*Math.PI/12)} cy={60+49*Math.sin(i*Math.PI/12)} r="9.5"/>)}<circle cx="60" cy="60" r="50"/></g>
 <circle cx="60" cy="60" r="43" fill="none" stroke="#fff7dc" strokeWidth="1.4" opacity=".85"/>
 <circle cx="60" cy="60" r="36" fill="#0e2a47"/><circle cx="60" cy="60" r="33" fill="none" stroke="#e9cf86" strokeWidth=".9"/>
 <path d="M60 36l5.2 10.6 11.7 1.7-8.5 8.3 2 11.6L60 62.6 49.6 68.2l2-11.6-8.5-8.3 11.7-1.7z" fill="#f3dc9a"/>
 <text x="60" y="86" textAnchor="middle" fontSize="4.6" letterSpacing=".6" fill="#f3dc9a" fontFamily="Georgia,serif" fontWeight="700">SHORT COURSE STUDIO</text>
</svg>;

export function CertificateSheet({name,course,issuedOn,certId,courseId,batchId,verifyUrl,qr,sample}:CertificateSheetProps){
 const shortUrl=verifyUrl?verifyUrl.replace(/^https?:\/\//,""):"shortcoursestudio.in/certificate";
 return <figure className={"cs-sheet"+(sample?" is-sample":"")} aria-label={sample?"Sample certificate of completion":"Certificate of completion"}>
  <div className="cs-frame"><div className="cs-frame-in"/></div>
  <Corner className="tl"/><Corner className="tr"/><Corner className="bl"/><Corner className="br"/>
  {sample&&<div className="cs-watermark" aria-hidden="true">{Array.from({length:12},(_,i)=><span key={i}>SAMPLE · NOT ISSUED</span>)}</div>}
  <div className="cs-body">
   <header className="cs-head">
    <div className="cs-brand"><img src="/gl-bajaj-emblem.png" alt="GL Bajaj Group of Institutions" width="420" height="423"/><div><strong>GL Bajaj</strong><span>Institute of Technology &amp; Management</span></div></div>
    <div className="cs-brand cs-brand-r"><div><strong>Short Course Studio</strong><span>Classroom to career-ready skills</span></div><img src="/logo-shield.svg" alt="Short Course Studio" width="64" height="64"/></div>
   </header>
   <p className="cs-depts">Department of Computer Science and Engineering (Artificial Intelligence) <i>•</i> Career Development Centre (CDC)</p>
   <h2 className="cs-title"><span className="cs-sr">Certificate of Completion</span><span aria-hidden="true" className="cs-t1">Certificate</span><small aria-hidden="true">of Completion</small></h2>
   <p className="cs-lead">This is to certify that</p>
   <p className="cs-name">{name}</p>
   <p className="cs-lead">has successfully completed the course</p>
   <p className="cs-course">{course}</p>
   <p className="cs-lead cs-lead-sm">as part of the STEP programme, with all learning, daily tests and the final assessment requirements met.</p>
   <dl className="cs-meta">
    <div><dt>Issued on</dt><dd>{issuedOn||"—"}</dd></div>
    <div><dt>Certificate ID</dt><dd>{certId||"SCS-XXXX-0000-B0-0000"}</dd></div>
    <div><dt>Course ID</dt><dd>{courseId||"—"}</dd></div>
    <div><dt>Batch ID</dt><dd>{batchId||"—"}</dd></div>
   </dl>
   <div className="cs-foot">
    <div className="cs-sign"><i/><span>Head, CDC</span></div>
    <div className="cs-sign"><i/><span>Head, CSE (AI)</span></div>
    <Seal/>
    <div className="cs-sign"><i/><span>Director, GL Bajaj</span></div>
    <div className="cs-verify">
     {qr?<svg viewBox={`0 0 ${qr.viewBoxSize} ${qr.viewBoxSize}`} role="img" aria-label={"QR code to verify certificate "+certId} shapeRendering="crispEdges"><rect width={qr.viewBoxSize} height={qr.viewBoxSize} fill="#fff"/><path d={qr.pathData} fill="#0e2a47"/></svg>:<div className="cs-qr-ph" aria-hidden="true">QR</div>}
     <span>Scan to verify<br/><b>shortcoursestudio.in<br/>/certificate</b></span>
    </div>
   </div>
   {sample&&<p className="cs-note">Design preview only. No credential has been issued or endorsed by either brand.</p>}
  </div>
 </figure>;
}
