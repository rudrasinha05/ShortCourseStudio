import "../batch-ops/batch-ops.css";
import "../s3-admin.css";
import "./batches.css";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {db,getCourses,isAdminIdentity} from "@/lib/enrollment";
import {portalRoleHeader} from "@/lib/portal-session";
import {batchOverview,filterApplicants,unassignedPool,type BatchRow} from "@/lib/batch-plus";
import {runBatchTick} from "@/lib/batch-tick";
import {readFlags} from "@/lib/feature-flags";
import {adminDashboard} from "@/lib/portals";
import {LATE_PASS_HOURS,WAITLIST_OFFER_HOURS,batchFlow,lifecycle,type Admission,type Phase} from "@/lib/batch-phase";
import {BatchFlow} from "../batch-flow";
import {LaunchWizard} from "./launch-wizard";
import {ApplicantPicker} from "./applicant-picker";
export const dynamic="force-dynamic";
export const metadata={title:"Batches",robots:{index:false,follow:false},referrer:"same-origin" as const};
type Q={[k:string]:string|undefined};
const rupees=(p:number)=>"₹"+Math.round(p/100).toLocaleString("en-IN");
const label=(s:string)=>s.replace("-"," ").replace(/^./,c=>c.toUpperCase());
const when=(iso:string)=>iso?new Date(iso).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"})+" IST":"Not set";
const local=(iso:string)=>iso?new Date(Date.parse(iso)+19800000).toISOString().slice(0,16):"";
const seatNums=(r:BatchRow)=>{const m=/^(\d+) \/ (\d+)$/.exec(r.seats);return m?{used:+m[1],limit:+m[2]}:null;};
const pillTone=(a:string)=>a==="open"?"":a==="full"||a==="paused"?"warn":"muted";
const flowOf=(r:BatchRow)=>batchFlow({status:r.admission==="not-yet-open"?"soon":r.admission==="closed"?"closed":"open",opensAt:r.opensAt,closesAt:r.closesAt,startAt:r.startAt??undefined,completedAt:r.completedAt,cancelledAt:r.cancelledAt,enrolled:r.enrolled,now:Date.now()});
const Timeline=({phase,admission,compact}:{phase:string;admission:string;compact?:boolean})=>{
  const st=lifecycle(phase as Phase,admission as Admission);
  return compact?<><ul className="bm-life" aria-hidden="true">{st.map(x=><li key={x.id} className={x.state}/>)}</ul><div className="bm-lifelabels"><span>Draft</span><span>Running</span><span>Done</span></div></>
   :<ol className="bm-tl" aria-label="Batch life">{st.map(x=><li key={x.id} className={x.state} aria-current={x.state==="now"?"step":undefined}>{x.label}</li>)}</ol>;
};

