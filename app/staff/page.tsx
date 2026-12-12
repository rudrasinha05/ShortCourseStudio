import {AcademicLink} from "@/app/academic-link";
import "@/app/admin/admin-people-restyle.css";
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
import {flagEnabled} from "@/lib/feature-flags";
import {listHandoverNotes} from "@/lib/staff-handover";
import {listApplications,reviewLabels,REVIEW_STATES} from "@/lib/form-workflows";
import {requestIdentity} from "@/lib/portals";
import {staffRole,type StaffRole} from "@/lib/staff";
export const dynamic="force-dynamic";
export const metadata={title:"Staff Portal",robots:{index:false,follow:false}};
export default async function Staff({searchParams}:{searchParams:Promise<FinanceParams&{q?:string;message?:string;financeMessage?:string;handover?:string}>}){
 const h=await headers(),user=requestIdentity(h);
 if(!user)redirect(portalLoginPath("/staff"));
 const [role,p,handoverOn,proctoringOn]=await Promise.all([staffRole(h),searchParams,flagEnabled(db(),"staff_handover"),flagEnabled(db(),"proctoring_review")]);
 if(!role){
  const disabledRole=await db().prepare("SELECT role FROM admin_staff WHERE email=? AND active=0").bind(user.email).first<StaffRole>("role");
  return <PortalAccessDenied role="Staff" path="/staff" email={user.email}><p>{disabledRole?`Your staff access (${disabledRole}) is currently disabled. Ask the administrator to re-enable it or open the `:"Ask the administrator for a staff role or open the "}<a className="textlink" href="/admin">Owner Admin Portal</a>.</p></PortalAccessDenied>;
 }
 const [courses,latestHandover]=await Promise.all([getCourses(),handoverOn?listHandoverNotes(1):Promise.resolve([])]);
 const handoverSection=handoverOn?<section className="panel formpanel" aria-labelledby="staff-handover-h">
  <h2 id="staff-handover-h">Handover note for the next shift</h2>
  <p>{latestHandover[0]?<>Last shift ({latestHandover[0].shift_label}): {latestHandover[0].note}</>:"Write what is half done and who you are waiting on."}</p>
  <form className="formpanel" method="post" action="/staff/handover/save">
   <input type="hidden" name="returnTo" value="/staff"/>
   <label>Note for next shift<textarea name="note" rows={2} required minLength={3} maxLength={1000}/></label>
   <div className="actions"><button className="btn secondary">Save handover note</button><a className="textlink" href="/staff/handover">Read last shift&apos;s handover</a></div>
  </form>
 </section>:null;
 if(role==="finance")return <Frame portalHeader={{role:"Staff",path:"/staff",signedIn:true}}><section className="wrap portal"><header className="admin-hero">
  <div><p className="admin-kicker">Staff Portal</p><h1>Finance</h1></div><PortalAccount email={user.email} path="/staff"/>
 </header>{handoverSection}<FinanceWorkspace courses={courses} params={p} admin={false}/></section></Frame>;
 const courseMap=new Map(courses.map(c=>[c.slug,c.title]));
 const q=typeof p.q==="string"?p.q.slice(0,120):"";
 const rows=role==="reports"?[]:(await listApplications("",1,{q,...(role==="academic"?{review:"accepted"}:{})})).rows;
 const reports=role==="reports"?await batchReports():[];
 const learning=role==="academic"?await learningFor(rows.map(r=>r.id)):[];
 const notice=p.message?(p.message==="saved"?"Change saved.":"Nothing saved. Check that the student is eligible and all fields are valid."):handoverOn&&p.handover?(p.handover==="saved"?"Handover note saved.":"Handover note must be at least 3 characters."):undefined;
 return <Frame portalHeader={{role:"Staff",path:"/staff",signedIn:true}}><section className="wrap portal prose"><header className="admin-hero"><div><p className="admin-kicker">Short Course Studio</p><h1>Staff Portal</h1><p>Role: {role}</p></div><PortalAccount email={user.email} path="/staff"/></header>
  <PortalNotice message={notice} ok={p.message==="saved"||p.handover==="saved"}/>
  {role==="academic"&&<AcademicLink kind="staff"/>}
  {role==="academic"&&proctoringOn&&<p><a className="btn secondary" href="/staff/proctoring">Proctoring flags queue</a></p>}
  {handoverSection}
  {role==="reports"?(reports.length?<ul className="panel portal-checklist">{reports.map(r=><li key={r.slug+"/"+r.batch}><strong>{courseMap.get(r.slug)??r.slug} · {r.batch}</strong><span>{r.applications} applications · {r.enrolled} enrolled · {priceText(r.verified)} verified fees</span></li>)}</ul>:<p className="mutedbox">No batch reports yet. Totals appear once student applications are submitted.</p>):
  <><form method="get" className="panel formpanel"><label>Find applicant<input name="q" defaultValue={q} maxLength={120}/></label><div className="actions"><button className="btn secondary">Search</button>{q&&<a className="textlink" href="/staff">Clear search</a>}</div></form>
   {rows.length?<><p>Showing up to 50 matching records.</p>
   <ul className="panel portal-checklist">{rows.map(r=>{const record=learning.find(item=>item.application_id===r.id);const attendance:number[]=record?JSON.parse(record.attendance):[];const eligible=hasClassAccess(r);return <li key={r.id}><strong>{r.name} · {courseMap.get(r.slug)??r.slug} · {r.batch}</strong><span>{r.id} · {reviewLabels[r.review_state]??r.review_state}</span>
   {role==="admissions"&&<form className="formpanel" method="post" action="/forms/admin/review"><input type="hidden" name="staff" value="yes"/><input type="hidden" name="id" value={r.id}/><label>Review status<select name="review" defaultValue={r.review_state}>{REVIEW_STATES.map(s=><option value={s} key={s}>{reviewLabels[s]}</option>)}</select></label><button className="btn secondary">Update review</button></form>}
   {role==="academic"&&(eligible?<form className="formpanel" action="/forms/admin/control/learning" method="post"><input type="hidden" name="staff" value="yes"/><input type="hidden" name="id" value={r.id}/><label>Score<input type="number" min={0} max={100} name="score" defaultValue={record?.score??""}/></label><label>Result<select name="result" defaultValue={record?.result??"pending"}><option value="pending">Pending</option><option value="passed">Passed</option><option value="not_passed">Not passed</option></select></label>{[1,2,3,4,5].map(day=><label key={day} className="check"><input type="checkbox" name={"present"+day} value="yes" defaultChecked={attendance.includes(day)}/> Day {day} attended</label>)}{record?.certificate_id&&<p className="mutedbox">Certificate {record.certificate_id} is issued; result stays Passed unless an administrator revokes the certificate.</p>}<button className="btn secondary">Save attendance and result</button></form>:<p className="mutedbox">Attendance and results are locked until class access is granted{r.slug===CRASH_SLUG?" and the course fee is settled":""}.</p>)}
   </li>;})}</ul></>:<p className="mutedbox">{q?"No matching applications found. Try a different search or clear the filter.":role==="academic"?"No accepted applications to record yet.":"No student applications submitted yet."}</p>}
  </>}
  {role==="admissions"&&<SupportPanel staff/>}
 </section></Frame>;
}
