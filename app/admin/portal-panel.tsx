import {adminTarget} from "@/lib/admin-navigation";
import {adminDashboard,money,pendingFacultyRegistrations,proposalSlug} from "@/lib/portals";
import {getCourses} from "@/lib/enrollment";
import {cDayNumber} from "@/lib/courses";


export const facultyMessages:Record<string,string>={"faculty-form-required":"The faculty member must sign in and submit their profile before you can approve access.","faculty-approved":"Faculty approved. Teaching access is now enabled.","faculty-approval-unavailable":"Could not approve. Review the latest submitted profile. It may have changed, be incomplete, or already be approved.","faculty-updated":"Faculty access updated.","assignment-saved":"Batch assignment and income saved.","assignment-invalid":"Could not save. Check the active faculty member, current batch, and amounts. A batch with income or completed classes cannot be reassigned.","proposal-reviewed":"Course proposal reviewed.",invalid:"The change could not be saved. Check the details and try again."};
type Course=Awaited<ReturnType<typeof getCourses>>[number];

export async function AdminPortalPanel({courses,selected,view}:{courses:Course[];selected:Course;view:"directory"|"proposals"|"assignments"}){
 const [{faculty,assignments,proposals,progress},pending]=await Promise.all([adminDashboard(),view==="directory"?pendingFacultyRegistrations():[]]);
 const byFaculty=new Map(faculty.map(f=>[f.id,f]));
 const current=assignments.find(a=>a.slug===selected.slug&&a.batch===selected.batch);
 const active=faculty.filter(f=>f.active);
 return <>
  {view==="directory"&&<section className="portal-section" id="faculty-directory"><h2>Faculty directory</h2><p>Review new faculty submissions, update profiles and manage teaching access.</p>
   <section className="panel formpanel" aria-labelledby="pending-faculty-heading">
    <h3 id="pending-faculty-heading">Pending faculty registrations</h3><p>Faculty must submit their own profile form. You can approve an account once its email is verified and the form has been submitted.</p>
    {!pending.length?<p className="admin-field-hint">No pending registrations.</p>:<ul className="portal-checklist">{pending.map(a=>{
     const submission=a.submission;
     const name=submission?.name||[a.first_name,a.last_name].filter(Boolean).join(" ").slice(0,100)||a.username;
     return <li key={a.id}><strong>{name}</strong><span>{a.email} · {!a.verified_at?"Email not verified":submission?"Ready for review":"Awaiting faculty profile form"}</span>
      {!!a.verified_at&&submission&&<details className="portal-details"><summary>Review submitted profile</summary>
       <dl className="faculty-profile-facts faculty-submission-facts">
        <div><dt>Full name</dt><dd>{submission.name}</dd></div>
        <div><dt>Verified email</dt><dd>{a.email}</dd></div>
        <div><dt>Department</dt><dd>{submission.department}</dd></div>
        <div><dt>Designation</dt><dd>{submission.designation}</dd></div>
        <div><dt>Qualification</dt><dd>{submission.qualification}</dd></div>
        <div><dt>Short bio</dt><dd>{submission.bio}</dd></div>
       </dl>
       <form className="formpanel" method="post" action="/forms/admin/faculty-approve">
        <input type="hidden" name="id" value={a.id}/><input type="hidden" name="slug" value={selected.slug}/>
        <input type="hidden" name="revision" value={submission.revision}/>
        <button className="btn primary">Approve teaching access</button>
       </form>
      </details>}
     </li>;
    })}</ul>}
   </section>
   {faculty.length>0&&<ul className="panel portal-checklist">{faculty.map(f=>{
    const batches=assignments.filter(a=>a.faculty_id===f.id);
    return <li key={f.id}><strong>{f.name} · {f.active?"Active":"Inactive"}</strong><span>{f.email} · {f.designation} · {f.department}{f.qualification?" · "+f.qualification:""}</span>{f.bio&&<p className="admin-bio">{f.bio}</p>}<span>{batches.length} assigned batches · {money(batches.reduce((n,a)=>n+a.earned,0))} recorded earnings</span>
     <form method="post" action="/forms/admin/faculty-active"><input type="hidden" name="slug" value={selected.slug}/><input type="hidden" name="id" value={f.id}/><button className="btn secondary" name="active" value={f.active?"no":"yes"}>{f.active?"Disable faculty access":"Enable faculty access"}</button></form>
     <details className="portal-details"><summary>Edit faculty profile</summary><form className="formpanel" method="post" action="/forms/admin/control/faculty-profile"><input type="hidden" name="slug" value={selected.slug}/><input type="hidden" name="id" value={f.id}/>
      <label>Name<input name="name" required maxLength={100} defaultValue={f.name}/></label><label>Department<input name="department" required maxLength={100} defaultValue={f.department}/></label><label>Designation<input name="designation" required maxLength={100} defaultValue={f.designation}/></label><label>Qualification<input name="qualification" maxLength={150} defaultValue={f.qualification}/></label><label>Short bio <span className="admin-field-hint">Optional · up to 300 characters.</span><textarea name="bio" rows={3} maxLength={300} defaultValue={f.bio}/></label><button className="btn secondary">Save faculty profile</button></form></details>
    </li>;
   })}</ul>}
  </section>}
  {view==="proposals"&&<section className="portal-section" id="faculty-proposals"><h2>Faculty course proposals</h2><p>Approving adds the course to the catalogue as “Batch announcement soon.” Open applications separately in course management.</p>
   {proposals.length?<div className="grid">{proposals.map(p=><article className="panel portal-panel" key={p.id}><h3>{p.title}</h3><p>{byFaculty.get(p.faculty_id)?.name??"Faculty"} · {p.track} · {p.format} · {p.status}</p>
    <details className="portal-details"><summary>Review syllabus</summary><p>{p.summary}</p><p><strong>Outcome</strong> {p.outcome}</p><p><strong>Level</strong> {p.level} · <strong>Tools</strong> {p.tools}</p><ol>{(JSON.parse(p.days) as [string,string][]).map(([topic,lab],i)=><li key={i}>{topic} — {lab}</li>)}</ol>
     {p.syllabus_url&&<a className="textlink" href={p.syllabus_url} target="_blank" rel="noopener noreferrer">Open submitted document</a>}
    </details>
    {p.status==="submitted"&&<form className="actions" method="post" action="/forms/admin/proposal"><input type="hidden" name="slug" value={selected.slug}/><input type="hidden" name="id" value={p.id}/><button className="btn primary" name="decision" value="approved">Approve course</button><button className="btn secondary" name="decision" value="declined">Decline</button></form>}
    {p.status==="submitted"&&<form className="formpanel" method="post" action="/forms/admin/control/proposal-revision"><input type="hidden" name="slug" value={selected.slug}/><input type="hidden" name="id" value={p.id}/><label>Changes requested<textarea name="note" minLength={3} maxLength={1000} required/></label><button className="btn secondary">Request revision</button></form>}
    {p.status==="approved"&&<a className="textlink" href={adminTarget("course-management",{course:proposalSlug(p.id),view:"syllabus"})}>Manage this course</a>}
   </article>)}</div>:<p className="mutedbox">No course proposals yet.</p>}
  </section>}
  {view==="assignments"&&<section className="portal-section" id="assignments"><h2>Batch assignments and faculty income</h2><p>Record the earned and paid amounts in rupees. This does not initiate a payout.</p>

   {active.length>0&&!cDayNumber(selected.slug)?<form className="panel formpanel" method="post" action="/forms/admin/assignment">
    <h3>{selected.title} · {selected.batch}</h3><input type="hidden" name="slug" value={selected.slug}/><input type="hidden" name="batch" value={selected.batch}/>
    <label>Assigned faculty<select name="faculty" required defaultValue={current?.faculty_id??""}><option value="" disabled>Choose faculty</option>{active.map(f=><option key={f.id} value={f.id}>{f.name} ({f.email})</option>)}</select></label>
    <div className="portal-fields"><label>Earned (₹)<input type="number" name="earned" min={0} max={99999999.99} step=".01" required defaultValue={(current?.earned??0)/100}/></label><label>Paid (₹)<input type="number" name="paid" min={0} max={99999999.99} step=".01" required defaultValue={(current?.paid??0)/100}/></label></div><button className="btn primary">Save assignment and income</button>
   </form>:<p className="mutedbox">Add active faculty and select a full course to assign a batch.</p>}
   {assignments.length>0&&<ul className="panel portal-checklist">{assignments.map(a=>{
    const done=progress.filter(p=>p.slug===a.slug&&p.batch===a.batch).length;
    return <li key={a.slug+"/"+a.batch}><strong>{courses.find(c=>c.slug===a.slug)?.title??a.slug} · {a.batch}</strong><span>{byFaculty.get(a.faculty_id)?.name??"Faculty"} · {done*20}% complete · {5-done} classes remaining</span><span>{money(a.earned)} earned · {money(a.paid)} paid</span></li>;
   })}</ul>}
  </section>}
 </>;
}
