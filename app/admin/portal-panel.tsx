import {facultyLinkFields,getDirectoryFacultyLinks} from "@/lib/faculty-links";
import {FacultyPortrait} from "@/app/faculty-portrait";
import {AdminFacultyPhotoEditor} from "./faculty-photo-editor";
import {facultyPhotoKey} from "@/lib/faculty-photo";
import {cfg} from "@/lib/enrollment";
import {CatalogueReviewFields} from "@/app/faculty/submission-fields";
import {ProposalAttachments} from "@/app/faculty/proposal-attachments";
import "./s3-admin.css";
import {ChevronDown} from "lucide-react";
import {adminTarget} from "@/lib/admin-navigation";
import {adminDashboard,money,pdfProposal,proposalSlug} from "@/lib/portals";
import {getCourses} from "@/lib/enrollment";
import {cDayNumber} from "@/lib/courses";
import {ListFilter} from "./list-filter";


export const facultyMessages:Record<string,string>={"faculty-added":"Faculty account added.","duplicate-email":"A faculty profile already exists for that email.","faculty-updated":"Faculty access updated.","assignment-saved":"Batch assignment and income saved.","assignment-invalid":"Could not save. Check the active faculty member, current batch, and amounts. A batch with income or completed classes cannot be reassigned.","proposal-reviewed":"Course proposal reviewed.","account-verified":"Faculty account verified. They can now sign in to the Faculty Portal.","account-removed":"Unverified faculty sign-up removed.",invalid:"The change could not be saved. Check the details and try again."};
const proposalStatusLabels:Record<string,string>={submitted:"Submitted",revision_requested:"Revision requested",approved:"Approved",declined:"Declined"};
type Course=Awaited<ReturnType<typeof getCourses>>[number];
const initials=(name:string)=>name.replace(/^(dr|prof|mr|mrs|ms)\.?\s+/i,"").split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0].toUpperCase()).join("")||"F";
function Stat({label,value,tone}:{label:string;value:string|number;tone?:"warn"}){return <div className={"admin-stat"+(tone?" "+tone:"")}><strong>{value}</strong><span>{label}</span></div>}