export default async function Batches({searchParams}:{searchParams:Promise<Q>}){
  const h=await headers(),q=await searchParams;
  if(!(h.get(portalRoleHeader)==="admin"&&isAdminIdentity(h)))redirect("/admin/login");
  await runBatchTick({force:true});
  const [rows,all,portal]=await Promise.all([batchOverview(),getCourses(),adminDashboard().catch(()=>null)]);
  const sel=rows.find(r=>r.slug===q.course)??null;
  // /admin/batch-ops answers 404 until one of these flags is on, so only link to it when it opens.
  const fl=await readFlags(db()).catch(()=>null),batchOpsOn=!!fl&&(fl.batch_postpone_cancel||fl.bulk_messages||fl.waitlist_notify);
  const alerts=rows.filter(r=>r.alert||r.latePayments||r.refunds);
  const activity=(await db().prepare("SELECT actor,action,target,created_at FROM admin_audit WHERE (action LIKE 'batch%' OR action LIKE 'admission%' OR action LIKE 'waitlist%' OR action LIKE 'late admission%' OR action LIKE 'transfer%' OR action LIKE 'clone batch%') ORDER BY created_at DESC LIMIT 8").all<{actor:string;action:string;target:string;created_at:string}>().catch(()=>({results:[]}))).results;
  const kp={running:rows.filter(r=>r.phase==="running").length,open:rows.filter(r=>r.admission==="open").length,enrolled:rows.reduce((a,r)=>a+r.enrolled,0),revenue:rows.reduce((a,r)=>a+r.revenuePaise,0)};
  const launchCourses=all.filter(c=>c.visibility!=="deleted"&&!/^c-day-/.test(c.slug)).map(c=>({slug:c.slug,title:c.title,batch:c.batch,status:c.status,feeText:rows.find(r=>r.slug===c.slug)?.feeText??""}));
  const pickSlug=q.course&&launchCourses.some(c=>c.slug===q.course)?q.course:"";
  // One read of the waiting students, filtered and shown 500 at a time (500 is also the most one batch can take).
  const pool=pickSlug?await unassignedPool(pickSlug):[];
  const filtered=filterApplicants(pool,{q:q.bq,college:q.bcollege});
  const colleges=[...new Set(pool.map(a=>a.college).filter(Boolean))].sort();
  const pageSize=500,pageCount=Math.max(1,Math.ceil(filtered.length/pageSize));
  const bpage=Math.min(pageCount,Math.max(1,Math.trunc(Number(q.bpage))||1));
  const applicants=filtered.slice((bpage-1)*pageSize,bpage*pageSize);
  const pageLink=(n:number)=>"/admin/batches?"+new URLSearchParams({course:pickSlug,...(q.bq?{bq:q.bq}:{}),...(q.bcollege?{bcollege:q.bcollege}:{}),bpage:String(n)}).toString()+"#create-batch";
  const running=pickSlug?(await db().prepare("SELECT a.batch,a.schedule,(SELECT COUNT(*) FROM applications x WHERE x.slug=a.slug AND x.batch=a.batch AND x.review_state<>'declined') AS students FROM batch_archive a WHERE a.slug=? AND a.status='running' ORDER BY a.batch").bind(pickSlug).all<{batch:string;schedule:string;students:number}>()).results:[];
  const faculty=(portal?.faculty??[]).filter(f=>f.active).map(f=>({id:f.id,name:f.name,email:f.email}));
  return <Frame portalHeader={{role:"Admin",path:"/admin/batches",signedIn:true}}><div className="wrap portal batch-ops s3a-page-shell">
   <a className="textlink s3a-back-link" href="/admin">Back to admin</a>
   <div className="s3a-page-head bm-head"><div className="s3a-page-head-copy"><span className="s3a-badge">Batch management</span><h1>Batches</h1>
    <p>Launch, run and close every course batch from one place. Admission, completion and waitlist steps run automatically.</p></div>
    <a className="btn secondary" href="#launch">Announce a course</a> <a className="btn primary" href="#create-batch">Create a batch</a></div>
   {q.msg&&<p role={q.ok==="1"?"status":"alert"} className={q.ok==="1"?"bo-note":"bo-error"}>{q.msg}</p>}
   <dl className="bm-kpis" aria-label="Summary">
    <div className="bm-kpi"><dt>Courses</dt><dd>{rows.length}</dd></div>
    <div className="bm-kpi"><dt>Running</dt><dd>{kp.running}</dd></div>
    <div className="bm-kpi"><dt>Admission open</dt><dd>{kp.open}</dd></div>
    <div className="bm-kpi"><dt>Enrolled</dt><dd>{kp.enrolled}</dd></div>
    <div className="bm-kpi"><dt>Revenue</dt><dd>{rupees(kp.revenue)}</dd></div>
    <div className={"bm-kpi"+(alerts.length?" warn":"")}><dt>Need a decision</dt><dd>{alerts.length}</dd></div>
   </dl>
   {alerts.length>0&&<section className="panel bo-card s3a-card" aria-labelledby="bm-alerts"><div className="s3a-card-head"><h2 id="bm-alerts">Needs a decision</h2></div><ul className="bm-feed">
    {alerts.map(r=><li key={r.slug}><span className="dot" aria-hidden="true"/><span><strong><a className="textlink" href={"/admin/batches?course="+r.slug+"#one"}>{r.title} ({r.batch})</a></strong><small>
     {r.alert==="deadline-passed"&&"Fewer than the minimum "+r.minStudents+" students enrolled and the deadline has passed. Extend, postpone or cancel. "}
     {r.alert==="deadline-near"&&"Fewer than the minimum "+r.minStudents+" students enrolled and the deadline is within 3 days. "}
     {r.latePayments>0&&r.latePayments+" late payment(s) waiting. "}{r.refunds>0&&r.refunds+" refund(s) open."}</small></span></li>)}</ul></section>}
   <section aria-labelledby="bm-all" className="bo-card"><div className="s3a-card-head"><h2 id="bm-all">All batches</h2></div>
    {rows.length?<div className="bm-grid">{rows.map(r=>{const n=seatNums(r),pct=n&&n.limit?Math.min(100,Math.round(n.used*100/n.limit)):0;return <article key={r.slug} className={"bm-card"+(sel?.slug===r.slug?" sel":"")}>
     <div className="bm-top"><div className={"bm-ring"+(pct>=90?" hot":"")} style={{"--pct":pct} as React.CSSProperties} role="img" aria-label={n&&n.limit?pct+" percent of seats used":"No seat limit"}><span>{n&&n.limit?pct+"%":"∞"}</span></div>
      <div><h3><a className="stretch" href={"/admin/batches?course="+r.slug+"#one"}>{r.title}</a></h3><span className="code">{r.batch}</span></div></div>
     <div className="bm-pills"><span className="bm-pill">{label(r.phase)}</span><span className={"bm-pill "+pillTone(r.admission)}>{label(r.admission)}</span>{r.alert&&<span className="bm-pill bad">Below minimum</span>}{r.autoClose&&<span className="bm-pill muted">Auto-close</span>}</div>
     <Timeline phase={r.phase} admission={r.admission} compact/>
     <dl className="bm-nums"><div><dt>Seats</dt><dd>{n?n.used+(n.limit?"/"+n.limit:""):"-"}</dd></div><div><dt>Enrolled</dt><dd>{r.enrolled}</dd></div><div><dt>Paid</dt><dd>{r.paid}</dd></div><div><dt>Waiting</dt><dd>{r.waiting}</dd></div></dl>
    </article>;})}</div>:<p className="bm-empty">No courses yet.</p>}
   </section>
   <section id="launch" className="panel bo-card s3a-card" aria-labelledby="bm-launch"><div className="s3a-card-head"><h2 id="bm-launch">Announce a course for applications</h2><span className="s3a-badge s3a-badge--muted">3 steps</span></div>
    <p className="mutedbox">Announce the course with an open date, a close date and the mode (online or offline). Students apply. Then you create batches from the students who applied. Class dates are set per batch.</p>
    <LaunchWizard courses={launchCourses} faculty={faculty} preset={q.course}/></section>
   <section id="create-batch" className="panel bo-card s3a-card" aria-labelledby="bm-create"><div className="s3a-card-head"><h2 id="bm-create">Create a batch from applicants</h2></div>
    <p className="mutedbox">Students who applied and paid wait here. Pick a course, filter if you need to, select students and create a batch. Left-out students can go into the next batch. One course can have many batches.</p>
    <form method="get" action="/admin/batches" className="formpanel">
     <label>Course<select name="course" defaultValue={pickSlug}>{!pickSlug&&<option value="">Choose a course</option>}{launchCourses.map(c=><option key={c.slug} value={c.slug}>{c.title}</option>)}</select></label>
     <label>Search name or email<input name="bq" defaultValue={q.bq??""} maxLength={80}/></label>
     <label>College<select name="bcollege" defaultValue={q.bcollege??""}><option value="">All colleges</option>{colleges.map(c=><option key={c} value={c}>{c}</option>)}</select></label>
     <button className="btn secondary" type="submit">Show students</button></form>
    {pickSlug&&<>
     {running.length>0&&<><h3>Batches already running</h3><ul className="bm-feed log">{running.map(b=><li key={b.batch}><span className="dot" aria-hidden="true"/><span><a className="textlink" href={"/admin/batches/room?course="+pickSlug+"&batch="+b.batch}><strong>{b.batch.toUpperCase()}</strong></a><small>{b.students} students{b.schedule?" · "+b.schedule:""} · Open room</small></span></li>)}</ul></>}
     {pageCount>1&&<nav className="bm-pager" aria-label="Waiting students pages" style={{display:"flex",gap:12,alignItems:"center",flexWrap:"wrap"}}><span>Students {(bpage-1)*pageSize+1}–{Math.min(filtered.length,bpage*pageSize)} of {filtered.length}</span>{bpage>1&&<a className="textlink" href={pageLink(bpage-1)}>Previous</a>}{bpage<pageCount&&<a className="textlink" href={pageLink(bpage+1)}>Next</a>}</nav>}
     <ApplicantPicker key={pickSlug+(q.bq??"")+(q.bcollege??"")+bpage} slug={pickSlug} applicants={applicants.map(a=>({id:a.id,name:a.name,email:a.email,college:a.college,createdAt:a.createdAt}))} faculty={faculty}/></>}
   </section>
   {sel&&<section id="one" className="panel bo-card s3a-card" aria-labelledby="bm-one"><div className="s3a-card-head"><h2 id="bm-one">{sel.title} · {sel.batch}</h2><span className="s3a-badge">{label(sel.phase)} · {label(sel.admission)}</span></div>
    <Timeline phase={sel.phase} admission={sel.admission}/>
    <BatchFlow stages={flowOf(sel)}/>
    <dl className="bo-stats"><div><dt>Seats used</dt><dd>{sel.seats}</dd></div><div><dt>Enrolled</dt><dd>{sel.enrolled}</dd></div><div><dt>Paid</dt><dd>{sel.paid}</dd></div><div><dt>Revenue</dt><dd>{rupees(sel.revenuePaise)}</dd></div><div><dt>Refunded</dt><dd>{rupees(sel.refundedPaise)}</dd></div><div><dt>Waiting</dt><dd>{sel.waiting}</dd></div></dl>
    <p>Deadline: {sel.closesAt?when(sel.closesAt):"Not set"}. Opens: {when(sel.opensAt)}. {sel.confirmedAt&&<>Confirmed to run: {when(sel.confirmedAt)}. </>}{sel.completedAt&&<>Completed: {when(sel.completedAt)}.</>}</p>
    <p><a className="textlink" href="/admin#batch-rules">Seat limit, fee, deadline and instructor</a>{batchOpsOn&&<> · <a className="textlink" href="/admin/batch-ops">Postpone, cancel or message this batch</a></>} · <a className="textlink" href="/admin/payments/flags">Late payments, refunds</a></p>
    <div className="bm-actions">
    <h3>Settings and automation</h3>
    {sel.completedAt?<form method="post" action="/admin/batches/action" className="formpanel"><input type="hidden" name="op" value="reopen"/><input type="hidden" name="slug" value={sel.slug}/><input type="hidden" name="batch" value={sel.batch}/>
     <p className="mutedbox">This batch is completed and locked. Settings and course edits are blocked. Attendance, marks and certificates can still be corrected (each change is logged).</p>
     <label>Reason to reopen<input name="reason" maxLength={200} required/></label><button className="btn secondary" type="submit">Reopen for corrections</button></form>
    :<><form method="post" action="/admin/batches/action" className="formpanel"><input type="hidden" name="op" value="settings"/><input type="hidden" name="slug" value={sel.slug}/><input type="hidden" name="batch" value={sel.batch}/>
     <label>Admission opens by itself at (IST)<input type="datetime-local" name="opensAt" defaultValue={local(sel.opensAt)}/></label>
     <label>Minimum students to run (blank = none)<input name="minStudents" inputMode="numeric" defaultValue={sel.minStudents??""}/></label>
     <label>Attendance needed for the certificate, percent (blank = no rule)<input name="attendanceMin" inputMode="numeric" defaultValue={sel.attendanceMin??""}/></label>
     <label className="bm-check"><input type="checkbox" name="autoClose" value="1" defaultChecked={sel.autoClose}/> Close admission by itself when the batch starts</label>
     <label className="bm-check"><input type="checkbox" name="autoComplete" value="1" defaultChecked={sel.autoComplete}/> Mark completed by itself 24 hours after the last class</label>
     <button className="btn primary" type="submit">Save settings</button></form>
     <form method="post" action="/admin/batches/action" className="formpanel"><input type="hidden" name="op" value="complete"/><input type="hidden" name="slug" value={sel.slug}/><input type="hidden" name="batch" value={sel.batch}/>
      <p>When classes, tests and results are done, mark the batch completed. Admission closes and settings lock. It moves to Archived 90 days later.</p><button className="btn secondary" type="submit">Mark batch completed</button></form></>}
    <h3>Seat and student actions</h3>
    <form method="post" action="/admin/batches/action" className="formpanel"><input type="hidden" name="op" value="waitlist"/><input type="hidden" name="slug" value={sel.slug}/><input type="hidden" name="batch" value={sel.batch}/>
     <p>Offer free seats to the first people on the waitlist. An offer lasts {WAITLIST_OFFER_HOURS} hours, then it goes to the next person.</p><button className="btn secondary" type="submit">Offer seats to next in line</button></form>
    <form method="post" action="/admin/batches/action" className="formpanel"><input type="hidden" name="op" value="pass"/><input type="hidden" name="slug" value={sel.slug}/><input type="hidden" name="batch" value={sel.batch}/>
     <p>Late admission: one named student can apply after the deadline (or into a full batch, if you tick the box). The link works once and expires in {LATE_PASS_HOURS} hours.</p>
     <label>Student email<input type="email" name="email" required maxLength={160}/></label>
     <label className="bm-check"><input type="checkbox" name="seat" value="1"/> Also allow when the seat limit is full</label><button className="btn secondary" type="submit">Create and email pass</button></form>
    <form method="post" action="/admin/batches/action" className="formpanel"><input type="hidden" name="op" value="transfer"/><input type="hidden" name="slug" value={sel.slug}/><input type="hidden" name="batch" value={sel.batch}/>
     <p>Move one application to another batch of this course.</p>
     <label>Application reference<input name="application" required maxLength={40} placeholder="SCS-…"/></label><label>Target batch ID<input name="target" required maxLength={30}/></label><label>Reason<input name="reason" required maxLength={200}/></label>
     <button className="btn secondary" type="submit">Move application</button></form>
    <h3>Start the next round from this batch</h3>
    <form method="post" action="/admin/batches/action" className="formpanel"><input type="hidden" name="op" value="clone"/><input type="hidden" name="slug" value={sel.slug}/><input type="hidden" name="batch" value={sel.batch}/>
     <p>Creates the next batch with the same mode, fee, form questions, seat limit and instructor. Close applications of this batch first. Both dates below are needed.</p>
     <label>Applications open on (IST, blank = open right away)<input type="datetime-local" name="opensAt"/></label>
     <label>New class start (IST, optional)<input type="datetime-local" name="start"/></label><label>Applications close on (IST)<input type="datetime-local" name="closesAt" required/></label><label>Seat limit (blank = same)<input name="limit" inputMode="numeric"/></label>
     <button className="btn primary" type="submit">Start next round</button></form>
    </div>
   </section>}
   <section className="panel bo-card s3a-card" aria-labelledby="bm-act"><div className="s3a-card-head"><h2 id="bm-act">Recent batch activity</h2></div>
    {activity.length?<ul className="bm-feed log">{activity.map((a,i)=><li key={i}><span className="dot" aria-hidden="true"/><span>{a.action}<small>{a.target} · {a.actor} · {when(a.created_at)}</small></span></li>)}</ul>:<p className="bm-empty">Nothing yet.</p>}</section>
  </div></Frame>;
}
