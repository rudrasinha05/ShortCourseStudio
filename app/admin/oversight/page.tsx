import "../admin-money-restyle.css";
import "../s3-admin.css";
import "@/app/swarm4-ops.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {db,isPortalAdmin} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {adminContinuity,modeCheck,revenue,rupees,safeToPublish,webhookHealth} from "@/lib/admin-oversight";
export const dynamic="force-dynamic";
export const metadata={title:"Admin oversight",robots:{index:false,follow:false},referrer:"same-origin" as const};
const stamp=(ms:number)=>new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(ms))+" IST";

// Read-only checks drawn from existing data. Nothing here changes a payment, a refund or a student record.
export default async function AdminOversight(){
 if(!await flagEnabled(db(),"admin_oversight"))notFound();
 const h=await headers();
 if(!isPortalAdmin(h))redirect("/admin/login");
 const [admins,win,mode,rev,hooks]=await Promise.all([adminContinuity(),safeToPublish(),modeCheck(),revenue(),webhookHealth()]);
 const ratio=rev.paid+rev.waived>0?Math.round(rev.paid*100/(rev.paid+rev.waived)):null;
 return <Frame portalHeader={{role:"Admin",path:"/admin/oversight",signedIn:true}}><div className="wrap portal s3a-page-shell">
  <a className="textlink s3a-back-link" href="/admin">← Admin Portal</a>
  <div className="s3a-page-head"><div className="s3a-page-head-copy"><span className="s3a-badge">Read only</span><h1>Admin oversight</h1><p>Safety and money checks built from data already on the site. Nothing on this page changes a record.</p></div></div>

  <section className="panel formpanel am-card s3a-card" aria-labelledby="ov-admins"><h2 id="ov-admins">Administrator cover</h2>
   <p className={admins.ok?"success":"error"} role="status">{admins.ok?"At least two administrators can sign in.":"Only one administrator can sign in. Add a second administrator so access is never lost with one account."}</p>
   <p className="rp-note">Owner accounts: {admins.owner}. Delegated administrators: {admins.delegated} ({admins.signedIn} have signed in with Google).</p>
   <a className="textlink" href="/admin?section=reports&view=admins">Manage administrators</a>
  </section>

  <section className="panel formpanel am-card s3a-card" aria-labelledby="ov-safe"><h2 id="ov-safe">Is it safe to publish now?</h2>
   <p className={win.safe?"success":"error"} role="status">{win.safe?"No class is live or starting in the next 2 hours.":"A class is live or about to start. Wait before publishing changes."}</p>
   {win.busy.length>0&&<ul className="portal-checklist">{win.busy.map(s=><li key={s.slug+s.batch+s.day}>{s.slug} · {s.batch} · Day {s.day} · {s.starts_at.replace("T"," ")} IST</li>)}</ul>}
  </section>

  <section className="panel formpanel am-card s3a-card" aria-labelledby="ov-mode"><h2 id="ov-mode">Test and live mode check</h2>
   <p className={mode.mode?"success":"error"} role="status">{mode.mode?`Checkout is in ${mode.mode} mode.`:"Checkout keys are not complete, so the mode is not confirmed."}</p>
   <ul className="rp-stats"><li><strong>{mode.testPaid}</strong><span>Test-paid applications</span></li><li><strong>{mode.wrongMode}</strong><span>Unpaid orders from another mode</span></li></ul>
   {mode.rows.length>0?<div className="tablewrap"><table className="rp-table"><caption className="rp-note">Affected applications (newest 25). Reset them from Finance.</caption><thead><tr><th scope="col">Application</th><th scope="col">Batch</th><th scope="col">State</th><th scope="col">Order mode</th></tr></thead><tbody>{mode.rows.map(r=><tr key={r.id}><td><code>{r.id}</code></td><td>{r.slug} · {r.batch}</td><td>{r.payment_state}</td><td>{r.order_mode||"none"}</td></tr>)}</tbody></table></div>:<p className="mutedbox">No test or wrong-mode orders found.</p>}
  </section>

  <section className="panel formpanel am-card s3a-card" aria-labelledby="ov-rev"><h2 id="ov-rev">Revenue and free seats</h2>
   <ul className="rp-stats"><li><strong>{rev.paid}</strong><span>Paid seats</span></li><li><strong>{rev.waived}</strong><span>Free (waived) seats</span></li><li><strong>{ratio===null?"—":ratio+"%"}</strong><span>Paid share</span></li><li><strong>Rs {rupees(rev.waivedPaise)}</strong><span>Fee recorded on waived seats</span></li></ul>
   <div className="s4-split">
    <div className="tablewrap"><table className="rp-table"><caption className="rp-note">By course</caption><thead><tr><th scope="col">Course</th><th scope="col" className="num">Paid</th><th scope="col" className="num">Rs</th></tr></thead><tbody>{rev.courses.length?rev.courses.map(r=><tr key={r.key}><td>{r.key}</td><td className="num">{r.paid_count}</td><td className="num">{rupees(r.paid_paise)}</td></tr>):<tr><td colSpan={3}>No paid applications yet.</td></tr>}</tbody></table></div>
    <div className="tablewrap"><table className="rp-table"><caption className="rp-note">By month (IST)</caption><thead><tr><th scope="col">Month</th><th scope="col" className="num">Paid</th><th scope="col" className="num">Rs</th></tr></thead><tbody>{rev.months.length?rev.months.map(r=><tr key={r.key}><td>{r.key}</td><td className="num">{r.paid_count}</td><td className="num">{rupees(r.paid_paise)}</td></tr>):<tr><td colSpan={3}>No paid applications yet.</td></tr>}</tbody></table></div>
   </div>
   <div className="tablewrap"><table className="rp-table"><caption className="rp-note">By batch</caption><thead><tr><th scope="col">Batch</th><th scope="col" className="num">Paid</th><th scope="col" className="num">Rs</th></tr></thead><tbody>{rev.batches.length?rev.batches.map(r=><tr key={r.slug+r.batch}><td>{r.slug} · {r.batch}</td><td className="num">{r.paid_count}</td><td className="num">{rupees(r.paid_paise)}</td></tr>):<tr><td colSpan={3}>No paid applications yet.</td></tr>}</tbody></table></div>
  </section>

  <section className="panel formpanel am-card s3a-card" aria-labelledby="ov-hook"><h2 id="ov-hook">Payment webhook health</h2>
   {hooks.recent.length?<><ul className="rp-stats">{hooks.byOutcome.map(o=><li key={o.outcome}><strong>{o.n}</strong><span>{o.outcome||"unknown"}, last {stamp(o.last)}</span></li>)}</ul>
   <div className="tablewrap"><table className="rp-table"><caption className="rp-note">Latest 15 events</caption><thead><tr><th scope="col">Received</th><th scope="col">Event</th><th scope="col">Mode</th><th scope="col">Outcome</th></tr></thead><tbody>{hooks.recent.map((r,i)=><tr key={i}><td>{stamp(r.received_at)}</td><td>{r.event_type}</td><td>{r.payment_mode||"none"}</td><td>{r.outcome}</td></tr>)}</tbody></table></div></>:<p className="mutedbox">No webhook event has been received yet.</p>}
  </section>
 </div></Frame>;
}
