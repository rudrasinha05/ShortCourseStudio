import "../../support-data.css";
import "@/app/s3-student.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {Download,ShieldAlert,Trash2} from "lucide-react";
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
 return <Frame hideInstitution portalHeader={{role:"Student",path:"/student/data",signedIn:true}}><div className="wrap portal s3-shell">
  <div className="s3-back-row"><a className="textlink s3-back-link" href="/student?view=support#support">← Back to support</a></div>
  <header className="s3-page-head">
   <div className="s3-page-head-copy">
    <div className="s3-chip-row"><span className="k-pill">Account &amp; privacy</span></div>
    <h1 id="data-heading">My data</h1>
    <p>Download everything we hold for your student account, or submit a request to delete your account.</p>
   </div>
  </header>
  {p.message&&Object.hasOwn(notes,p.message)&&<p role="status" className={p.message==="saved"?"success":"error"}>{notes[p.message]}</p>}
  <div className="s3-two-col">
   <div className="s3-main-col">
    <section className="panel s3-card" aria-labelledby="download-heading">
     <h2 id="download-heading">Download my data</h2>
     <p>Get a file with your own account, applications and support messages.</p>
     <div className="actions" style={{marginTop:14}}><a className="btn secondary" href="/student/data/download"><Download size={16} aria-hidden="true"/> Download my data</a></div>
    </section>
    <section className="panel formpanel s3-card" aria-labelledby="delete-heading" style={{marginTop:0}}>
     <h2 id="delete-heading">Delete my account</h2>
     <p>An administrator reviews every request. If you have paid or earned a certificate, your account is archived and those records are kept as the law requires.</p>
     <form className="sd-form s3-data-form" method="post" action="/student/data/request">
      <label>Reason (optional)<textarea name="note" maxLength={500} placeholder="Optional note for the administrator reviewing your request"/></label>
      <label>Type DELETE to confirm<input name="confirm" required autoComplete="off" placeholder="DELETE"/></label>
      <div className="actions"><button className="btn primary s3-btn-danger"><Trash2 size={16} aria-hidden="true"/> Request deletion</button></div>
     </form>
    </section>
   </div>
   <aside className="s3-aside-col">
    <div className="s3-card s3-card-compact s3-card-tinted">
     <h3 style={{display:"flex",alignItems:"center",gap:8}}><ShieldAlert size={17} aria-hidden="true" style={{color:"var(--k-accent)"}}/> Record retention policy</h3>
     <p>If you have a paid course or an issued certificate, we cannot fully delete the legal transaction or verification record. Instead, your account is archived and protected while required records remain intact.</p>
    </div>
    {requests.length>0&&<section className="s3-card s3-card-compact" aria-labelledby="requests-heading">
     <h2 id="requests-heading">Your requests</h2>
     <ul className="sd-table s3-request-list">{requests.map(r=><li key={r.id}>
      <div className="s3-request-top">
       <strong>{labels[r.status]??r.status}</strong>
       <span className="k-pill mono-outline">{r.created_at.slice(0,10)}</span>
      </div>
      {r.resolution_note&&<p>{r.resolution_note}</p>}
     </li>)}</ul>
    </section>}
   </aside>
  </div>
 </div></Frame>;
}
