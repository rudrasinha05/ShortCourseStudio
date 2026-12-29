import "./certificate-sheet.css";
import type {CertificateQr} from "./certificate-sheet";

// Certificate for independent (SCS-authorised) programmes. It names Short Course Studio only:
// no institution names, logos or signatures. The existing STEP sheet is a separate component and is not touched.
export function IndependentCertificateSheet({name,course,issuedOn,certId,duration,verifyUrl,qr,authority,signatory,showLogo,showQr}:{
 name:string;course:string;issuedOn?:string;certId:string;duration:string;verifyUrl:string;qr:CertificateQr|null;authority:string;signatory:string;showLogo:boolean;showQr:boolean}){
 const fitted=(value:string,base:number,min:number,limit:number)=>`${Math.max(min,Math.min(base,base*limit/Math.max(value.length,1)))}cqw`;
 const meta=[{label:"Course duration",value:duration},{label:"Issued on",value:issuedOn}].filter(m=>Boolean(m.value));
 return <div className="cs-viewport"><figure className="cs-sheet cs-independent" aria-label="Certificate of completion">
  <div className="cs-frame" aria-hidden="true"><div className="cs-frame-in"/></div>
  {["tl","tr","bl","br"].map(c=><span key={c} className={"cs-corner "+c} aria-hidden="true"/>)}
  <div className="cs-body">
   <header className="cs-head" style={{gridTemplateColumns:"minmax(0,1fr)"}}>
    <div className="cs-brand cs-brand-center">{showLogo&&<img src="/logo-shield.svg" alt="Short Course Studio logo" width="64" height="64"/>}<strong>{authority}</strong><span>Classroom to career-ready skills</span></div>
   </header>
   <h2 className="cs-title" style={{top:"19cqw"}}>Certificate of Completion</h2>
   <div className="cs-title-rule" aria-hidden="true" style={{top:"23.45cqw"}}><span/></div>
   <p className="cs-award" style={{top:"25cqw"}}>This is awarded to</p>
   <p className="cs-name" style={{top:"27.5cqw",fontSize:fitted(name,5,2.6,36)}}>{name}</p>
   <p className="cs-lead" style={{top:"34.4cqw"}}>for successfully completing the course</p>
   <p className="cs-course" style={{top:"37cqw",fontSize:fitted(course,3.4,1.8,48)}}>{course}</p>
   <p className="cs-requirements" style={{top:"43.4cqw"}}>and meeting the learning and assessment requirements set for the course.</p>
   <dl className="cs-meta" style={{gridTemplateColumns:`repeat(${meta.length||1}, minmax(0, 1fr))`}}>{meta.map(m=><div key={m.label}><dt>{m.label}</dt><dd>{m.value}</dd></div>)}</dl>
   <div className="cs-signatures" style={{gridTemplateColumns:"minmax(0,1fr)",justifyItems:"center"}}><div className="cs-sign" style={{width:"34cqw"}}><i/>{signatory&&<strong>{signatory}</strong>}<strong>Authorised Signatory</strong><span>{authority}</span></div></div>
   <footer className="cs-foot">
    <div className="cs-credential"><span>Credential ID</span><strong>{certId}</strong></div>
    <div className="cs-verify-copy"><strong>Verify a certificate online</strong><a href={verifyUrl}>{verifyUrl.replace(/^https?:\/\//,"")}</a></div>
    <div className="cs-verify-qr">{showQr&&qr?<svg viewBox={`0 0 ${qr.viewBoxSize} ${qr.viewBoxSize}`} role="img" aria-label={"QR code to verify certificate "+certId} shapeRendering="crispEdges"><rect width={qr.viewBoxSize} height={qr.viewBoxSize} fill="#fff"/><path d={qr.pathData} fill="#173044"/></svg>:null}</div>
   </footer>
  </div>
 </figure></div>;
}
