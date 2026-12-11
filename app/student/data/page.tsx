import "../../support-data.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {studentFrom} from "@/lib/support-data-http";
import {listOwnRequests} from "@/lib/support-and-data";
export const dynamic="force-dynamic";
export const metadata={title:"My data",robots:{index:false,follow:false}};
const notes:Record<string,string>={saved:"Your delete request was sent. An administrator will review it.",duplicate:"You already have a delete request waiting.",invalid:"We could not send that request.",confirm:"Type DELETE to confirm."};
const labels:Record<string,string>={requested:"Waiting for review",processing:"Being processed",completed:"Deleted",rejected:"Declined",archived_protected:"Archived. Payment and certificate records are kept"};

export default async function StudentData({searchParams}:{searchParams:Promise<{message?:string}>}){
 if(!await flagEnabled(db(),"student_data_requests"))notFound();
 const [p,h]=await Promise.all([searchParams,headers()]);
 const user=studentFrom(h);
 if(!user)redirect("/login?return_to=%2Fstudent%2Fdata");
 const requests=await listOwnRequests(user.id);
 return <Frame portalHeader={{role:"Student",path:"/student/data",signedIn:true}}><div className="wrap portal">
  <a className="textlink" href="/student?view=support#support">Back to support</a>
  <section className="panel formpanel" aria-labelledby="data-heading">
   <h1 id="data-heading">My data</h1>
   {p.message&&Object.hasOwn(notes,p.message)&&<p role="status" className={p.message==="saved"?"success":"error"}>{notes[p.message]}</p>}
   <h2>Download my data</h2>
   <p>Get a file with your own account, applications and support messages.</p>
   <a className="btn secondary" href="/student/data/download">Download my data</a>
   <h2>Delete my account</h2>
   <p>An administrator reviews every request. If you have paid or earned a certificate, your account is archived and those records are kept as the law requires.</p>
   <form className="sd-form" method="post" action="/student/data/request">
    <label>Reason (optional)<textarea name="note" maxLength={500}/></label>
    <label>Type DELETE to confirm<input name="confirm" required autoComplete="off"/></label>
    <button className="btn primary">Request deletion</button>
   </form>
   {requests.length>0&&<><h2>Your requests</h2><ul className="sd-table">{requests.map(r=><li key={r.id}><strong>{labels[r.status]??r.status}</strong><p>{r.created_at.slice(0,10)}</p>{r.resolution_note&&<p>{r.resolution_note}</p>}</li>)}</ul></>}
  </section>
 </div></Frame>;
}
