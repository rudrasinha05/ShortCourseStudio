import "../../support-data.css";
import "../s3-admin.css";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {isAdminIdentity} from "@/lib/enrollment";
import {portalRoleHeader} from "@/lib/portal-session";
import {attentionItems,pendingApplications,recentActivity,totalAttention} from "@/lib/admin-notifications";
export const dynamic="force-dynamic";
export const metadata={title:"Notifications",robots:{index:false,follow:false},referrer:"same-origin" as const};
const when=(iso:string)=>{const d=new Date(iso);return Number.isNaN(d.getTime())?iso:new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(d);};

const results:Record<string,[string,boolean]>={ok:["Review saved. The student has been notified.",true],refund:["Declined. This application was paid: issue the refund in Razorpay.",false],invalid:["That could not be saved. Try again.",false]};
export default async function AdminNotifications({searchParams}:{searchParams:Promise<{result?:string;who?:string}>}){
 const h=await headers();
 if(h.get(portalRoleHeader)!=="admin"||!isAdminIdentity(h))redirect("/admin/login");
 const [items,activity,pending,p]=await Promise.all([attentionItems(),recentActivity(),pendingApplications(),searchParams]);
 const note=p.result&&Object.hasOwn(results,p.result)?results[p.result]:null;
 const open=items.filter(i=>i.count>0),total=totalAttention(items);
 return <Frame portalHeader={{role:"Admin",path:"/admin/notifications",signedIn:true}}><div className="wrap portal s3a-page-shell">
  <a className="textlink s3a-back-link" href="/admin">Back to admin</a>
  <section className="panel formpanel s3a-card" aria-labelledby="notif-h">
   <h1 id="notif-h">Notifications</h1>
   <p><a className="textlink" href="/notifications/preferences">Manage browser push notifications</a></p>
   <p>{total?total+" item"+(total===1?"":"s")+" need your attention.":"Nothing is waiting for you right now."}</p>
   {note&&<p role="status" className={note[1]?"success":"error"}>{note[0]}{p.who?" ("+p.who.slice(0,40)+")":""}</p>}
   {open.length>0&&<ul className="portal-checklist">{open.map(i=><li key={i.key}><strong>{i.count}</strong> {i.label}. <a className="textlink" href={i.href}>Open</a></li>)}</ul>}
  </section>
  <section className="panel formpanel s3a-card" aria-labelledby="rev-h">
   <h2 id="rev-h">Applications to review</h2>
   {pending.length?<ul className="portal-checklist">{pending.map(a=><li key={a.id}>
    <strong>{a.name}</strong> · {a.slug} · {a.batch} · {a.payment_state==="paid"||a.payment_state==="test_paid"?"Paid":a.payment_state==="waived"?"Fee waived":"Not paid yet"} · {when(a.created_at)}<br/><small>{a.id} · {a.email}</small>
    <form method="post" action="/forms/admin/review" style={{display:"inline-flex",gap:8,marginTop:6}}>
     <input type="hidden" name="id" value={a.id}/><input type="hidden" name="slug" value={a.slug}/><input type="hidden" name="return" value="notifications"/>
     <button className="btn primary" name="review" value="accepted">Accept</button>
     <button className="btn secondary" name="review" value="declined">Decline</button>
     <button className="btn secondary" name="review" value="under_review">Mark under review</button>
    </form></li>)}</ul>:<p>No applications are waiting.</p>}
  </section>
  <section className="panel formpanel s3a-card" aria-labelledby="act-h">
   <h2 id="act-h">Recent activity</h2>
   {activity.length?<ul className="portal-checklist">{activity.map((a,i)=><li key={i}><small>{when(a.at)} · {a.kind}</small><br/>{a.text} <a className="textlink" href={a.href}>Open</a></li>)}</ul>:<p>No activity yet.</p>}
  </section>
 </div></Frame>;
}
