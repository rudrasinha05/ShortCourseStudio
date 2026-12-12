import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {facultyDesk,listInvites} from "@/lib/faculty-missing";
import {FacultyShell} from "../faculty-missing-shell";
export const dynamic="force-dynamic";
export const metadata={title:"Batch invites",robots:{index:false,follow:false}};

export default async function Page({searchParams}:{searchParams:Promise<{notice?:string}>}){
 const [h,p]=await Promise.all([headers(),searchParams]),desk=await facultyDesk(h);
 if(!desk)redirect("/faculty/login");
 if(!await flagEnabled(db(),"faculty_invites"))notFound();
 const invites=await listInvites(desk);
 return <FacultyShell title="Batch invites" notice={typeof p.notice==="string"?p.notice:undefined}>
  {!invites.length&&<p className="ax-card">You have no batch invites right now.</p>}
  {invites.map(i=><section key={i.id} className="ax-card" aria-label={i.slug+" "+i.batch}>
   <h2>{i.slug} · {i.batch}</h2>
   <p>Status: {i.status==="pending"?"Waiting for your reply":i.status==="accepted"?"Accepted":"Declined"}{i.decided_at?" on "+i.decided_at.slice(0,10):""}</p>
   {i.status==="pending"&&<form method="post" action="/faculty/invite/act" className="ax-form"><input type="hidden" name="id" value={i.id}/>
    <label>Note (optional)<textarea name="note" maxLength={500}/></label>
    <div className="ax-inline"><button name="decision" value="accepted" className="btn primary">Accept batch</button><button name="decision" value="declined" className="btn secondary">Decline</button></div></form>}
  </section>)}
 </FacultyShell>;
}
