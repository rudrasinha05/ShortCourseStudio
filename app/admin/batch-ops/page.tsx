import "./batch-ops.css";
import "../s3-admin.css";
import "@/app/swarm4-ops.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {getCourses,isAdminIdentity} from "@/lib/enrollment";
import {readFlags} from "@/lib/feature-flags";
import {db} from "@/lib/enrollment";
import {portalRoleHeader} from "@/lib/portal-session";
import {staffRole} from "@/lib/staff";
import {bulkReport,previewBulk,previewLifecycle,recentLifecycle,waitlistCounts,type LifecycleAction} from "@/lib/batch-operations";
export const dynamic="force-dynamic";
export const metadata={title:"Batch operations",robots:{index:false,follow:false},referrer:"same-origin" as const};
type Q={[k:string]:string|undefined};
const notes:Record<string,string>={applied:"Change applied. Students were notified.",sent:"Message sent.",waitlist:"Waitlist notified.",duplicate:"That request was already done once.",invalid:"Check the details and try again."};

export default async function BatchOps({searchParams}:{searchParams:Promise<Q>}){
  const h=await headers(),q=await searchParams;
  const admin=h.get(portalRoleHeader)==="admin"&&isAdminIdentity(h);
  const staff=admin?null:await staffRole(h);
  if(!admin&&staff!=="admissions"&&staff!=="academic")redirect("/admin/login");
  const flags=await readFlags(db());
  const showLife=admin&&flags.batch_postpone_cancel,showBulk=flags.bulk_messages,showWait=flags.waitlist_notify&&(admin||staff==="admissions");
  if(!showLife&&!showBulk&&!showWait)notFound();
  const courses=(await getCourses()).filter(c=>c.visibility!=="deleted");
  const options=courses.map(c=><option key={c.slug} value={c.slug+"|"+c.batch}>{c.title+" ("+c.batch+")"}</option>);
  const [slug="",batch=""]=(q.target??"").split("|");
  const action:LifecycleAction=q.action==="cancel"?"cancel":"postpone";
  const lifePreview=showLife&&q.mode==="lifecycle"?await previewLifecycle({slug,batch,action,reason:q.reason??"",newStart:q.newStart??"",message:q.message??""}):null;
  const bulkPreview=showBulk&&q.mode==="bulk"?await previewBulk({slug,batch,audience:q.audience??"",subject:q.subject??"",body:q.body??""}):null;
  const report=showBulk&&q.report?await bulkReport(q.report):null;
  const recent=showLife?await recentLifecycle():[];
  const waits=showWait?await Promise.all(courses.map(async c=>({c,n:await waitlistCounts(c.slug,c.batch)}))):[];
  const key=crypto.randomUUID(),base=admin?"/admin/batch-ops":"/staff/batch-ops";
  return <Frame portalHeader={{role:admin?"Admin":"Staff",path:base,signedIn:true}}><div className="wrap portal batch-ops s3a-page-shell">
   <a className="textlink s3a-back-link" href={admin?"/admin":"/staff"}>{admin?"Back to admin":"Back to staff"}</a>
   <div className="s3a-page-head">
    <div className="s3a-page-head-copy">
     <span className="s3a-badge">Batch lifecycle &amp; outreach</span>
     <h1>Batch operations</h1>
     <p>Postpone or cancel a batch, preview student notifications, send targeted batch messages, or notify waitlists.</p>
    </div>
   </div>
   {q.status&&Object.hasOwn(notes,q.status)&&<p role="status" className="bo-note">{notes[q.status]}{q.notified?" Students notified: "+Number(q.notified)+".":""}{q.paid&&Number(q.paid)>0?" Paid students flagged for refund review: "+Number(q.paid)+".":""}</p>}
   {report&&<section className="panel bo-card s3a-card" aria-labelledby="bo-report"><div className="s3a-card-head"><h2 id="bo-report">Delivery report</h2><span className="s3a-badge">{report.delivered_count} / {report.recipient_count} delivered</span></div>
    <p>{report.subject}</p>
    <dl className="bo-stats"><div><dt>Recipients</dt><dd>{report.recipient_count}</dd></div><div><dt>Delivered</dt><dd>{report.delivered_count}</dd></div><div><dt>Failed</dt><dd>{report.failed_count}</dd></div></dl>
    {report.failures.length>0&&<ul>{report.failures.map(f=><li key={f.recipient_email}>{f.recipient_email}: {f.error}</li>)}</ul>}
   </section>}

   {showLife&&<div className="s3a-split"><section className="panel bo-card s3a-card s3a-split-main" aria-labelledby="bo-life"><div className="s3a-card-head"><h2 id="bo-life">Postpone or cancel a batch</h2><span className="s3a-badge s3a-badge--warn">Requires preview</span></div>
    {lifePreview&&!lifePreview.ok&&<p role="alert" className="bo-error">{lifePreview.error}</p>}
    {lifePreview?.ok&&<div className="bo-preview s4-callout-ok"><h3>Preview</h3>
     <p><strong>{lifePreview.affected}</strong> students will be notified. {lifePreview.withoutAccount>0&&<>{lifePreview.withoutAccount} enrolled people have no student account and cannot be notified. </>}{action==="cancel"&&<>{lifePreview.paid} paid students will be flagged for refund review. Nothing is deleted.</>}</p>
     {action==="postpone"&&<p>New schedule: {lifePreview.newSchedule}</p>}
     <blockquote>{lifePreview.message}</blockquote>
     <form method="post" action={base+"/lifecycle"}><input type="hidden" name="key" value={key}/><input type="hidden" name="action" value={action}/><input type="hidden" name="slug" value={slug}/><input type="hidden" name="batch" value={batch}/><input type="hidden" name="reason" value={q.reason??""}/><input type="hidden" name="newStart" value={q.newStart??""}/><input type="hidden" name="message" value={lifePreview.message}/>
      <button className="btn primary" type="submit">Confirm and notify {lifePreview.affected} students</button></form></div>}
    <form method="get" action={base} className="formpanel"><input type="hidden" name="mode" value="lifecycle"/>
     <label>Batch<select name="target" required defaultValue={q.target??""}><option value="">Choose a batch</option>{options}</select></label>
     <label>Action<select name="action" defaultValue={action}><option value="postpone">Postpone</option><option value="cancel">Cancel</option></select></label>
     <label>New start (postpone only)<input type="datetime-local" name="newStart" defaultValue={q.newStart??""}/></label>
     <label>Reason<input name="reason" maxLength={300} required defaultValue={q.reason??""}/></label>
     <label>Message to students (optional)<textarea name="message" maxLength={400} rows={3} defaultValue={q.message??""}/></label>
     <button className="btn secondary" type="submit">Preview</button></form>
    {recent.length>0&&<><h3>Recent changes</h3><ul className="portal-checklist">{recent.map(r=><li key={r.created_at+r.slug}><strong>{r.action} · {r.slug} ({r.batch})</strong><span>{r.affected_count} notified</span></li>)}</ul></>}
   </section><aside className="s3a-split-aside"><div className="s3a-card"><h3>What students can choose</h3><ul className="s4-check-list"><li>Keep seat in new dates</li><li>Move to another batch</li><li>Full refund (needs your approval)</li></ul><p className="s3a-callout s3a-callout--warn">Preview always runs before students are notified. Cancelling flags paid records for refund review without deleting financial or enrollment history.</p></div></aside></div>}

   {showBulk&&<section className="panel bo-card s3a-card" aria-labelledby="bo-bulk"><div className="s3a-card-head"><h2 id="bo-bulk">Message a batch</h2><span className="s3a-badge s3a-badge--muted">In-app outreach</span></div>
    {bulkPreview&&!bulkPreview.ok&&<p role="alert" className="bo-error">{bulkPreview.error}</p>}
    {bulkPreview?.ok&&<div className="bo-preview"><h3>Preview</h3>
     <p><strong>{bulkPreview.recipients.length}</strong> recipients. {bulkPreview.withAccount} can be reached in the app; {bulkPreview.withoutAccount} have no student account.</p>
     <p><strong>{bulkPreview.subject}</strong></p><blockquote>{bulkPreview.body}</blockquote>
     <form method="post" action={base+"/message"}><input type="hidden" name="key" value={key}/><input type="hidden" name="slug" value={slug}/><input type="hidden" name="batch" value={batch}/><input type="hidden" name="audience" value={bulkPreview.audience}/><input type="hidden" name="subject" value={bulkPreview.subject}/><input type="hidden" name="body" value={bulkPreview.body}/>
      <button className="btn primary" type="submit">Send to {bulkPreview.recipients.length} recipients</button></form></div>}
    <form method="get" action={base} className="formpanel"><input type="hidden" name="mode" value="bulk"/>
     <label>Batch<select name="target" required defaultValue={q.target??""}><option value="">Choose a batch</option>{options}</select></label>
     <label>Audience<select name="audience" defaultValue={q.audience??"all"}><option value="all">All enrolled</option><option value="paid">Paid only</option><option value="unpaid">Unpaid only</option></select></label>
     <label>Subject<input name="subject" maxLength={120} required defaultValue={q.subject??""}/></label>
     <label>Message<textarea name="body" maxLength={400} rows={4} required defaultValue={q.body??""}/></label>
     <button className="btn secondary" type="submit">Preview</button></form>
   </section>}

   {showWait&&<section className="panel bo-card s3a-card" aria-labelledby="bo-wait"><div className="s3a-card-head"><h2 id="bo-wait">Waitlist</h2><span className="s3a-badge s3a-badge--muted">{waits.reduce((sum,w)=>sum+w.n.waiting,0)} waiting</span></div>
    <ul className="bo-list">{waits.filter(w=>w.n.total>0).map(w=><li key={w.c.slug}><span><strong>{w.c.title}</strong> ({w.c.batch}): {w.n.waiting} waiting</span>
     {w.n.waiting>0&&<form method="post" action={base+"/waitlist"}><input type="hidden" name="slug" value={w.c.slug}/><input type="hidden" name="batch" value={w.c.batch}/><button className="btn secondary" type="submit">Notify {w.n.waiting}</button></form>}</li>)}</ul>
    {waits.every(w=>w.n.total===0)&&<p className="mutedbox">No one is on a waitlist.</p>}
   </section>}
  </div></Frame>;
}
