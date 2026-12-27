import "./s3-admin.css";
import {BatchScheduleFields} from "./batch-schedule-fields";
import {adminTarget} from "@/lib/admin-navigation";
import {Badge} from "@/app/ui";
import {CourseOverview} from "./course-overview";
import {Group,StatusTile} from "./admin-ui";

import {canApply,getCourses,getSiteControls,intakeStatus,paymentMode} from "@/lib/enrollment";
import {cDayNumber} from "@/lib/courses";
import {courseAndBatchIds} from "@/lib/ids";
import {adminDashboard,FACULTY_NOT_ASSIGNED} from "@/lib/portals";

type Course=Awaited<ReturnType<typeof getCourses>>[number];
type IdMap=Map<string,{courseId:string;batchId:string}>;
export const intakeMessages:Record<string,string>={
 "intake-saved":"Batch admissions settings saved.",
 "intake-faculty-unassigned":"Batch admissions settings saved. No faculty is assigned to this batch.",
 "intake-faculty-saved":"Batch admissions settings and faculty assignment saved.",
 "intake-faculty-blocked":"Admissions settings saved, but the faculty was not changed. A batch that already has income or completed classes cannot be reassigned, and the faculty must be active.",
 "intake-stale":"The selected batch changed. Reload the batch and try again.",
 "intake-invalid":"Could not save batch admissions settings.",
 "schedule-invalid":"Choose a valid date, time and delivery mode.",
 "site-saved":"Website-wide settings saved.",
 "site-invalid":"Check the pause setting and announcement length.",
 schedule:"Enter a schedule and delivery mode before opening the batch.",
 instructor:"Assign a faculty to this batch (or add an instructor in Website → Course banners) before opening applications."
};
export async function IntakePanel({courses,selected,ids}:{courses:Course[];selected?:Course;ids?:IdMap}){
 const [{faculty,assignments},idMap]=await Promise.all([adminDashboard(),ids??courseAndBatchIds(courses)]);
 const activeFaculty=faculty.filter(f=>f.active);
 const eligible=courses.filter(c=>!cDayNumber(c.slug)&&c.visibility==="published");
 const open=eligible.filter(canApply),managed=eligible.filter(c=>!canApply(c)),c=selected;
 const load=(slug:string)=>adminTarget("batch-editor",{course:slug});
 const labelId=(slug:string,batch:string)=>{const id=idMap.get(slug);return id?id.courseId+" · "+id.batchId+(batch!==id.batchId.toLowerCase()?" ("+batch+")":""):batch;};
 return <section id="enrollment-controls" className="portal-section">
  <div className="s3a-section-head">
   <div><h2>Open or close applications</h2><p>Load a course to set its batch start, delivery mode and application status. Existing applications stay on their original batch.</p></div>
   <span className={open.length>0?"s3a-badge":"s3a-badge s3a-badge--muted"}>{open.length} open now</span>
  </div>
  <CourseOverview courses={courses} title="Application status by course" ids={idMap}/>
  <div className="panel admin-open-batches s3a-card">
   <div className="admin-panel-line s3a-card-head"><h3>Courses open for applications</h3><span className="s3a-badge">{open.length} open</span></div>
   {open.length?<div className="student-table-wrap" role="region" aria-label="Open courses" tabIndex={0}><table aria-label="Courses open for applications"><thead><tr><th scope="col">Course &amp; batch</th><th scope="col">Batch starts</th><th scope="col">Delivery</th><th scope="col">Action</th></tr></thead><tbody>
    {open.map(course=><tr key={course.slug}><th scope="row">{course.title}<small>{labelId(course.slug,course.batch)}</small></th><td>{course.schedule}</td><td>{course.mode}</td><td><a className="textlink" href={load(course.slug)} aria-label={"Load "+course.title}>Load</a></td></tr>)}
   </tbody></table></div>:<p className="mutedbox">No courses are accepting applications right now. Load a published course below to open a batch.</p>}
  </div>
  <form className="panel formpanel admin-course-picker admin-intake-picker" method="get" action="/admin#batch-editor">
   <input type="hidden" name="section" value="courses"/><input type="hidden" name="view" value="admissions"/>
   <label>Choose a course<select name="course" required defaultValue={c?.slug??""}><option value="" disabled>Select a published course</option>
    {!!open.length&&<optgroup label="Applications open">{open.map(course=><option value={course.slug} key={course.slug}>{course.title} · {labelId(course.slug,course.batch)}</option>)}</optgroup>}
    {!!managed.length&&<optgroup label="Other published courses">{managed.map(course=><option value={course.slug} key={course.slug}>{course.title} · {labelId(course.slug,course.batch)}</option>)}</optgroup>}
   </select></label><button className="btn secondary">Load course</button>
  </form>
  {c&&<form id="batch-editor" key={c.slug+"/"+c.batch} className="panel formpanel s3a-card" method="post" action="/forms/admin/intake">
   <div className="admin-panel-line s3a-card-head"><div><h3>{c.title}</h3><p>Course ID: <code>{idMap.get(c.slug)?.courseId}</code> · Batch ID: <code>{idMap.get(c.slug)?.batchId}</code>{c.batch!==(idMap.get(c.slug)?.batchId??"").toLowerCase()&&<> ({c.batch})</>}</p></div><Badge status={intakeStatus(c)}/></div>
   <input type="hidden" name="slug" value={c.slug}/><input type="hidden" name="batch" value={c.batch}/>
   <BatchScheduleFields schedule={c.schedule} mode={c.mode}/>
   {(()=>{const current=assignments.find(x=>x.slug===c.slug&&x.batch===c.batch);return <label>Faculty for this batch<select name="faculty" defaultValue={current?.faculty_id??""}><option value="">{current?"Keep current faculty":"Assign later"}</option><option value={FACULTY_NOT_ASSIGNED}>Faculty not assigned</option>{activeFaculty.map(f=><option key={f.id} value={f.id}>{f.name} ({f.email}){current?.faculty_id===f.id?" · assigned":""}</option>)}</select><small className="admin-field-hint">{activeFaculty.length?(current?"Currently assigned: "+(faculty.find(f=>f.id===current.faculty_id)?.name??"faculty")+". A batch that already has income or completed classes cannot be reassigned.":"Choose who teaches this batch. You can also do this later under Faculty → Assignments."):"No active faculty yet. Add one under Faculty first."}</small></label>;})()}
   {c.status==="open"&&c.intakeConstraint&&<p className="notice-warn" role="status">Saved as open, but students see &quot;Applications closed&quot; because {c.intakeConstraint==="deadline"?"the application deadline has passed. Saving with status Open again clears that deadline.":"the application limit has been reached. Raise the limit in Batch rules."}</p>}
   <label>Application status<select name="status" defaultValue={c.status}><option value="soon">Not announced · no applications</option><option value="open">Announce and open applications</option><option value="closed">Close applications</option></select></label>
   <div className="actions"><button className="btn primary">Save admissions settings</button><a className="btn secondary" href={"/admin/batches?course="+c.slug+"#launch"}>Launch or configure batch</a><a className="btn secondary" href={adminTarget("applications",{course:c.slug,filter:c.slug})}>Review applicants</a><a className="textlink" href={canApply(c)?"/apply?course="+c.slug:"/courses/"+c.slug}>{canApply(c)?"View application form":"View course page"}</a></div>
  </form>}
 </section>;
}
export async function SiteControlsPanel({selected}:{selected:Course}){
 const controls=await getSiteControls(),mode=paymentMode();
 return <section className="portal-section" id="site-controls">
  <div className="s3a-section-head">
   <div><h2>Site-wide applications &amp; announcement</h2><p>Use this to pause new applications across every course or post a notice.</p></div>
   <span className={controls.intake_paused?"s3a-badge s3a-badge--warn":"s3a-badge"}>{controls.intake_paused?"Applications paused":"Applications open"}</span>
  </div>
  <div className="admin-stats">
   <StatusTile label="New applications" value={controls.intake_paused?"Paused":"Open"} tone={controls.intake_paused?"warn":"ok"} note={controls.intake_paused?"Visitors cannot apply on any course":"Open batches accept applications"}/>
   <StatusTile label="Site announcement" value={controls.announcement?"Showing":"None"} note={controls.announcement?"Visible on the homepage and application page":"Nothing posted"}/>
   <StatusTile label="Online checkout" value={mode==="live"?"Live":mode==="test"?"Test only":"Not configured"} tone={mode==="live"?"ok":"warn"}/>
  </div>
  <form className="panel formpanel s3a-card" action="/forms/admin/site-controls" method="post">
   <input type="hidden" name="slug" value={selected.slug}/>
   <Group title="Applications" note="Pausing blocks new submissions without removing existing applications, changing payments already available to applicants, or revoking class access.">
    <label>New applications across the website<select name="paused" defaultValue={controls.intake_paused?"yes":"no"}><option value="no">Allow applications for open batches</option><option value="yes">Pause all new applications</option></select></label>
   </Group>
   <Group title="Announcement" note="A short notice shown on the homepage and the application page. Clear the box to remove it.">
    <label>Site announcement<textarea name="announcement" maxLength={240} defaultValue={controls.announcement} placeholder="Optional notice on the homepage and application page"/></label>
   </Group>
   <button className="btn primary">Save site-wide settings</button>
   <p>Online checkout: <strong>{mode==="live"?"Live":mode==="test"?"Test only":"Not configured"}</strong>. Payment credentials are managed separately.</p>
  </form>
 </section>;
}
