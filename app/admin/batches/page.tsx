import "../batch-ops/batch-ops.css";
import "../s3-admin.css";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {isAdminIdentity} from "@/lib/enrollment";
import {portalRoleHeader} from "@/lib/portal-session";
import {batchOverview} from "@/lib/batch-plus";
import {LATE_PASS_HOURS,WAITLIST_OFFER_HOURS} from "@/lib/batch-phase";
export const dynamic="force-dynamic";
export const metadata={title:"Batches",robots:{index:false,follow:false},referrer:"same-origin" as const};
type Q={[k:string]:string|undefined};
const rupees=(p:number)=>"₹"+Math.round(p/100).toLocaleString("en-IN");
const label=(s:string)=>s.replace("-"," ").replace(/^./,c=>c.toUpperCase());
const when=(iso:string)=>iso?new Date(iso).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"})+" IST":"Not set";
const local=(iso:string)=>iso?new Date(Date.parse(iso)+19800000).toISOString().slice(0,16):"";

export default async function Batches({searchParams}:{searchParams:Promise<Q>}){
  const h=await headers(),q=await searchParams;
  if(!(h.get(portalRoleHeader)==="admin"&&isAdminIdentity(h)))redirect("/admin/login");
  const rows=await batchOverview();
  const sel=rows.find(r=>r.slug===q.course)??null;
  const alerts=rows.filter(r=>r.alert||r.latePayments||r.refunds);
  return <Frame portalHeader={{role:"Admin",path:"/admin/batches",signedIn:true}}><div className="wrap portal batch-ops s3a-page-shell">
   <a className="textlink s3a-back-link" href="/admin">Back to admin</a>
   <div className="s3a-page-head"><div className="s3a-page-head-copy"><span className="s3a-badge">Batch management</span><h1>Batches</h1>
    <p>Every course&apos;s current batch in one place: where it is in its life, whether students can still join, seats, money and what needs a decision.</p></div></div>
   {q.msg&&<p role={q.ok==="1"?"status":"alert"} className={q.ok==="1"?"bo-note":"bo-error"}>{q.msg}</p>}
   {alerts.length>0&&<section className="panel bo-card s3a-card" aria-labelledby="bm-alerts"><div className="s3a-card-head"><h2 id="bm-alerts">Needs a decision</h2></div><ul className="portal-checklist">
    {alerts.map(r=><li key={r.slug}><strong><a className="textlink" href={"/admin/batches?course="+r.slug}>{r.title} ({r.batch})</a></strong><span>
     {r.alert==="deadline-passed"&&"Fewer than the minimum "+r.minStudents+" students enrolled and the deadline has passed. Extend, postpone or cancel. "}
     {r.alert==="deadline-near"&&"Fewer than the minimum "+r.minStudents+" students enrolled and the deadline is within 3 days. "}
     {r.latePayments>0&&r.latePayments+" late payment(s) waiting. "}{r.refunds>0&&r.refunds+" refund(s) open."}</span></li>)}</ul></section>}
   <section className="panel bo-card s3a-card" aria-labelledby="bm-all"><div className="s3a-card-head"><h2 id="bm-all">All batches</h2><span className="s3a-badge s3a-badge--muted">{rows.length} courses</span></div>
    <div className="tablewrap"><table className="bo-table" style={{width:"100%"}}><thead><tr><th>Course</th><th>Batch</th><th>Phase</th><th>Admission</th><th>Seats used</th><th>Enrolled</th><th>Paid</th><th>Waiting</th></tr></thead><tbody>
    {rows.map(r=><tr key={r.slug}><td><a className="textlink" href={"/admin/batches?course="+r.slug}>{r.title}</a></td><td>{r.batch}</td><td>{label(r.phase)}</td><td>{label(r.admission)}</td><td>{r.seats}</td><td>{r.enrolled}</td><td>{r.paid}</td><td>{r.waiting}</td></tr>)}
    </tbody></table></div></section>
   {sel&&<section className="panel bo-card s3a-card" aria-labelledby="bm-one"><div className="s3a-card-head"><h2 id="bm-one">{sel.title} · {sel.batch}</h2><span className="s3a-badge">{label(sel.phase)} · {label(sel.admission)}</span></div>
    <dl className="bo-stats"><div><dt>Seats used</dt><dd>{sel.seats}</dd></div><div><dt>Enrolled</dt><dd>{sel.enrolled}</dd></div><div><dt>Paid</dt><dd>{sel.paid}</dd></div><div><dt>Revenue</dt><dd>{rupees(sel.revenuePaise)}</dd></div><div><dt>Refunded</dt><dd>{rupees(sel.refundedPaise)}</dd></div><div><dt>Waiting</dt><dd>{sel.waiting}</dd></div></dl>
    <p>Deadline: {sel.closesAt?when(sel.closesAt):"Not set"}. Opens: {when(sel.opensAt)}. {sel.completedAt&&<>Completed: {when(sel.completedAt)}.</>}</p>
    <p><a className="textlink" href="/admin#batch-rules">Seat limit, fee, deadline and faculty</a> · <a className="textlink" href="/admin/batch-ops">Postpone, cancel or message this batch</a> · <a className="textlink" href="/admin/payments/flags">Late payments, refunds</a></p>
    <h3>Batch settings</h3>
    {sel.completedAt?<form method="post" action="/admin/batches/action" className="formpanel"><input type="hidden" name="op" value="reopen"/><input type="hidden" name="slug" value={sel.slug}/><input type="hidden" name="batch" value={sel.batch}/>
     <p className="mutedbox">This batch is completed and locked. Settings and course edits are blocked. Attendance, marks and certificates can still be corrected (each change is logged).</p>
     <label>Reason to reopen<input name="reason" maxLength={200} required/></label><button className="btn secondary" type="submit">Reopen for corrections</button></form>
    :<><form method="post" action="/admin/batches/action" className="formpanel"><input type="hidden" name="op" value="settings"/><input type="hidden" name="slug" value={sel.slug}/><input type="hidden" name="batch" value={sel.batch}/>
     <label>Admission opens by itself at (IST)<input type="datetime-local" name="opensAt" defaultValue={local(sel.opensAt)}/></label>
     <label>Minimum students to run (blank = none)<input name="minStudents" inputMode="numeric" defaultValue={sel.minStudents??""}/></label>
     <label>Attendance needed for the certificate, percent (blank = no rule)<input name="attendanceMin" inputMode="numeric" defaultValue={sel.attendanceMin??""}/></label>
     <button className="btn primary" type="submit">Save settings</button></form>
     <form method="post" action="/admin/batches/action" className="formpanel"><input type="hidden" name="op" value="complete"/><input type="hidden" name="slug" value={sel.slug}/><input type="hidden" name="batch" value={sel.batch}/>
      <p>When classes, tests and results are done, mark the batch completed. Admission closes and settings lock. It moves to Archived 90 days later.</p><button className="btn secondary" type="submit">Mark batch completed</button></form></>}
    <h3>Seat and student actions</h3>
    <form method="post" action="/admin/batches/action" className="formpanel"><input type="hidden" name="op" value="waitlist"/><input type="hidden" name="slug" value={sel.slug}/><input type="hidden" name="batch" value={sel.batch}/>
     <p>Offer free seats to the first people on the waitlist. An offer lasts {WAITLIST_OFFER_HOURS} hours, then it goes to the next person.</p><button className="btn secondary" type="submit">Offer seats to next in line</button></form>
    <form method="post" action="/admin/batches/action" className="formpanel"><input type="hidden" name="op" value="pass"/><input type="hidden" name="slug" value={sel.slug}/><input type="hidden" name="batch" value={sel.batch}/>
     <p>Late admission: one named student can apply after the deadline. The link works once and expires in {LATE_PASS_HOURS} hours.</p>
     <label>Student email<input type="email" name="email" required maxLength={160}/></label><button className="btn secondary" type="submit">Create and email pass</button></form>
    <form method="post" action="/admin/batches/action" className="formpanel"><input type="hidden" name="op" value="transfer"/><input type="hidden" name="slug" value={sel.slug}/><input type="hidden" name="batch" value={sel.batch}/>
     <p>Move one application to another batch of this course.</p>
     <label>Application reference<input name="application" required maxLength={40} placeholder="SCS-…"/></label><label>Target batch ID<input name="target" required maxLength={30}/></label><label>Reason<input name="reason" required maxLength={200}/></label>
     <button className="btn secondary" type="submit">Move application</button></form>
    <h3>Clone this batch</h3>
    <form method="post" action="/admin/batches/action" className="formpanel"><input type="hidden" name="op" value="clone"/><input type="hidden" name="slug" value={sel.slug}/><input type="hidden" name="batch" value={sel.batch}/>
     <p>Creates the next batch with the same mode, fee, form questions, seat limit and faculty. Close applications of this batch first. The new batch starts closed; open it when ready.</p>
     <label>New start (IST)<input type="datetime-local" name="start" required/></label><label>Application deadline (optional)<input type="datetime-local" name="closesAt"/></label><label>Seat limit (blank = same)<input name="limit" inputMode="numeric"/></label>
     <button className="btn primary" type="submit">Clone batch</button></form>
   </section>}
  </div></Frame>;
}
