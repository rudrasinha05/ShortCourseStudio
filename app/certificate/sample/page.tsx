import {CertificateSheet} from "../certificate-sheet";
export const metadata={title:"Sample certificate",robots:{index:false,follow:false}};
/** Bare, print-ready sample. The PDF and image on the site are captured from this page. */
export default function SampleCertificate(){
 return <main style={{margin:0,padding:0,background:"#fff"}}><CertificateSheet sample name="Demo Student" course="[Course Name]" issuedOn="DD Month YYYY" certId="SCS-XXXX-2026-B1-0001" courseId="XXXX" batchId="XXXX-2026-B1"/></main>;
}
