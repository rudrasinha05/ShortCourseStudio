import "../../support-data.css";
import "../s3-admin.css";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {isAdminIdentity} from "@/lib/enrollment";
import {portalRoleHeader} from "@/lib/portal-session";
import {attentionItems,recentActivity,totalAttention} from "@/lib/admin-notifications";
export const dynamic="force-dynamic";
export const metadata={title:"Notifications",robots:{index:false,follow:false},referrer:"same-origin" as const};
const when=(iso:string)=>{const d=new Date(iso);return Number.isNaN(d.getTime())?iso:new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(d);};

export default async function AdminNotifications(){
 const h=await headers();
 if(h.get(portalRoleHeader)!=="admin"||!isAdminIdentity(h))redirect("/admin/login");
 const [items,activity]=await Promise.all([attentionItems(),recentActivity()]);
 const open=items.filter(i=>i.count>0),total=totalAttention(items);
 return <Frame portalHeader={{role:"Admin",path:"/admin/notifications",signedIn:true}}><div className="wrap portal s3a-page-shell">
  <a className="textlink s3a-back-link" href="/admin">Back to admin</a>
  <section className="panel formpanel s3a-card" aria-labelledby="notif-h">
   <h1 id="notif-h">Notifications</h1>
   <p>{total?total+" item"+(total===1?"":"s")+" need your attention.":"Nothing is waiting for you right now."}</p>
   {open.length>0&&<ul className="portal-checklist">{open.map(i=><li key={i.key}><strong>{i.count}</strong> {i.label}. <a className="textlink" href={i.href}>Open</a></li>)}</ul>}
  </section>
  <section className="panel formpanel s3a-card" aria-labelledby="act-h">
   <h2 id="act-h">Recent activity</h2>
   {activity.length?<ul className="portal-checklist">{activity.map((a,i)=><li key={i}><small>{when(a.at)} · {a.kind}</small><br/>{a.text} <a className="textlink" href={a.href}>Open</a></li>)}</ul>:<p>No activity yet.</p>}
  </section>
 </div></Frame>;
}
