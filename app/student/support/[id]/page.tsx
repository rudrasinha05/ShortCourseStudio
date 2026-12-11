import "../../../support-data.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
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
 return <Frame portalHeader={{role:"Student",path:"/student/support/"+id,signedIn:true}}><div className="wrap portal">
  <a className="textlink" href="/student?view=support#support">Back to support</a>
  <section className="panel formpanel" aria-labelledby="thread-heading">
   <h1 id="thread-heading">{supportTypes[ticket.type as keyof typeof supportTypes]??"Support request"}</h1>
   <p>{ticket.status==="open"?"Open":"Resolved"}. Request for {ticket.application_id}.</p>
   {p.message&&Object.hasOwn(notes,p.message)&&<p role="status" className={p.message==="saved"?"success":"error"}>{notes[p.message]}</p>}
   <ul className="sd-thread" aria-label="Messages">
    <li className="sd-msg" data-from="student"><small>You, {when(ticket.created_at)}</small><p>{ticket.message}</p></li>
    {messages.map(m=><li key={m.id} className="sd-msg" data-from={m.sender_role==="student"?"student":"staff"}><small>{m.sender_role==="student"?"You":"Support"}, {when(m.created_at)}</small><p>{m.body}</p></li>)}
   </ul>
   <form className="sd-form" method="post" action={"/student/support/"+id+"/reply"}>
    <label>Your reply<textarea name="body" required maxLength={1000}/></label>
    <button className="btn primary">Send reply</button>
   </form>
  </section>
 </div></Frame>;
}