export async function AdminPortalPanel({courses,selected,view}:{courses:Course[];selected:Course;view:"directory"|"proposals"|"assignments"}){
 const {faculty,assignments,proposals,progress}=await adminDashboard();
 const directoryLinks=view==="directory"?await getDirectoryFacultyLinks():new Map();
 const byFaculty=new Map(faculty.map(f=>[f.id,f]));
 const uploadedPhotos=new Map(view==="directory"?await Promise.all(faculty.map(async f=>[f.id,await cfg.BUCKET?.head(facultyPhotoKey(f.id))] as const)):[]);
 const current=assignments.find(a=>a.slug===selected.slug&&a.batch===selected.batch);
 const active=faculty.filter(f=>f.active);
 const totals=assignments.reduce((t,a)=>({earned:t.earned+a.earned,paid:t.paid+a.paid,pending:t.pending+Math.max(0,a.earned-a.paid)}),{earned:0,paid:0,pending:0});
 return <>
  {view==="directory"&&<section className="portal-section" id="faculty-directory">
   <div className="s3a-section-head">
    <div><h2>Faculty directory</h2><p>Faculty members with assigned teaching profiles.</p></div>
    <div className="actions" id="add-faculty"><a className="btn secondary" href={adminTarget("permissions-dashboard",{permissionAssign:"faculty"})}>Add or manage faculty access</a></div>
   </div>
   <div className="admin-stats">
    <Stat label="Faculty" value={faculty.length}/><Stat label="Active" value={active.length}/><Stat label="Inactive" value={faculty.length-active.length}/><Stat label="Assigned batches" value={assignments.length}/><Stat label="Earned" value={money(totals.earned)}/><Stat label="Pending payout" value={money(totals.pending)} tone={totals.pending>0?"warn":undefined}/>
   </div>
   {!faculty.length&&<p className="mutedbox">No faculty profiles have been assigned yet.</p>}
   {faculty.length>0&&<ListFilter target="faculty-list" noun="faculty" statuses={["active","inactive"]}/>}
   {faculty.length>0&&<ul className="admin-faculty-list" id="faculty-list">{faculty.map(f=>{
    const profileLinks=directoryLinks.get(f.id);
    const batches=assignments.filter(a=>a.faculty_id===f.id);
    const earned=batches.reduce((n,a)=>n+a.earned,0),paid=batches.reduce((n,a)=>n+a.paid,0);
    return <li key={f.id} id={"faculty-"+f.id} data-status={f.active?"active":"inactive"} data-q={[f.name,f.email,f.department,f.designation,f.qualification].join(" ").toLowerCase()} className="admin-faculty-card">
     <div className="admin-faculty-head"><span className="admin-avatar" aria-hidden="true"><FacultyPortrait facultyId={f.id} fallback={initials(f.name)} admin uploaded={!!uploadedPhotos.get(f.id)} photoVersion={uploadedPhotos.get(f.id)?.etag}/></span><div><strong>{f.name}</strong><span>{f.designation} · {f.department}{f.qualification?" · "+f.qualification:""}</span><a className="textlink" href={"mailto:"+f.email}>{f.email}</a></div><span className={"badge "+(f.active?"open":"closed")}><i/>{f.active?"Active":"Inactive"}</span></div>
     {f.bio&&<p className="admin-bio">{f.bio}</p>}
     <div className="admin-faculty-money"><span>{batches.length} assigned batch{batches.length===1?"":"es"}</span><span>{money(earned)} earned</span><span>{money(paid)} paid</span>{earned>paid&&<span className="admin-pending">{money(earned-paid)} pending</span>}<a className="textlink" href={adminTarget("permissions-dashboard",{permissionQ:f.email,permissionPortal:"faculty"})}>Manage access</a></div>
     {batches.length>0&&<details className="portal-details"><summary>Assigned batches ({batches.length})<ChevronDown size={16} aria-hidden="true"/></summary><ul className="admin-batch-list">{batches.map(a=><li key={a.slug+"/"+a.batch}><strong>{courses.find(c=>c.slug===a.slug)?.title??a.slug} · {a.batch}</strong><span>{money(a.earned)} earned · {money(a.paid)} paid</span></li>)}</ul></details>}
     <details className="portal-details"><summary>Edit faculty profile<ChevronDown size={16} aria-hidden="true"/></summary><AdminFacultyPhotoEditor facultyId={f.id} name={f.name} initials={initials(f.name)} hasPhoto={!!uploadedPhotos.get(f.id)}/><form className="formpanel admin-faculty-edit" method="post" action="/forms/admin/control/faculty-profile"><input type="hidden" name="slug" value={selected.slug}/><input type="hidden" name="id" value={f.id}/>
      <input type="hidden" name="currentEmail" value={f.email}/>
      <label>Email ID<input name="email" type="email" required maxLength={160} autoComplete="off" defaultValue={f.email}/><small className="admin-field-hint">Faculty access follows this email. The faculty member must sign in with a verified account for the new address.</small></label>
      <label className="check"><input name="confirmEmailChange" type="checkbox" value="yes"/> I confirm the new email belongs to this faculty member.</label>
      <div className="admin-faculty-fields"><label>Name<input name="name" required maxLength={100} defaultValue={f.name}/></label><label>Department<input name="department" required maxLength={100} defaultValue={f.department}/></label><label>Designation<input name="designation" required maxLength={100} defaultValue={f.designation}/></label><label>Qualification<input name="qualification" maxLength={150} defaultValue={f.qualification}/></label></div><label>Short bio <span className="admin-field-hint">Optional · up to 300 characters.</span><textarea name="bio" rows={3} maxLength={300} defaultValue={f.bio}/></label><fieldset className="admin-fieldset">
       <legend>Public profile links</legend>
       <p className="admin-field-hint">Optional. Saved links appear on this faculty member’s public instructor page. Clear a field to remove its link.</p>
       <div className="admin-faculty-fields">
        {facultyLinkFields.map(({name,label,placeholder})=><label key={name}>{label}<input name={name} type="text" inputMode="url" maxLength={1000} defaultValue={profileLinks?.[name]} placeholder={placeholder}/></label>)}
       </div>
      </fieldset><button className="btn secondary">Save faculty profile</button></form></details>
    </li>;
   })}</ul>}
  </section>}
  {view==="proposals"&&<section className="portal-section" id="faculty-proposals">
   <div className="s3a-section-head">
    <div><h2>Faculty course proposals</h2><p>Approving adds the course to the catalogue as “Batch announcement soon.” Open applications separately in course management.</p></div>
    <a className="btn secondary" href="/admin/add-course">Add course from form</a><span className="s3a-badge s3a-badge--muted">{proposals.length} proposal{proposals.length===1?"":"s"}</span>
   </div>
   {proposals.length?<div className="grid">{proposals.map(p=>{
    const statusCls=p.status==="approved"?"s3a-badge":p.status==="declined"?"s3a-badge s3a-badge--danger":"s3a-badge s3a-badge--warn";
    return <article className="panel portal-panel s3a-card" key={p.id}>
    <div className="s3a-card-head"><h3>{p.title}</h3><span className={statusCls}>{proposalStatusLabels[p.status]??p.status}</span></div>
    <p>{byFaculty.get(p.faculty_id)?.name??"Faculty"} · {p.track} · {p.format} · {proposalStatusLabels[p.status]??p.status}</p>
    {p.revision_note&&<p className="mutedbox s3a-callout s3a-callout--warn"><strong>Revision note:</strong> {p.revision_note}</p>}
    <details className="portal-details"><summary>Review syllabus</summary><p>{p.summary}</p><p><strong>Outcome</strong> {p.outcome}</p><p><strong>Level</strong> {p.level} · <strong>Tools</strong> {p.tools}</p><ol>{(JSON.parse(p.days) as [string,string][]).map(([topic,lab],i)=><li key={i}>{topic} — {lab}</li>)}</ol>
     {p.syllabus_url&&<a className="textlink" href={p.syllabus_url} target="_blank" rel="noopener noreferrer">Open submitted document</a>}<ProposalAttachments id={p.id}/>
    </details>
    {p.status==="submitted"&&<form className="formpanel" method="post" action="/forms/admin/proposal"><input type="hidden" name="slug" value={selected.slug}/><input type="hidden" name="id" value={p.id}/>{pdfProposal(p)&&<CatalogueReviewFields/>}<fieldset className="admin-fieldset"><legend>Approved teaching details</legend><p>Faculty profile: {byFaculty.get(p.faculty_id)?.name??"Faculty"}</p><label>Approved qualification<input name="qualification" maxLength={150} defaultValue={byFaculty.get(p.faculty_id)?.qualification??""} required={pdfProposal(p)}/></label><div className="portal-fields"><label>Total hours<input name="hours" type="number" min="0.25" max="500" step="0.25" required/></label>{pdfProposal(p)?<label>Number of lectures (class days)<input name="lectureCount" type="number" min="1" max="60" required/></label>:<label>Number of lectures (class days)<input name="lectureCount" type="number" value={(JSON.parse(p.days) as unknown[]).length} readOnly/></label>}</div></fieldset><div className="actions"><button className="btn primary" name="decision" value="approved">Approve course</button><button className="btn secondary" name="decision" value="declined" formNoValidate>Decline</button></div></form>}
    {p.status==="submitted"&&<form className="formpanel" method="post" action="/forms/admin/control/proposal-revision"><input type="hidden" name="slug" value={selected.slug}/><input type="hidden" name="id" value={p.id}/><label>Changes requested<textarea name="note" minLength={3} maxLength={1000} required/></label><button className="btn secondary">Request revision</button></form>}
    {p.status==="approved"&&<a className="textlink" href={adminTarget("course-management",{course:proposalSlug(p.id),view:"syllabus"})}>Manage this course</a>}
   </article>;})}</div>:<p className="mutedbox">No course proposals yet.</p>}
  </section>}
  {view==="assignments"&&<section className="portal-section" id="assignments">
   <div className="s3a-section-head">
    <div><h2>Batch assignments and faculty income</h2><p>Record the earned and paid amounts in rupees. This does not initiate a payout.</p></div>
    <span className="s3a-badge s3a-badge--muted">{assignments.length} assigned</span>
   </div>

   {active.length>0&&!cDayNumber(selected.slug)?<form className="panel formpanel s3a-card" method="post" action="/forms/admin/assignment">
    <h3>{selected.title} · {selected.batch}</h3><input type="hidden" name="slug" value={selected.slug}/><input type="hidden" name="batch" value={selected.batch}/>
    <label>Assigned faculty<select name="faculty" required defaultValue={current?.faculty_id??""}><option value="" disabled>Choose faculty</option>{active.map(f=><option key={f.id} value={f.id}>{f.name} ({f.email})</option>)}</select><small className="admin-field-hint">Once income or completed classes are recorded, the batch stays locked to that faculty member.</small></label>
    <div className="portal-fields"><label>Earned (₹)<input type="number" name="earned" min={0} max={99999999.99} step=".01" required defaultValue={(current?.earned??0)/100}/></label><label>Paid (₹)<input type="number" name="paid" min={0} max={99999999.99} step=".01" required defaultValue={(current?.paid??0)/100}/></label></div><button className="btn primary">Save assignment and income</button>
   </form>:<p className="mutedbox">{cDayNumber(selected.slug)?"Select the full five-day C Programming course (not an individual day plan) to assign faculty and record income.":"No active faculty profiles are available. Add or activate a faculty member under Permissions first."}</p>}
   {assignments.length>0?<><div className="admin-stats"><Stat label="Batches assigned" value={assignments.length}/><Stat label="Earned" value={money(totals.earned)}/><Stat label="Paid" value={money(totals.paid)}/><Stat label="Pending payout" value={money(totals.pending)} tone={totals.pending>0?"warn":undefined}/></div>
   <ul className="panel portal-checklist admin-assign-list">{assignments.map(a=>{
    const done=progress.filter(p=>p.slug===a.slug&&p.batch===a.batch).length;
    const owed=a.earned-a.paid;
    return <li key={a.slug+"/"+a.batch}><strong>{courses.find(c=>c.slug===a.slug)?.title??a.slug} · {a.batch}</strong><span>{byFaculty.get(a.faculty_id)?.name??"Faculty"} · {done*20}% complete · {5-done} classes remaining</span><div className="admin-progress" role="img" aria-label={done*20+"% of classes complete"}><i style={{width:done*20+"%"}}/></div><span>{money(a.earned)} earned · {money(a.paid)} paid{owed>0&&<b className="admin-pending"> · {money(owed)} pending</b>}{owed<0&&<b className="admin-pending"> · paid {money(-owed)} above earned</b>}</span></li>;
   })}</ul></>:<p className="mutedbox">No batch assignments recorded yet.</p>}
  </section>}
 </>;
}
