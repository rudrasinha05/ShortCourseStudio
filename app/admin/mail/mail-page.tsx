import "../../support-data.css";
import "../s3-admin.css";
import {notFound,redirect} from "next/navigation";
import {headers} from "next/headers";
import {Frame} from "@/app/ui";
import {db,isPortalAdmin,getCourses} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {staffRole} from "@/lib/staff";
import {portalRoleHeader} from "@/lib/portal-session";
import {findRecipients,mailTemplates,recentMail,MAX_RECIPIENTS,templateById,fill,type Audience} from "@/lib/mail-center";
import {transactionalEmailReady} from "@/lib/transactional-email";

const notes:Record<string,[string,boolean]>={sent:["Mail sent.",true],partial:["Some mails could not be sent. See the log below.",false],invalid:["Pick a template and write a message.",false],none:["No students matched. Pick a course or paste emails.",false],confirm:["Please check the count and tick the confirmation box.",false],"not-configured":["Email is not set up yet (API key or sender missing).",false],"too-many":["Too many recipients. Send in smaller groups.",false],"no-recipients":["No recipients.",false]};
const when=(iso:string)=>new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(iso));
type P={course?:string;batch?:string;audience?:string;template?:string;notice?:string;preview?:string};

export default async function MailPage({searchParams,base}:{searchParams:Promise<P>;base:string}){
 if(!await flagEnabled(db(),"mail_center"))notFound();
 const [p,h]=await Promise.all([searchParams,headers()]);
 const role=h.get(portalRoleHeader);
 const ok=(role==="admin"&&isPortalAdmin(h))||(role==="staff"&&await staffRole(h)==="admissions");
 if(!ok)redirect("/admin/login");
 const courses=(await getCourses()).filter(c=>c.visibility!=="deleted");
 const aud=(["all","accepted","paid","unpaid"].includes(p.audience??"")?p.audience:"all") as Audience;
 const tpl=templateById(p.template??"")??mailTemplates[0];
 const matches=p.course?await findRecipients(p.course,p.batch??"",aud,[]):[];
 const log=await recentMail();
 const n=p.notice&&notes[p.notice];
 const sample=matches[0];
 return <Frame portalHeader={{role:role==="admin"?"Admin":"Staff",path:base,signedIn:true}}><div className="wrap portal s3a-page-shell">
  <a className="textlink s3a-back-link" href={role==="staff"?"/staff":"/admin"}>Back</a>
  <section className="panel formpanel s3a-card" aria-labelledby="mail-h">
   <h1 id="mail-h">Mail students</h1>
   <p>Mails go out from the Short Course Studio address with your name. Replies reach your own inbox.</p>
   {!transactionalEmailReady()&&<p role="status" className="error">Email sending is not set up yet. You can preview, but sending will fail until the API key is added.</p>}
   {n&&<p role="status" className={n[1]?"success":"error"}>{n[0]}</p>}
   <form className="sd-form" method="get" action={base}>
    <label>Template<select name="template" defaultValue={tpl.id}>{mailTemplates.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
    <label>Course<select name="course" defaultValue={p.course??""}><option value="">Choose a course</option>{courses.map(c=><option key={c.slug} value={c.slug}>{c.title}</option>)}</select></label>
    <label>Batch (optional)<input name="batch" defaultValue={p.batch??""} maxLength={40}/></label>
    <label>Which students<select name="audience" defaultValue={aud}><option value="all">All applicants</option><option value="accepted">Accepted only</option><option value="paid">Paid or waived</option><option value="unpaid">Not paid yet</option></select></label>
    <button className="btn secondary">Show matching students</button>
   </form>
   {p.course&&<p><strong>{matches.length>MAX_RECIPIENTS?MAX_RECIPIENTS+"+":matches.length}</strong> students match. {matches.length>MAX_RECIPIENTS&&"Narrow it down: one send is limited to "+MAX_RECIPIENTS+"."}</p>}
   <form className="sd-form" method="post" action={base+"/send"}>
    <input type="hidden" name="template" value={tpl.id}/><input type="hidden" name="course" value={p.course??""}/><input type="hidden" name="batch" value={p.batch??""}/><input type="hidden" name="audience" value={aud}/>
    <label>Subject<input name="subject" defaultValue={tpl.subject} maxLength={150}/></label>
    <label>Your message (goes in place of the message line)<textarea name="message" required maxLength={1500}/></label>
    <label>Your name shown to students<input name="from_name" maxLength={60} placeholder="Rudra Sinha, Program Coordinator"/></label>
    <label>Replies go to (your college email)<input name="reply_to" type="email" maxLength={120} placeholder="name@glbitm.ac.in"/></label>
    <label>Extra emails (optional, comma or new line)<textarea name="emails" maxLength={20000}/></label>
    <input type="hidden" name="count" value={matches.length}/>
    <details><summary>Template text</summary><pre style={{whiteSpace:"pre-wrap"}}>{sample?fill(tpl.body,{name:sample.name||"student",course:sample.course,batch:sample.batch,message:"[your message]"}):tpl.body}</pre></details>
    <label><input type="checkbox" name="confirm" value="yes"/> I checked the template and the count. Send now.</label>
    <button className="btn primary">Send mail</button>
   </form>
  </section>
  <section className="panel formpanel s3a-card" aria-labelledby="log-h"><h2 id="log-h">Recent sends</h2>
   {log.length?<ul className="portal-checklist">{log.map((l,i)=><li key={i}>{when(l.created_at)}: {l.sender} sent “{l.subject}” ({l.template}) to {l.sent} of {l.recipients}{l.failed?", "+l.failed+" failed":""}</li>)}</ul>:<p>Nothing sent yet.</p>}
  </section>
 </div></Frame>;
}
