import "@/app/academic-extras.css";
import "@/app/s3-student.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {Camera,Maximize2,Save,Wifi} from "lucide-react";
import {Frame} from "@/app/ui";
import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {wishlistStudentIdentity} from "@/lib/wishlist";
import {studentApplications} from "@/lib/portals";
import {hasClassAccess} from "@/lib/class-sessions";
import {DeviceCheck} from "./device-check";
export const dynamic="force-dynamic";
export const metadata={title:"Device check",robots:{index:false,follow:false}};

export default async function DeviceCheckPage({searchParams}:{searchParams:Promise<{course?:string;day?:string}>}){
 if(!await flagEnabled(db(),"device_check"))notFound();
 const [p,h]=await Promise.all([searchParams,headers()]),user=wishlistStudentIdentity(h);
 if(!user)redirect("/login?return_to=%2Fstudent");
 const app=(await studentApplications(user)).find(r=>r.id===p.course&&hasClassAccess(r));
 if(!app)redirect("/student?view=courses");
 const day=/^[1-5]$/.test(p.day??"")?p.day:"";
 const back=day?"/student/assessment?course="+encodeURIComponent(app.id)+"&day="+day:"/student?view=courses&course="+encodeURIComponent(app.id);
 return <Frame hideInstitution portalHeader={{role:"Student",path:"/student?view=courses",signedIn:true}}><div className="wrap portal admin-shell s3-shell">
  <div className="s3-back-row"><a className="textlink s3-back-link" href={back}>← Back</a></div>
  <header className="s3-page-head">
   <div className="s3-page-head-copy">
    <div className="s3-chip-row"><span className="k-pill">Pre-test readiness</span><span className="k-pill muted">Advisory only</span></div>
    <h1 id="device-check-heading">Device check</h1>
    <p>Test your camera, microphone, full screen and internet before your test. This is only a guide. It never stops you from starting the test.</p>
   </div>
  </header>
  <div className="s3-two-col">
   <section className="panel portal-panel s3-card" aria-labelledby="device-check-heading">
    <DeviceCheck course={app.id} back={back}/>
   </section>
   <aside className="s3-aside-col">
    <div className="s3-card s3-card-compact">
     <h2>Test rules in short</h2>
     <ul className="s3-rules-list">
      <li><Camera size={16} className="s3-rule-icon" aria-hidden="true"/><span>Camera and screen stay on during tests.</span></li>
      <li><Maximize2 size={16} className="s3-rule-icon" aria-hidden="true"/><span>Do not switch tabs or exit full screen.</span></li>
      <li><Save size={16} className="s3-rule-icon" aria-hidden="true"/><span>Answers save automatically every few seconds.</span></li>
      <li><Wifi size={16} className="s3-rule-icon" aria-hidden="true"/><span>If your internet drops, reopen the page and continue.</span></li>
     </ul>
    </div>
    <div className="s3-card s3-card-compact s3-card-tinted">
     <p>No camera or unstable internet? Contact support from your Dashboard before the test starts so our team can guide you.</p>
    </div>
   </aside>
  </div>
 </div></Frame>;
}
