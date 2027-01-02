import "@/app/swarm4-ops.css";
import "@/app/s3-faculty-staff.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {portalLoginPath} from "@/app/site-auth";
import {Frame} from "@/app/ui";
import {PortalAccessDenied,PortalAccount} from "@/app/portal-ui";
import {db} from "@/lib/enrollment";
import {flagEnabled,readFlags} from "@/lib/feature-flags";
import {requestIdentity} from "@/lib/portals";
import {handoverActor} from "@/lib/staff-handover";
import {formatClassTime} from "@/lib/class-sessions";
import {todayClasses,todayCounts} from "@/lib/scenarios-staff";
export const dynamic="force-dynamic";
export const metadata={title:"Today",robots:{index:false,follow:false},referrer:"same-origin" as const};

export default async function StaffToday(){
 if(!await flagEnabled(db(),"staff_today"))notFound();
 const h=await headers(),user=requestIdentity(h);
 if(!user)redirect(portalLoginPath("/staff/today"));
 const actor=await handoverActor(h);
 if(!actor)return <PortalAccessDenied role="Staff" path="/staff/today" email={user.email}><p>The today view is restricted to active staff members and administrators.</p></PortalAccessDenied>;
 const [classes,counts,flags]=await Promise.all([todayClasses(),todayCounts(),readFlags(db())]);
 const tiles:[string,number|string,string,string][]=[
  ["Classes today",classes.length,"Scheduled in class sessions","/staff"],
  ["Open support tickets",counts.openTickets,counts.oldestTicket?"Oldest waiting "+counts.oldestHours+" h":"None waiting",flags.support_threads?"/staff/support-threads":"/staff"],
  ["Applications to review",counts.pendingReviews,"Submitted or under review","/staff"],
  ["Proctoring flags pending",counts.pendingFlags,"Waiting for a decision",flags.proctoring_review?"/staff/proctoring":"/staff"],
 ];
 return <Frame portalHeader={{role:actor.isAdmin?"Admin":"Staff",path:"/staff/today",signedIn:true}}>
  <section className="wrap portal k-fs-staff-shell s4-wrap">
   <div className="k-fs-back-row"><a className="textlink" href={actor.isAdmin?"/admin":"/staff"}>← {actor.isAdmin?"Back to Admin":"Back to Staff"}</a></div>
   <header className="k-fs-page-head"><div><span className="eyebrow">Operations desk</span><h1>Today</h1><p className="k-fs-sub">Real rows from classes, tickets and applications. Links are only saved or not saved here. Short Course Studio cannot test a meeting link.</p></div><PortalAccount email={user.email} path="/staff/today"/></header>
   <ul className="k-fs-stat-grid" aria-label="Today summary">{tiles.map(([l,v,hint,href])=><li key={l} className="k-fs-stat-card"><span className="k-fs-stat-label">{l}</span><strong className="k-fs-stat-value">{v}</strong><a className="k-fs-stat-hint" href={href}>{hint}</a></li>)}</ul>
   <section className="k-fs-card ax-stack" aria-labelledby="today-classes"><h2 id="today-classes" style={{margin:0}}>Classes today</h2>
    {!classes.length&&<p className="mutedbox" style={{margin:0}}>No class is scheduled for today.</p>}
    {classes.map(c=><div key={c.slug+c.batch+c.day} className="ax-item">
     <div className="k-fs-record-top"><strong>{c.slug} · {c.batch} · Day {c.day}</strong><span className="k-fs-record-chips">
      <span className={c.has_link?"k-fs-chip":"k-fs-chip warn"}>{c.has_link?"Link saved":"No link"}</span>
      <span className={c.has_backup?"k-fs-chip":"k-fs-chip neutral"}>{c.has_backup?"Backup saved":"No backup"}</span>
      {c.done&&<span className="k-fs-chip">Marked done</span>}</span></div>
     <p className="k-fs-sub" style={{margin:0}}>{formatClassTime(c.starts_at)}{c.ends_at?" to "+formatClassTime(c.ends_at):""} · Instructor: {c.faculty??"not assigned"}</p>
    </div>)}
   </section>
  </section>
 </Frame>;
}
