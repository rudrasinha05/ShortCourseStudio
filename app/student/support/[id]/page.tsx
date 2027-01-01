import "../../../support-data.css";
import "@/app/s3-student.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {Clock,LifeBuoy,ShieldCheck} from "lucide-react";
import {Frame} from "@/app/ui";
import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {studentFrom} from "@/lib/support-data-http";
import {studentThread} from "@/lib/support-and-data";
import {supportTypes} from "@/lib/staff";
export const dynamic="force-dynamic";
export const metadata={title:"Support request",robots:{index:false,follow:false}};
const notes:Record<string,string>={saved:"Your reply was sent.",invalid:"Write a reply of up to 1000 characters.",duplicate:"That reply was already sent."};
const when=(iso:string)=>new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(iso));

export default async function StudentThread({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{message?:string}>}){
 if(!await flagEnabled(db(),"support_threads"))notFound();
 const [{id},p,h]=await Promise.all([params,searchParams,headers()]);
 const user=studentFrom(h);
 if(!user)redirect("/login?return_to="+encodeURIComponent("/student/support/"+id));
 const thread=await studentThread(user.id,id);
 if(!thread)notFound();
 const {ticket,messages}=thread;
 const isOpen=ticket.status==="open";
 return <Frame hideInstitution portalHeader={{role:"Student",path:"/student/support/"+id,signedIn:true}}><div className="wrap portal s3-shell">
  <div className="s3-back-row"><a className="textlink s3-back-link" href="/student?view=support#support">← Back to support</a></div>
  <div className="s3-two-col">
   <section className="panel formpanel s3-card" aria-labelledby="thread-heading" style={{marginTop:0}}>
    <div className="s3-thread-head">
     <div>
      <span className="s3-mono s3-muted">{ticket.application_id}</span>
      <h1 id="thread-heading" style={{fontFamily:"var(--font-head)",fontSize:"clamp(24px,3vw,32px)",margin:"4px 0 4px"}}>{supportTypes[ticket.type as keyof typeof supportTypes]??"Support request"}</h1>
      <p>{isOpen?"Open":"Resolved"}. Request for {ticket.application_id}.</p>
     </div>
     <span className={isOpen?"k-pill warn":"k-pill"}>{isOpen?"Open":"Resolved"}</span>
    </div>
    {p.message&&Object.hasOwn(notes,p.message)&&<p role="status" className={p.message==="saved"?"success":"error"}>{notes[p.message]}</p>}
    <ul className="sd-thread s3-thread" aria-label="Messages">
     <li className="sd-msg" data-from="student"><small>You · {when(ticket.created_at)}</small><p>{ticket.message}</p></li>
     {messages.map(m=><li key={m.id} className="sd-msg" data-from={m.sender_role==="student"?"student":"staff"}><small>{m.sender_role==="student"?"You":"Support"} · {when(m.created_at)}</small><p>{m.body}</p></li>)}
    </ul>
    <form className="sd-form s3-reply-form" method="post" action={"/student/support/"+id+"/reply"}>
     <label>Your reply<textarea name="body" required maxLength={1000} placeholder="Add an update or share extra details for the support team…"/></label>
     <div className="actions"><button className="btn primary">Send reply</button></div>
    </form>
   </section>
   <aside className="s3-aside-col">
    <div className="s3-card s3-card-compact">
     <h2>Ticket details</h2>
     <dl className="s3-spec-dl">
      <dt>Status</dt><dd>{isOpen?"Open":"Resolved"}</dd>
      <dt>Application</dt><dd className="s3-mono">{ticket.application_id}</dd>
      <dt>Opened</dt><dd>{when(ticket.created_at)}</dd>
      <dt>Messages</dt><dd>{messages.length+1}</dd>
     </dl>
    </div>
    <div className="s3-card s3-card-compact s3-card-mint">
     <h3 style={{display:"flex",alignItems:"center",gap:8}}><LifeBuoy size={17} aria-hidden="true"/> How support works</h3>
     <p>We reply within 6 working hours during batch weeks. Your replies appear right in this thread.</p>
    </div>
    <div className="s3-card s3-card-compact s3-card-tinted">
     <p style={{display:"flex",alignItems:"flex-start",gap:8}}><ShieldCheck size={17} aria-hidden="true" style={{flex:"none",marginTop:2,color:"var(--k-accent)"}}/><span>We will never ask for your OTP, password or private tracking code.</span></p>
     <p style={{display:"flex",alignItems:"flex-start",gap:8,marginTop:8}}><Clock size={17} aria-hidden="true" style={{flex:"none",marginTop:2,color:"var(--k-accent)"}}/><span>Internal staff review notes stay private and are never shared publicly.</span></p>
    </div>
   </aside>
  </div>
 </div></Frame>;
}
