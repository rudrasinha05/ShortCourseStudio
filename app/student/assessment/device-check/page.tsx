import "@/app/academic-extras.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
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
 return <Frame portalHeader={{role:"Student",path:"/student?view=courses",signedIn:true}}><div className="wrap portal admin-shell">
  <a className="textlink" href={back}>← Back</a>
  <section className="panel portal-panel" aria-labelledby="device-check-heading">
   <h1 id="device-check-heading">Device check</h1>
   <p>Test your camera, microphone, full screen and internet before your test. This is only a guide. It never stops you from starting the test.</p>
   <DeviceCheck course={app.id} back={back}/>
  </section>
 </div></Frame>;
}
