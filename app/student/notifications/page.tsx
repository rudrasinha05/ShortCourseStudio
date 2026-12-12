import {headers} from "next/headers";
import {redirect} from "next/navigation";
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
 return <Frame portalHeader={{role:"Student",path:"/student/notifications",signedIn:true}}><div className="wrap portal admin-shell">
  <header className="admin-hero"><div><p className="admin-kicker">Short Course Studio</p><h1>Notifications</h1><p>{unread?unread+" unread":"You’re all caught up"}</p></div>
   {unread>0&&<form method="post" action="/student/notifications/read"><button className="btn secondary">Mark all as read</button></form>}</header>
  {gaps.length>0&&<section className="panel portal-panel" aria-label="Profile reminder"><h2>Complete your profile</h2><p>Still needed: {gaps.map(g=>g.label).join(", ")}.</p><a className="btn primary" href={gaps[0].href}>Complete your profile</a></section>}
  {items.length?<ul className="notice-list" aria-label="Your notifications">{items.map(n=><li key={n.id} data-unread={n.read_at?"false":"true"}>
   <strong>{n.title}</strong>{n.body&&<p>{n.body}</p>}<small>{when(n.created_at)}{n.href&&<> · <a className="textlink" href={n.href}>Open</a></>}</small></li>)}</ul>
   :<p className="mutedbox">No notifications yet. Class updates, slides and profile reminders will appear here.</p>}
 </div></Frame>;
}
