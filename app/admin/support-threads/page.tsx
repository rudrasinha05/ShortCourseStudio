import "../../support-data.css";
import "../s3-admin.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {db,isPortalAdmin} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {staffRole} from "@/lib/staff";
import {portalRoleHeader} from "@/lib/portal-session";
import {staffThread,staffTickets} from "@/lib/support-and-data";
import {supportTypes} from "@/lib/staff";
import {listTemplates,templateById} from "@/lib/scenarios-staff";
export const dynamic="force-dynamic";
export const metadata={title:"Support threads",robots:{index:false,follow:false},referrer:"same-origin" as const};
const notes:Record<string,string>={saved:"Saved.",invalid:"Write a message of up to 1000 characters.",duplicate:"That message was already saved.",already:"Nothing changed. That template already exists or was removed."};
const when=(iso:string)=>new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(iso));

export default async function SupportThreads({searchParams}:{searchParams:Promise<{id?:string;message?:string;tpl?:string;tpl_notice?:string}>}){
 if(!await flagEnabled(db(),"support_threads"))notFound();
 const [p,h]=await Promise.all([searchParams,headers()]);
 const role=h.get(portalRoleHeader);
 const allowed=(role==="admin"&&isPortalAdmin(h))||(role==="staff"&&await staffRole(h)==="admissions");
 if(!allowed)redirect("/admin/login");
 const base=role==="staff"?"/staff/support-threads":"/admin/support-threads";
 const detail=p.id?await staffThread(p.id):null;
 const tickets=detail?[]:await staffTickets();
 const templatesOn=await flagEnabled(db(),"support_templates");
 const [templates,picked]=templatesOn&&detail?await Promise.all([listTemplates(),p.tpl?templateById(p.tpl):Promise.resolve(null)]):[[],null];
 return <Frame portalHeader={{role:role==="admin"?"Admin":"Staff",path:base,signedIn:true}}><div className="wrap portal s3a-page-shell">
  <a className="textlink s3a-back-link" href={detail?base:role==="staff"?"/staff":"/admin"}>{detail?"Back to all requests":"Back to admin"}</a>
  {detail?<section className="panel formpanel s3a-card" aria-labelledby="st-heading">
   <div className="s3a-page-head">
    <div className="s3a-page-head-copy">
     <div className="s3a-app-card-chips">
      <span className={detail.ticket.status==="open"?"s3a-badge s3a-badge--warn":"s3a-badge"}>{detail.ticket.status==="open"?"Open":"Resolved"}</span>
      <span className="s3a-badge s3a-badge--mono">{detail.ticket.application_id}</span>
      {detail.ticket.overdue?<span className="sd-late s3a-badge s3a-badge--danger">Reply overdue</span>:null}
     </div>
     <h1 id="st-heading">{supportTypes[detail.ticket.type as keyof typeof supportTypes]??"Support request"}</h1>
     <p>{detail.ticket.status==="open"?"Open":"Resolved"}. {detail.ticket.application_id}. Reply due {detail.ticket.first_reply_due_at?when(detail.ticket.first_reply_due_at):"soon"}.</p>
    </div>
   </div>
   {p.message&&Object.hasOwn(notes,p.message)&&<p role="status" className={p.message==="saved"?"success":"error"}>{notes[p.message]}</p>}
   <ul className="sd-thread" aria-label="Messages">
    <li className="sd-msg" data-from="student"><small>Student, {when(detail.ticket.created_at)}</small><p>{detail.ticket.message}</p></li>
    {detail.messages.map(m=><li key={m.id} className="sd-msg" data-from={m.sender_role==="student"?"student":"staff"} data-internal={m.is_internal?"true":"false"}><small>{m.is_internal?"Internal note, not shown to the student":m.sender_role==="student"?"Student":"Support"}, {when(m.created_at)}</small><p>{m.body}</p></li>)}
   </ul>
   <form className="sd-form" method="post" action={base+"/reply"}>
    <input type="hidden" name="id" value={detail.ticket.id}/>
    <label>Message<textarea name="body" required maxLength={1000} defaultValue={picked?.body??""}/></label>
    <div className="sd-actions">
     <button className="btn primary" name="mode" value="reply">Reply to student</button>
     <button className="btn secondary" name="mode" value="resolve">Reply and resolve</button>
     <button className="btn secondary" name="mode" value="note">Save internal note</button>
    </div>
   </form>
   {templatesOn&&<section className="sd-templates" aria-labelledby="tpl-h">
    <h2 id="tpl-h" style={{fontSize:16,margin:"12px 0 6px"}}>Reply templates</h2>
    {p.tpl_notice&&Object.hasOwn(notes,p.tpl_notice)&&<p role="status" className="success">{notes[p.tpl_notice]}</p>}
    {templates.length?<ul className="portal-checklist">{templates.map(t=><li key={t.id}><strong>{t.title}</strong> <a className="textlink" href={base+"?id="+detail.ticket.id+"&tpl="+t.id}>Use in reply</a>
     <form method="post" action={base+"/templates"} style={{display:"inline"}}><input type="hidden" name="intent" value="archive"/><input type="hidden" name="template" value={t.id}/><input type="hidden" name="id" value={detail.ticket.id}/> <button className="textlink" type="submit">Remove from list</button></form></li>)}</ul>:<p className="mutedbox">No templates saved yet. You can edit the text after you choose one.</p>}
    <form className="sd-form" method="post" action={base+"/templates"}>
     <input type="hidden" name="id" value={detail.ticket.id}/>
     <label>Template name<input name="title" required minLength={3} maxLength={80}/></label>
     <label>Template text<textarea name="body" required minLength={3} maxLength={1000} rows={3}/></label>
     <button className="btn secondary" type="submit">Save as template</button>
    </form>
   </section>}
  </section>:<section className="panel formpanel s3a-card" aria-labelledby="st-heading">
   <div className="s3a-page-head">
    <div className="s3a-page-head-copy">
     <span className="s3a-badge">Student support queue</span>
     <h1 id="st-heading">Support threads</h1>
     <p>Requests with no reply after 48 hours are marked overdue.</p>
    </div>
    <span className="s3a-badge s3a-badge--muted">{tickets.length} thread{tickets.length===1?"":"s"}</span>
   </div>
   {tickets.length?<ul className="sd-table s3a-record-list">{tickets.map(t=><li key={t.id} className={"s3a-app-card"+(t.overdue?" has-alert":"")}>
    <div className="s3a-app-card-top">
     <strong><a className="textlink s3a-app-card-title" href={base+"?id="+t.id}>{supportTypes[t.type as keyof typeof supportTypes]??t.type}</a></strong>
     <div className="s3a-app-card-chips">
      <span className={t.status==="open"?"s3a-badge s3a-badge--warn":"s3a-badge"}>{t.status==="open"?"Open":"Resolved"}</span>
      {t.overdue?<span className="sd-late s3a-badge s3a-badge--danger">Reply overdue</span>:null}
     </div>
    </div>
    <p className="s3a-mono">{t.application_id}</p>
   </li>)}</ul>:<p className="mutedbox">No support requests yet.</p>}
  </section>}
 </div></Frame>;
}

