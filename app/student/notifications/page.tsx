import "@/app/s3-student.css";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {ArrowRight,Bell,CheckCircle2} from "lucide-react";
import {Frame} from "@/app/ui";
import {getSiteUser} from "@/app/site-auth";
import {portalRoleHeader} from "@/lib/portal-session";
import {profileGaps,studentAccountId} from "@/lib/onboarding";
import {notificationsFor} from "@/lib/student-notifications";
export const dynamic="force-dynamic";
export const metadata={title:"Notifications",robots:{index:false,follow:false}};
const when=(ms:number)=>new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(ms));
export default async function Notifications(){
 const h=await headers(),user=await getSiteUser(),id=studentAccountId(user?.userId??"");
 if(h.get(portalRoleHeader)!=="student"||!id)redirect("/login?return_to=%2Fstudent%2Fnotifications");
 const [items,gaps]=await Promise.all([notificationsFor(id),profileGaps(id)]);
 const unread=items.filter(n=>!n.read_at).length;
 return <Frame hideInstitution portalHeader={{role:"Student",path:"/student/notifications",signedIn:true}}><div className="wrap portal admin-shell s3-shell">
  <div className="s3-back-row"><a className="textlink s3-back-link" href="/student">← Back to Dashboard</a></div>
  <header className="admin-hero s3-page-head">
   <div className="s3-page-head-copy">
    <p className="admin-kicker">Short Course Studio</p>
    <h1>Notifications</h1>
    <div className="s3-chip-row">
     <span className={unread?"k-pill warn":"k-pill"}>{unread?<>{unread} unread</>:<><CheckCircle2 size={14} aria-hidden="true"/> You’re all caught up</>}</span>
     {items.length>0&&<span className="k-pill muted">{items.length} total</span>}
    </div>
   </div>
   {unread>0&&<form method="post" action="/student/notifications/read"><button className="btn secondary">Mark all as read</button></form>}
  </header>
  <p><a className="textlink" href="/notifications/preferences">Manage browser push notifications</a></p>
  {gaps.length>0&&<section className="panel portal-panel s3-callout-card" aria-label="Profile details needed">
   <div className="s3-callout-copy">
    <span className="k-next-step-kicker">Action recommended</span>
    <h2>Complete your profile</h2>
    <p>Still needed: {gaps.map(g=>g.label).join(", ")}.</p>
   </div>
   <a className="btn primary" href={gaps[0].href}>Complete your profile</a>
  </section>}
  {items.length?<ul className="notice-list s3-notif-list" aria-label="Your notifications">{items.map(n=>{
   const isUnread=!n.read_at;
   return <li key={n.id} data-unread={isUnread?"true":"false"}>
    <div className="s3-notif-top">
     <div className="s3-notif-title">
      {isUnread&&<span className="k-pill-dot" aria-hidden="true"/>}
      <strong>{n.title}</strong>
      {isUnread&&<span className="k-pill">Unread</span>}
     </div>
     <small className="s3-notif-time">{when(n.created_at)}</small>
    </div>
    {n.body&&<p className="s3-notif-body">{n.body}</p>}
    {n.href&&<div className="s3-notif-foot"><a className="textlink" href={n.href} style={{marginTop:0}}>Open <ArrowRight size={14} aria-hidden="true"/></a></div>}
   </li>;
  })}</ul>
  :<div className="s3-empty-card mutedbox">
   <span className="s3-empty-icon" aria-hidden="true"><Bell size={22}/></span>
   <p>No notifications yet. Class updates, slides and profile reminders will appear here.</p>
  </div>}
 </div></Frame>;
}
