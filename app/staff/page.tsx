import {dayList,daysFromDetails} from "@/lib/course-days";
import {AcademicLink} from "@/app/academic-link";
import "@/app/admin/admin-people-restyle.css";
import "@/app/s3-faculty-staff.css";
import {redirect} from "next/navigation";
import {portalLoginPath} from "@/app/site-auth";
import {headers} from "next/headers";
import {Frame} from "@/app/ui";
import {PortalAccessDenied,PortalAccount,PortalNotice} from "@/app/portal-ui";
import {SupportPanel} from "@/app/admin/staff-panel";
import {FinanceWorkspace} from "@/app/admin/finance-workspace";
import type {FinanceParams} from "@/lib/finance";
import {batchReports,learningFor,priceText} from "@/lib/admin-controls";
import {hasClassAccess} from "@/lib/class-sessions";
import {CRASH_SLUG} from "@/lib/courses";
import {db,getCourses} from "@/lib/enrollment";
import {flagEnabled,readFlags} from "@/lib/feature-flags";
import {listHandoverNotes} from "@/lib/staff-handover";
import {listApplications,reviewLabels,REVIEW_STATES} from "@/lib/form-workflows";
import {requestIdentity} from "@/lib/portals";
import {staffRole,type StaffRole} from "@/lib/staff";
export const dynamic="force-dynamic";
export const metadata={title:"Staff Portal",robots:{index:false,follow:false}};
export default async function Staff({searchParams}:{searchParams:Promise<FinanceParams&{q?:string;message?:string;financeMessage?:string;handover?:string}>}){
 const h=await headers(),user=requestIdentity(h);
 if(!user)redirect(portalLoginPath("/staff"));
 const [role,p,handoverOn,proctoringOn,todayOn]=await Promise.all([staffRole(h),searchParams,flagEnabled(db(),"staff_handover"),flagEnabled(db(),"proctoring_review"),flagEnabled(db(),"staff_today")]);
 if(!role){
  const disabledRole=await db().prepare("SELECT role FROM admin_staff WHERE email=? AND active=0").bind(user.email).first<StaffRole>("role");
  return <PortalAccessDenied role="Staff" path="/staff" email={user.email}><p>{disabledRole?`Your staff access (${disabledRole}) is currently disabled. Ask the administrator to re-enable it or open the `:"Ask the administrator for a staff role or open the "}<a className="textlink" href="/admin">Owner Admin Portal</a>.</p></PortalAccessDenied>;
 }
 const [courses,flags,latestHandover]=await Promise.all([getCourses(),readFlags(db()),handoverOn?listHandoverNotes(1):Promise.resolve([])]);
 const handoverSection=handoverOn?<section className="panel formpanel" aria-labelledby="staff-handover-h">
  <h2 id="staff-handover-h">Handover note for the next shift</h2>
  <p>{latestHandover[0]?<>Last shift ({latestHandover[0].shift_label}): {latestHandover[0].note}</>:"Write what is half done and who you are waiting on."}</p>
  <form className="formpanel" method="post" action="/staff/handover/save">
   <input type="hidden" name="returnTo" value="/staff"/>
   <label>Note for next shift<textarea name="note" rows={2} required minLength={3} maxLength={1000}/></label>
   <div className="actions"><button className="btn secondary">Save handover note</button><a className="textlink" href="/staff/handover">Read last shift&apos;s handover</a></div>
  </form>
 </section>:null;
 if(role==="finance")return <Frame portalHeader={{role:"Staff",path:"/staff",signedIn:true}}><section className="wrap portal k-fs-staff-shell"><header className="admin-hero">
  <div><p className="admin-kicker">Staff Portal</p><h1>Finance</h1><div className="k-fs-staff-role-row"><span className="k-fs-chip"><span className="k-fs-dot" aria-hidden="true"/>Finance desk</span></div></div><PortalAccount email={user.email} path="/staff"/>
 </header>
 {flags.reports_insights&&<div className="k-fs-tool-bar"><a className="btn secondary" href="/staff/reports">Reports and insights</a></div>}
 {handoverSection}<FinanceWorkspace courses={courses} params={p} admin={false}/></section></Frame>;
 const courseMap=new Map(courses.map(c=>[c.slug,c.title]));
 const q=typeof p.q==="string"?p.q.slice(0,120):"";
 const rows=role==="reports"?[]:(await listApplications("",1,{q,...(role==="academic"?{review:"accepted"}:{})})).rows;
 const reports=role==="reports"?await batchReports():[];
 const learning=role==="academic"?await learningFor(rows.map(r=>r.id)):[];
 const notice=p.message?(p.message==="saved"?"Change saved.":"Nothing saved. Check that the student is eligible and all fields are valid."):handoverOn&&p.handover?(p.handover==="saved"?"Handover note saved.":"Handover note must be at least 3 characters."):undefined;
 const awaitingCount=rows.filter(r=>r.review_state==="submitted"||r.review_state==="under_review").length;
 const acceptedCount=rows.filter(r=>r.review_state==="accepted").length;
 const accessCount=rows.filter(r=>hasClassAccess(r)).length;
 const recordedCount=learning.filter(l=>l.result&&l.result!=="pending").length;
 const certCount=learning.filter(l=>Boolean(l.certificate_id)).length;
 const stats:[string,string|number,string,"ok"|"warn"|""][]=role==="reports"
  ?[["Batches tracked",reports.length,"With submitted applications",""],["Applications",reports.reduce((n,r)=>n+r.applications,0),"Total across batches",""],["Enrolled",reports.reduce((n,r)=>n+r.enrolled,0),"Active seats","ok"],["Verified fees",priceText(reports.reduce((n,r)=>n+r.verified,0)),"Confirmed receipts","ok"]]
  :role==="academic"
  ?[["Accepted records",rows.length,q?"Matching search":"Up to 50 shown",""],["Class access active",accessCount,"Eligible for attendance","ok"],["Results recorded",recordedCount,"Passed or not passed",""],["Certificates issued",certCount,"Completed records","ok"]]
  :[["Matching records",rows.length,q?"Filtered results":"Up to 50 shown",""],["Awaiting review",awaitingCount,"Needs admissions decision",awaitingCount>0?"warn":""],["Accepted",acceptedCount,"Approved applications","ok"],["Class access active",accessCount,"Ready to join sessions",""]];
 const showBatchOps=(role==="admissions"&&(flags.bulk_messages||flags.waitlist_notify))||(role==="academic"&&flags.bulk_messages);
 const showSupportThreads=role==="admissions"&&flags.support_threads;
 const showMail=role==="admissions"&&flags.mail_center;
 const showReportsLink=role==="reports"&&flags.reports_insights;
 return <Frame portalHeader={{role:"Staff",path:"/staff",signedIn:true}}><section className="wrap portal prose k-fs-staff-shell"><header className="admin-hero"><div><p className="admin-kicker">Short Course Studio</p><h1>Staff Portal</h1><div className="k-fs-staff-role-row"><p>Role: {role}</p><span className="k-fs-chip"><span className="k-fs-dot" aria-hidden="true"/>Today&apos;s desk</span></div></div><PortalAccount email={user.email} path="/staff"/></header>
  <PortalNotice message={notice} ok={p.message==="saved"||p.handover==="saved"}/>
  {(role==="academic"||showBatchOps||showSupportThreads||showMail||showReportsLink||proctoringOn||todayOn)&&<div className="k-fs-tool-bar">
   {todayOn&&<a className="btn secondary" href="/staff/today">Today</a>}
   {role==="academic"&&<AcademicLink kind="staff"/>}
   {role==="academic"&&proctoringOn&&<a className="btn secondary" href="/staff/proctoring">Proctoring flags queue</a>}
   {showSupportThreads&&<a className="btn secondary" href="/staff/support-threads">Support threads</a>}
   {showMail&&<a className="btn secondary" href="/staff/mail">Mail students</a>}
   {showBatchOps&&<a className="btn secondary" href="/staff/batch-ops">Batch operations</a>}
   {showReportsLink&&<a className="btn secondary" href="/staff/reports">Reports and insights</a>}
  </div>}
  {handoverSection}
  <ul className="k-fs-stat-grid" aria-label="Staff queue summary">
   {stats.map(([label,value,hint,tone])=><li key={label} className="k-fs-stat-card"><span className="k-fs-stat-label">{label}</span><strong className="k-fs-stat-value">{value}</strong><span className={"k-fs-stat-hint"+(tone?" "+tone:"")}>{hint}</span></li>)}
  </ul>
  {role==="reports"?(reports.length?<section className="k-fs-queue-card" aria-label="Batch reports"><div className="k-fs-queue-head"><h2>Batch reports</h2><p>{reports.length} {reports.length===1?"batch":"batches"} with activity</p></div><ul className="panel portal-checklist k-fs-report-list">{reports.map(r=><li key={r.slug+"/"+r.batch}><div className="k-fs-record-top"><div className="k-fs-record-title"><strong>{courseMap.get(r.slug)??r.slug} · {r.batch}</strong><span>{r.applications} applications · {r.enrolled} enrolled · {priceText(r.verified)} verified fees</span></div><div className="k-fs-record-chips"><span className="k-fs-chip mono">{r.batch}</span><span className="k-fs-chip">{r.enrolled} enrolled</span></div></div></li>)}</ul></section>:<p className="mutedbox">No batch reports yet. Totals appear once student applications are submitted.</p>):
  <><form method="get" className="panel formpanel k-fs-search-bar"><label>Find applicant<input name="q" defaultValue={q} maxLength={120} placeholder="Name, email, college or reference ID"/></label><div className="actions"><button className="btn secondary">Search</button>{q&&<a className="textlink" href="/staff">Clear search</a>}</div></form>
   {rows.length?<section className="k-fs-queue-card" id="applications" aria-label="Applicant records"><div className="k-fs-queue-head"><h2>{role==="academic"?"Attendance and results":"Admissions queue"}</h2><p>Showing up to 50 matching records.</p></div>
   <ul className="panel portal-checklist k-fs-queue-list">{rows.map(r=>{const record=learning.find(item=>item.application_id===r.id);const attendance:number[]=record?JSON.parse(record.attendance):[];const eligible=hasClassAccess(r);const reviewTone=r.review_state==="accepted"?"":r.review_state==="declined"?"danger":"warn";return <li key={r.id}>
   <div className="k-fs-record-top">
    <div className="k-fs-record-title">
     <strong>{r.name} · {courseMap.get(r.slug)??r.slug} · {r.batch}</strong>
     <span className="k-fs-record-meta">{r.id} · {reviewLabels[r.review_state]??r.review_state}</span>
    </div>
    <div className="k-fs-record-chips">
     <span className={"k-fs-chip"+(reviewTone?" "+reviewTone:"")}>{reviewLabels[r.review_state]??r.review_state}</span>
     <span className={"k-fs-chip "+(eligible?"":"neutral")}>{eligible?"Access active":"Access locked"}</span>
    </div>
   </div>
   {role==="admissions"&&<form className="formpanel k-fs-inline-review" method="post" action="/forms/admin/review"><input type="hidden" name="staff" value="yes"/><input type="hidden" name="id" value={r.id}/><label>Review status<select name="review" defaultValue={r.review_state}>{REVIEW_STATES.map(s=><option value={s} key={s}>{reviewLabels[s]}</option>)}</select></label><button className="btn secondary">Update review</button></form>}
   {role==="academic"&&(eligible?<form className="formpanel k-fs-learning-form" action="/forms/admin/control/learning" method="post"><input type="hidden" name="staff" value="yes"/><input type="hidden" name="id" value={r.id}/><div className="k-fs-learning-fields"><label>Score<input type="number" min={0} max={100} name="score" defaultValue={record?.score??""}/></label><label>Result<select name="result" defaultValue={record?.result??"pending"}><option value="pending">Pending</option><option value="passed">Passed</option><option value="not_passed">Not passed</option></select></label></div><div className="k-fs-day-checks">{dayList(daysFromDetails(courses.find(x=>x.slug===r.slug)?.teachingDetails)).map(day=><label key={day} className="check"><input type="checkbox" name={"present"+day} value="yes" defaultChecked={attendance.includes(day)}/> Day {day} attended</label>)}</div>{record?.certificate_id&&<p className="mutedbox">Certificate {record.certificate_id} is issued; result stays Passed unless an administrator revokes the certificate.</p>}<button className="btn secondary">Save attendance and result</button></form>:<p className="mutedbox">Attendance and results are locked until class access is granted{r.slug===CRASH_SLUG?" and the course fee is settled":""}.</p>)}
   </li>;})}</ul></section>:<p className="mutedbox">{q?"No matching applications found. Try a different search or clear the filter.":role==="academic"?"No accepted applications to record yet.":"No student applications submitted yet."}</p>}
  </>}
  {role==="admissions"&&<SupportPanel staff/>}
 </section></Frame>;
}
