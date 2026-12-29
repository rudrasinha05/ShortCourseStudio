import "../batch-ops/batch-ops.css";
import "../s3-admin.css";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {getCourses,isAdminIdentity} from "@/lib/enrollment";
import {portalRoleHeader} from "@/lib/portal-session";
import {staffRole} from "@/lib/staff";
import {getPrograms,courseProgramLinks,DEFAULT_PROGRAM} from "@/lib/programs";
import {adminDashboard} from "@/lib/portals";
import {engagementStatement,listEngagements,termsHistory} from "@/lib/engagements";
import {adjustmentKinds,termsMethodLabels} from "@/lib/engagement-calc";
import {bpsText,rupeesText} from "@/lib/engagement-input";
export const dynamic="force-dynamic";
export const metadata={title:"Course engagements",robots:{index:false,follow:false},referrer:"same-origin" as const};
type Q={[k:string]:string|undefined};
const when=(iso:string)=>iso?new Date(iso).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"}):"";

// Owner and finance staff only. Expert engagements of independent programmes: terms, earnings, adjustments and payout RECORDS.
// Nothing on this page sends money. Buttons only record decisions and payment references.
export default async function Engagements({searchParams}:{searchParams:Promise<Q>}){
  const h=await headers(),q=await searchParams;
  const owner=h.get(portalRoleHeader)==="admin"&&isAdminIdentity(h);
  const finance=!owner&&(await staffRole(h))==="finance";
  if(!owner&&!finance)redirect("/admin/login");
  const [rows,programs,links,courses,portal]=await Promise.all([listEngagements(),getPrograms(),courseProgramLinks(),getCourses(),owner?adminDashboard().catch(()=>null):Promise.resolve(null)]);
  const independent=programs.filter(p=>p.slug!==DEFAULT_PROGRAM);
  const faculty=(portal?.faculty??[]).filter(f=>f.active);
  const title=new Map(courses.map(c=>[c.slug,c.title]));
  const detail=await Promise.all(rows.map(async r=>({r,s:await engagementStatement(r.id),terms:await termsHistory(r.id)})));
  const A=owner?"/admin/engagements/action":"/staff/engagements/action";
  const hidden=(id:string)=><input type="hidden" name="engagement" value={id}/>;
  return <Frame portalHeader={{role:owner?"Admin":"Staff",path:owner?"/admin/engagements":"/staff/engagements",signedIn:true}}><div className="wrap portal batch-ops s3a-page-shell">
   <a className="textlink s3a-back-link" href="/admin">Back to admin</a>
   <div className="s3a-page-head"><div className="s3a-page-head-copy"><span className="s3a-badge">Independent programmes</span><h1>Course engagements</h1>
    <p>One expert, one course. Terms are versioned and the owner approves them. Earnings count only verified, paid, not refunded students. This page records payouts; it never sends money. These are expert course terms, not partner profit sharing.</p></div></div>
   {q.msg&&<p role={q.ok==="1"?"status":"alert"} className={q.ok==="1"?"bo-note":"bo-error"}>{q.msg}</p>}
   {owner&&<section className="panel bo-card s3a-card" aria-labelledby="eg-new"><div className="s3a-card-head"><h2 id="eg-new">New engagement</h2></div>
    <form method="post" action={A} className="formpanel"><input type="hidden" name="op" value="create"/>
     <label>Programme<select name="programme" required>{independent.map(p=><option key={p.slug} value={p.slug}>{p.name}</option>)}</select></label>
     <label>Course<select name="slug" required>{courses.filter(c=>c.visibility!=="deleted"&&(links.get(c.slug)??DEFAULT_PROGRAM)!==DEFAULT_PROGRAM).map(c=><option key={c.slug} value={c.slug}>{c.title}</option>)}</select></label>
     <label>Batch (optional, empty means every batch)<input name="batch" maxLength={30}/></label>
     <label>Expert<select name="faculty" required><option value="">Choose</option>{faculty.map(f=><option key={f.id} value={f.id}>{f.name} ({f.email})</option>)}</select></label>
     <button className="btn primary" type="submit">Create engagement</button></form>
    <p className="mutedbox">Only courses already linked to an independent programme are listed.</p></section>}
   {detail.length===0&&<p className="mutedbox">No engagements yet.</p>}
   {detail.map(({r,s,terms})=>s&&<section key={r.id} className="panel bo-card s3a-card" aria-label={r.faculty_name+" "+r.slug}>
    <div className="s3a-card-head"><h2>{title.get(r.slug)??r.slug}{r.batch?" · "+r.batch.toUpperCase():" · all batches"}</h2><span className="s3a-badge">{r.status}</span></div>
    <p>Programme {r.programme} · Expert {r.faculty_name}</p>
    <dl className="bo-stats">
     <div><dt>Eligible paid students</dt><dd>{s.statement.eligiblePaid}</dd></div>
     <div><dt>Gross collections</dt><dd>{rupeesText(s.statement.grossPaise)}</dd></div>
     <div><dt>Calculated earnings</dt><dd>{rupeesText(s.statement.earningsPaise)}</dd></div>
     <div><dt>Approved adjustments</dt><dd>{rupeesText(s.statement.adjustmentsPaise)}</dd></div>
     <div><dt>Payable</dt><dd>{rupeesText(s.statement.payablePaise)}</dd></div>
     <div><dt>Paid</dt><dd>{rupeesText(s.statement.paidPaise)}</dd></div>
     <div><dt>Outstanding</dt><dd>{rupeesText(s.statement.outstandingPaise)}</dd></div></dl>
    {!s.terms&&<p className="mutedbox">No approved terms yet, so nothing is payable and applications cannot open.</p>}
    <h3>Terms</h3>
    {terms.length>0?<ul className="portal-checklist">{terms.map(t=><li key={t.version}><strong>v{t.version} · {t.approval}</strong>
     <span>{termsMethodLabels[t.method as keyof typeof termsMethodLabels]??t.method}: {t.method==="percent_per_student"?bpsText(t.amount):rupeesText(t.amount)} per eligible paid student · from {t.valid_from||"approval date"}<br/>Refund treatment: {t.refund_treatment}{t.payout_terms?<><br/>Payout terms: {t.payout_terms}</>:null}{t.reason?<><br/>Reason for change: {t.reason}</>:null}</span>
     {owner&&t.approval==="draft"&&<form method="post" action={A} className="formpanel">{hidden(r.id)}<input type="hidden" name="version" value={t.version}/><button className="btn primary" name="op" value="approveTerms" type="submit">Approve v{t.version}</button> <button className="btn secondary" name="op" value="rejectTerms" type="submit">Reject</button></form>}</li>)}</ul>:<p className="mutedbox">No terms proposed.</p>}
    {owner&&<details><summary>Propose {terms.length?"a new version of the":""} terms</summary>
     <form method="post" action={A} className="formpanel"><input type="hidden" name="op" value="terms"/>{hidden(r.id)}
      <label>Method<select name="method"><option value="fixed_per_student">{termsMethodLabels.fixed_per_student}</option><option value="percent_per_student">{termsMethodLabels.percent_per_student}</option></select></label>
      <label>Amount (rupees for fixed, percent for percent, for example 800 or 40)<input name="amount" required inputMode="decimal"/></label>
      <label>Refund treatment (your own words)<textarea name="refundTreatment" rows={2} maxLength={600} required/></label>
      <label>Payout terms (optional)<textarea name="payoutTerms" rows={2} maxLength={600}/></label>
      <label>Valid from (optional)<input type="date" name="validFrom"/></label>
      {terms.length>0&&<label>Reason for the change (kept with the version)<input name="reason" maxLength={400} required/></label>}
      <button className="btn secondary" type="submit">Save as draft</button></form></details>}
    {owner&&<form method="post" action={A} className="formpanel">{hidden(r.id)}<input type="hidden" name="op" value="status"/><label>Engagement status<select name="status"><option value="active">Active</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></label><button className="btn secondary" type="submit">Update</button></form>}
    <h3>Adjustments</h3>
    {s.adjustments.length>0?<ul className="portal-checklist">{s.adjustments.map(j=><li key={j.id}><strong>{j.kind} · {rupeesText(j.amount)} · {j.status}</strong><span>{j.note}{j.reference?" · "+j.reference:""} · {j.actor} · {when(j.created_at)}</span>
     {j.status==="pending"&&<form method="post" action={A} className="formpanel"><input type="hidden" name="op" value="adjustDecide"/><input type="hidden" name="adjustment" value={j.id}/><button className="btn primary" name="decision" value="approved" type="submit">Approve</button> <button className="btn secondary" name="decision" value="rejected" type="submit">Reject</button></form>}</li>)}</ul>:<p className="mutedbox">No adjustments.</p>}
    <details><summary>Add an adjustment</summary><form method="post" action={A} className="formpanel"><input type="hidden" name="op" value="adjust"/>{hidden(r.id)}
     <label>Kind<select name="kind">{adjustmentKinds.map(k=><option key={k} value={k}>{k}</option>)}</select></label>
     <label>Amount (rupees)<input name="amount" required inputMode="decimal"/></label>
     <label>Reference (optional)<input name="reference" maxLength={80}/></label>
     <label>Note<input name="note" required maxLength={300}/></label>
     <button className="btn secondary" type="submit">Add (needs approval)</button></form></details>
    <h3>Payout records</h3>
    {s.payouts.length>0?<ul className="portal-checklist">{s.payouts.map(p=><li key={p.id}><strong>{rupeesText(p.amount)} · {p.status}</strong><span>{p.reference?"Reference "+p.reference+" · ":""}{p.requested_by} · {when(p.created_at)}{p.decided_by?" · decided by "+p.decided_by:""}</span>
     {p.status==="pending"&&<form method="post" action={A} className="formpanel"><input type="hidden" name="op" value="payoutDecide"/><input type="hidden" name="payout" value={p.id}/><button className="btn primary" name="decision" value="approved" type="submit">Approve</button> <button className="btn secondary" name="decision" value="rejected" type="submit">Reject</button></form>}
     {p.status==="approved"&&<form method="post" action={A} className="formpanel"><input type="hidden" name="op" value="payoutPaid"/><input type="hidden" name="payout" value={p.id}/><label>Payment reference (the transfer was made outside this site)<input name="reference" required maxLength={80}/></label><button className="btn primary" type="submit">Record as paid</button></form>}</li>)}</ul>:<p className="mutedbox">No payouts recorded.</p>}
    {s.terms&&<details><summary>Record a payout</summary><form method="post" action={A} className="formpanel"><input type="hidden" name="op" value="payoutRequest"/>{hidden(r.id)}
     <label>Amount (rupees, at most {rupeesText(Math.max(0,s.statement.payablePaise-s.statement.committedPaise))})<input name="amount" required inputMode="decimal"/></label>
     <label>Note (optional)<input name="note" maxLength={300}/></label>
     <button className="btn secondary" type="submit">Record (needs approval)</button></form></details>}
   </section>)}
  </div></Frame>;
}
