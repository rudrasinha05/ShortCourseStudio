import "../admin-money-restyle.css";
import "../reports.css";
import "@/app/swarm4-ops.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {db,isPortalAdmin} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {canViewReportsHeaders} from "@/lib/reports-access";
import {adminStatements,assignmentChoices,batchHasApplications,batchesWithApplications,cappedNote,checklist,formatRupees,funnel,funnelTotals,pageNumber,reconciliation,savedReconciliation,todayIst,validDay} from "@/lib/reports-insights";

const messages:Record<string,string>={
 "recon-saved":"Reconciliation snapshot saved.","bad-date":"Enter a valid date.",
 "statement-issued":"Statement created as a draft.","statement-exists":"That statement already exists. No new one was added.","statement-nothing":"There is no unstatemented paid amount for that batch.",
 "statement-approved":"Statement approved. The instructor can now see it.","statement-invalid":"Check the statement details and try again.",
 "checklist-saved":"Checklist saved.","checklist-invalid":"Could not save the checklist.",
};
const safe=/^[a-z0-9_.-]{1,100}$/i;

export async function ReportsView({searchParams,base}:{searchParams:Promise<{date?:string;status?:string;slug?:string;batch?:string;fpage?:string;bpage?:string;aq?:string;apage?:string}>;base:"/admin/reports"|"/staff/reports"}){
 const h=await headers(),d=db();
 const [reportsOn,payoutsOn]=await Promise.all([flagEnabled(d,"reports_insights"),flagEnabled(d,"payout_tds_statements")]);
 if(!reportsOn)notFound();
 if(!await canViewReportsHeaders(h))redirect(base==="/staff/reports"?"/login?return_to=%2Fstaff":"/admin/login");
 const admin=isPortalAdmin(h),p=await searchParams;
 const day=p.date&&validDay(p.date)?p.date:todayIst();
 const fpage=pageNumber(p.fpage),bpage=pageNumber(p.bpage),aq=(p.aq??"").slice(0,60),apage=pageNumber(p.apage);
 const [recon,saved,funnelPage,batchPage,ratingSummary,waiverMix,agg]=await Promise.all([
  reconciliation(d,day),
  savedReconciliation(d,day),
  funnel(d,fpage),
  batchesWithApplications(d,bpage),
  d.prepare("SELECT COUNT(*) AS n, ROUND(AVG(rating),1) AS avg_rating FROM course_feedback").first<{n:number;avg_rating:number|null}>(),
  d.prepare("SELECT SUM(CASE WHEN payment_state='waived' THEN 1 ELSE 0 END) AS waived_count, SUM(CASE WHEN payment_state IN ('paid','test_paid') THEN 1 ELSE 0 END) AS paid_count FROM applications").first<{waived_count:number|null;paid_count:number|null}>(),
  funnelTotals(d),
 ]);
 const rows=funnelPage.rows,batches=batchPage.rows;
 const stages=[
  {label:"Applied",count:agg.submitted,prev:null as number|null},
  {label:"Accepted",count:agg.accepted,prev:agg.submitted},
  {label:"Paid or waived",count:agg.paid_or_waived,prev:agg.accepted},
  {label:"Attended",count:agg.attended,prev:agg.paid_or_waived},
  {label:"Passed",count:agg.passed,prev:agg.attended},
  {label:"Certified",count:agg.certified,prev:agg.passed},
 ].map(s=>({...s,drop:s.prev&&s.prev>0?Math.max(0,Math.round(((s.prev-s.count)*100)/s.prev)):null}));
 const biggestDrop=stages.reduce<{label:string;drop:number}|null>((best,s)=>s.drop!==null&&(!best||s.drop>best.drop)?{label:s.label,drop:s.drop}:best,null);
 const waivedCount=waiverMix?.waived_count??0;
 const paidCount=waiverMix?.paid_count??0;
 const totalEnrolledMix=waivedCount+paidCount;
 // A batch named in the link is used even when it is not on the visible page of the batch list.
 const named=p.slug&&p.batch&&safe.test(p.slug)&&safe.test(p.batch)&&await batchHasApplications(d,p.slug,p.batch)?{slug:p.slug,batch:p.batch}:null;
 const pick=named??batches[0];
 const list=pick?await checklist(d,pick.slug,pick.batch):null;
 const [statements,choicePage]=admin&&payoutsOn?await Promise.all([adminStatements(d),assignmentChoices(d,aq,apage)]):[[],null];
 const choices=choicePage?.rows??[];
 const pageLink=(key:"fpage"|"bpage"|"apage",n:number,hash:string)=>{const q=new URLSearchParams();if(p.date)q.set("date",p.date);if(p.slug&&p.batch){q.set("slug",p.slug);q.set("batch",p.batch);}if(aq)q.set("aq",aq);for(const k of ["fpage","bpage","apage"] as const){const v=k===key?n:pageNumber(p[k]);if(v>1)q.set(k,String(v));}return base+(q.size?"?"+q:"")+hash;};
 const pager=(key:"fpage"|"bpage"|"apage",c:{page:number;pages:number},hash:string)=>c.pages>1?<p className="rp-note">Page {c.page} of {c.pages}. {c.page>1&&<a className="textlink rp-skip" href={pageLink(key,c.page-1,hash)}>Previous page</a>} {c.page<c.pages&&<a className="textlink rp-skip" href={pageLink(key,c.page+1,hash)}>Next page</a>}</p>:null;
 const t=recon.totals,status=p.status&&Object.hasOwn(messages,p.status)?messages[p.status]:"";
 return <Frame portalHeader={{role:base==="/admin/reports"?"Admin":"Staff",path:base,signedIn:true}}><div className="wrap portal rp-stack">
  <a className="textlink rp-skip" href={base==="/admin/reports"?"/admin":"/staff"}>Back</a>
  <h1>Reports and insights</h1>
  {status&&<p role="status" className="success">{status}</p>}

  <section className="panel formpanel am-card" aria-labelledby="recon-h">
   <h2 id="recon-h">Daily reconciliation</h2>
   <p className="rp-note">Online payments are dated by application date. Offline payments use the date an administrator verified them. Test payments are not counted.</p>
   <form className="rp-row" method="get" action={base}><label>Date (IST)<input type="date" name="date" defaultValue={day} required/></label><button className="btn rp-btn">Show day</button></form>
   <ul className="rp-stats">
    <li><strong>{t.captured_count}</strong><span>Online captured, Rs {formatRupees(t.captured_paise)}</span></li>
    <li><strong>{t.offline_count}</strong><span>Offline verified, Rs {formatRupees(t.offline_paise)}</span></li>
    <li><strong>{t.refund_count}</strong><span>Refunds processed, Rs {formatRupees(t.refund_paise)}</span></li>
    <li><strong>{t.mismatch_count}</strong><span>Mismatches</span></li>
   </ul>
   {t.notes&&<p className="rp-note">{t.notes}</p>}
   {saved&&<p className="rp-note">Last snapshot saved by {saved.generated_by} at {saved.generated_at.slice(0,16).replace("T"," ")} UTC.</p>}
   <div className="rp-row">
    <a className="btn rp-btn" href={base+"/reconciliation?date="+day}>Download CSV</a>
    {admin&&<form method="post" action={base+"/reconciliation"}><input type="hidden" name="date" value={day}/><button className="btn primary rp-btn">Save snapshot</button></form>}
   </div>
  </section>

  <section className="panel formpanel am-card" aria-labelledby="insights-dropoff-h">
   <h2 id="insights-dropoff-h">Where people drop off</h2>
   <div className="s4-split">
    <div className="tablewrap">
     <table className="rp-table">
      <caption className="rp-note">Overall funnel across all courses and batches</caption>
      <thead><tr><th scope="col">Stage</th><th scope="col" className="num">People</th><th scope="col" className="num">Drop-off</th></tr></thead>
      <tbody>{stages.map(s=><tr key={s.label}><td>{s.label}</td><td className="num">{s.count}</td><td className="num">{s.drop===null?"—":`${s.drop}%`}</td></tr>)}</tbody>
     </table>
    </div>
    <aside className="s4-wrap">
     <div className="panel formpanel">
      <h3>Seats and ratings</h3>
      <dl className="s4-dl">
       <dt>Waived vs paid</dt><dd>{totalEnrolledMix>0?`${Math.round((waivedCount*100)/totalEnrolledMix)}% : ${Math.round((paidCount*100)/totalEnrolledMix)}%`:"—"}</dd>
       <dt>Course rating</dt><dd>{ratingSummary?.avg_rating!=null?`${ratingSummary.avg_rating} / 5 (${ratingSummary.n})`:"No ratings yet"}</dd>
       <dt>Total applied</dt><dd>{agg.submitted}</dd>
       <dt>Total certified</dt><dd>{agg.certified}</dd>
      </dl>
     </div>
     {biggestDrop&&biggestDrop.drop>0&&<div className="s4-callout">Biggest drop: before {biggestDrop.label.toLowerCase()} ({biggestDrop.drop}%).</div>}
    </aside>
   </div>
  </section>

  <section className="panel formpanel am-card" aria-labelledby="funnel-h">
   <h2 id="funnel-h">Funnel by course and batch</h2>
   <p className="rp-note">Counts come from applications, payments and learning records.</p>
   {cappedNote(funnelPage,"batches")&&<p role="status" className="rp-note" data-testid="funnel-capped">{cappedNote(funnelPage,"batches")} The totals in the funnel above include every batch.</p>}
   {pager("fpage",funnelPage,"#funnel-h")}
   <div className="tablewrap"><table className="rp-table"><caption className="rp-note">Applicants at each step</caption><thead><tr><th scope="col">Course</th><th scope="col">Batch</th><th scope="col" className="num">Applied</th><th scope="col" className="num">Accepted</th><th scope="col" className="num">Paid or waived</th><th scope="col" className="num">Attended</th><th scope="col" className="num">Passed</th><th scope="col" className="num">Certified</th></tr></thead>
    <tbody>{rows.length?rows.map(r=><tr key={r.slug+"/"+r.batch}><td>{r.slug}</td><td>{r.batch}</td><td className="num">{r.submitted}</td><td className="num">{r.accepted}</td><td className="num">{r.paid_or_waived}</td><td className="num">{r.attended}</td><td className="num">{r.passed}</td><td className="num">{r.certified}</td></tr>):<tr><td colSpan={8}>No applications yet.</td></tr>}</tbody></table></div>
  </section>

  <section id="checklist" className="panel formpanel am-card" aria-labelledby="check-h">
   <h2 id="check-h">Batch completion checklist</h2>
   {pick&&list?<>
    {cappedNote(batchPage,"batches")&&<p role="status" className="rp-note" data-testid="batches-capped">{cappedNote(batchPage,"batches")} Use the page links to see the others.</p>}
    {pager("bpage",batchPage,"#checklist")}
    <ul className="rp-note">{batches.map(b=><li key={b.slug+"/"+b.batch}><a className="textlink rp-skip" href={base+"?slug="+encodeURIComponent(b.slug)+"&batch="+encodeURIComponent(b.batch)+"#checklist"}>{b.slug} / {b.batch}</a></li>)}</ul>
    <p>{pick.slug} / {pick.batch}: {list.complete?<strong className="rp-done">Complete</strong>:<strong className="rp-open">Not complete</strong>}</p>
    <div className="tablewrap"><table className="rp-table"><caption className="rp-note">Checklist items</caption><thead><tr><th scope="col">Item</th><th scope="col">Status</th><th scope="col">Detail</th>{admin&&<th scope="col">Sign off</th>}</tr></thead><tbody>
     {list.items.map(i=><tr key={i.key}><td>{i.label}</td><td>{i.done?<span className="rp-done">Done{i.signed&&!i.computed?" (signed off)":""}</span>:<span className="rp-open">Open</span>}</td><td>{i.detail}</td>
      {admin&&<td><form method="post" action={base+"/checklist"}><input type="hidden" name="slug" value={pick.slug}/><input type="hidden" name="batch" value={pick.batch}/><input type="hidden" name="key" value={i.key}/><input type="hidden" name="sign" value={i.signed?"off":"on"}/><button className="btn rp-btn">{i.signed?"Clear sign-off":"Sign off"}</button></form></td>}</tr>)}
    </tbody></table></div></>:<p>No batches yet.</p>}
  </section>

  {admin&&payoutsOn&&<section id="statements" className="panel formpanel am-card" aria-labelledby="stmt-h">
   <h2 id="stmt-h">Instructor payout statements</h2>
   <p className="rp-note">Gross is the paid amount not yet on a statement. TDS defaults to 10%. Bank details are never shown here.</p>
   <form className="rp-row" method="get" action={base}><label>Find assignment<input type="search" name="aq" defaultValue={aq} maxLength={60} placeholder="Instructor, course or batch"/></label><button className="btn rp-btn">Filter</button></form>
   {choicePage&&cappedNote(choicePage,"assignments")&&<p role="status" className="rp-note" data-testid="assignments-capped">{cappedNote(choicePage,"assignments")} Filter by name, course or batch, or use the page links.</p>}
   {choicePage&&pager("apage",choicePage,"#statements")}
   <form className="rp-row" method="post" action={base+"/statements"}><input type="hidden" name="intent" value="issue"/>
    <label>Batch and instructor<select name="assignment" required aria-label="Batch and instructor" defaultValue="">{choices.length?null:<option value="">No assignments</option>}{choices.map(c=><option key={c.faculty_id+c.slug+c.batch} value={c.faculty_id+"|"+c.slug+"|"+c.batch}>{c.faculty_name}, {c.slug} / {c.batch}, paid Rs {formatRupees(c.paid)}</option>)}</select></label>
    <label>TDS percent<input name="tds_percent" inputMode="decimal" defaultValue="10" pattern="\d{1,2}(\.\d{1,2})?"/></label>
    <button className="btn primary rp-btn">Create draft statement</button></form>
   <div className="tablewrap"><table className="rp-table"><caption className="rp-note">Statements</caption><thead><tr><th scope="col">Reference</th><th scope="col">Instructor</th><th scope="col">Batch</th><th scope="col" className="num">Gross</th><th scope="col" className="num">TDS</th><th scope="col" className="num">Net</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead><tbody>
    {statements.length?statements.map(s=><tr key={s.id}><td>{s.reference}</td><td>{s.faculty_name}</td><td>{s.slug} / {s.batch}</td><td className="num">{formatRupees(s.gross_paise)}</td><td className="num">{formatRupees(s.tds_paise)} ({(s.tds_bps/100).toFixed(2)}%)</td><td className="num">{formatRupees(s.net_paise)}</td><td>{s.status}</td>
     <td>{s.status==="draft"?<form method="post" action={base+"/statements"}><input type="hidden" name="intent" value="approve"/><input type="hidden" name="id" value={s.id}/><button className="btn rp-btn">Approve</button></form>:null}</td></tr>):<tr><td colSpan={8}>No statements yet.</td></tr>}
   </tbody></table></div>
  </section>}
 </div></Frame>;
}
