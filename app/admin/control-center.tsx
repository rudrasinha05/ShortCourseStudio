import "./s3-admin.css";
import {readLearningPreferences,skillLevels} from "@/lib/learning-preferences";
import {adminTarget} from "@/lib/admin-navigation";
import {getClassSessions} from "@/lib/class-sessions";
import {RowListEditor} from "./row-list-editor";
import {istToday,batchHistory,batchReports,formFields,getAudit,noticeLines,partnerLines,reviewLines,type AuditFilters,getBatchRules,getMaterials,getNoticeTemplates,getSiteContent,priceText,type Learning,type Note} from "@/lib/admin-controls";
import {CRASH_SLUG,TRACK_DETAILS,cDayNumber} from "@/lib/courses";
import {getAssessments} from "@/lib/assessments";
import {getCourses} from "@/lib/enrollment";
import {PenaltyField} from "@/app/penalty-field";
import {TestBuilder} from "@/app/test-builder";
import {DayTabs} from "@/app/day-tabs";
import "@/app/test-builder.css";
import {CurriculumFields} from "@/app/faculty/curriculum-fields";
import {FINAL_DAY,dayList,daysFromDetails,finalMaterial} from "@/lib/course-days";
import {batchCode,courseAndBatchIds,formatBatchCode,nextBatchKey} from "@/lib/ids";
import {adminDashboard} from "@/lib/portals";
import {BatchScheduleFields,LaunchBatchChecklist} from "./batch-schedule-fields";
import {FormHelpers,SaveBar} from "./form-helpers";
import {Group} from "./admin-ui";

type Course=Awaited<ReturnType<typeof getCourses>>[number];
const Field=({name,label,value="",max=90}:{name:string;label:string;value?:string;max?:number})=><label>{label}<input name={name} maxLength={max} defaultValue={value}/></label>;
export async function ControlCenter({courses,selected,view,audit={}}:{courses:Course[];selected:Course;view:string;audit?:AuditFilters}){
 const c=cDayNumber(selected.slug)?courses.find(x=>x.slug===CRASH_SLUG)!:selected;
 const [content,notices,rules,history,log,reports,materials,tests,portalData,idMap,currentBatchCode,sessionRows]=await Promise.all([
  view==="content"?getSiteContent():null,view==="messages"?getNoticeTemplates():null,
  view==="batch"?getBatchRules(c.slug,c.batch):null,view==="batch"?batchHistory(c.slug):[],
  view==="audit"?getAudit(audit):null,view==="summary"?batchReports():[],view==="resources"?getMaterials(c.slug,c.batch):[],view==="resources"?getAssessments(c.slug,c.batch):[],
  view==="batch"?adminDashboard():null,
  ["batch","summary","content","resources"].includes(view)?courseAndBatchIds(courses):null,
  view==="batch"||view==="resources"?batchCode(c.slug,c.batch,c.title):null,
  view==="resources"?getClassSessions(c.slug,c.batch,true):[],
 ]);
 const courseId=idMap?.get(c.slug)?.courseId??"";
 const rec=(day:number)=>sessionRows.find(x=>x.day===day)?.replay_url??"";
 const dayCount=daysFromDetails(c.teachingDetails),days=dayList(dayCount),finalRow=finalMaterial(materials,dayCount);
 const currentBatchId=currentBatchCode?.code??(courseId?formatBatchCode(courseId,c.batch,c.schedule):c.batch);
 const suggestedBatch=view==="batch"?nextBatchKey(courseId,[c.batch,...history.map(b=>b.batch)]):"";
 const activeFaculty=(portalData?.faculty??[]).filter(f=>f.active);
 const currentAssignment=portalData?.assignments.find(a=>a.slug===c.slug&&a.batch===c.batch);
 const assignedFaculty=portalData?.faculty.find(f=>f.id===currentAssignment?.faculty_id);
 const deadline=rules?.closes_at?new Date(Date.parse(rules.closes_at)+330*60000).toISOString().slice(0,16):"";
 return <>
  {view==="batch"&&rules&&<section id="batch-rules" className="portal-section">
   <div className="s3a-section-head">
    <div><h2>Launch a batch &amp; batch rules</h2><p>Launch a new or restored batch with schedule, fee, seats, deadline and faculty in one step, or update rules for the active batch.</p></div>
    <span className="s3a-badge s3a-badge--mono">{currentBatchId}</span>
   </div>
   <div className="admin-grid">
    <form id="launch-batch-form" action="/forms/admin/control/batch-switch" method="post" className="panel formpanel s3a-card">
     <input type="hidden" name="slug" value={c.slug}/><input type="hidden" name="batch" value={c.batch}/>
     <h3>Launch a batch</h3><p>Close the current batch first. Previous applications and student class access stay on their original batch.</p>
     <dl className="batch-course-card" aria-label="Course for this batch"><div><dt>Course</dt><dd>{c.title}</dd></div><div><dt>Course ID</dt><dd><code>{courseId}</code></dd></div><div><dt>Current batch</dt><dd><code>{currentBatchId}</code> · {c.batch} · {c.status}</dd></div><div><dt>Default fee</dt><dd>{priceText(c.feePaise)}</dd></div></dl>
     {c.status==="open"&&<p className="mutedbox s3a-callout s3a-callout--warn">Batch <code>{currentBatchId}</code> is currently open. <a className="textlink" href={adminTarget("enrollment-controls",{course:c.slug})}>Close applications</a> before launching or restoring another batch.</p>}
     <fieldset className="admin-fieldset"><legend>Batch identity</legend>
      <label>Action<select name="batchAction"><option value="new">Create new draft batch</option><option value="restore">Restore a previous batch</option></select></label>
      <label>Batch ID<input name="nextBatch" list="prior-batches" pattern="[a-z0-9][a-z0-9\-]{0,29}" maxLength={30} defaultValue={suggestedBatch}/></label>
      <p className="admin-field-hint">Suggested: <code>{suggestedBatch}</code> ({suggestedBatch.toUpperCase()}). Format: course ID, start month (YYMM), two-digit number. Leave blank to auto-generate, or choose a previous batch to restore.</p>
      <datalist id="prior-batches">{history.filter(b=>b.batch!==c.batch).map(b=><option key={b.batch} value={b.batch}>{formatBatchCode(courseId,b.batch,b.schedule)} · {b.schedule||"No schedule"}</option>)}</datalist>
     </fieldset>
     <fieldset className="admin-fieldset"><legend>Schedule &amp; delivery</legend>
      <BatchScheduleFields schedule="" mode=""/>
     </fieldset>
     <fieldset className="admin-fieldset"><legend>Fee, seats &amp; deadline</legend>
      <label>Course fee (₹, blank uses default {priceText(c.feePaise)})<input type="number" name="fee" min={1} max={999999.99} step=".01" defaultValue=""/></label>
      <label>Maximum applications (0 means unlimited)<input type="number" name="applicationLimit" min={0} max={100000} defaultValue={0}/></label>
      <label>Application deadline (IST)<input type="datetime-local" name="closesAt" defaultValue=""/></label>
      <label>New online checkout orders<select name="paymentPaused" defaultValue="no"><option value="no">Allow when checkout is configured</option><option value="yes">Pause new orders</option></select></label>
     </fieldset>
     <fieldset className="admin-fieldset"><legend>Faculty &amp; admissions</legend>
      <label>Faculty for this batch<select name="faculty" defaultValue=""><option value="">Assign later</option>{activeFaculty.map(f=><option key={f.id} value={f.id}>{f.name} ({f.email})</option>)}</select><small className="admin-field-hint">{activeFaculty.length?"Live active faculty only. You can also update this later under Open or close applications.":"No active faculty yet. Add one under Faculty first."}</small></label>
      <label>Application status after launch<select name="openApplications" defaultValue="no"><option value="no">Save as draft · applications locked</option><option value="yes">Announce batch and open applications</option></select><small className="admin-field-hint">{c.visibility==="published"?"Requires schedule and delivery mode"+(c.needsInstructor?" plus faculty":"")+" to open immediately.":"Course visibility is "+c.visibility+" — publish under Catalogue before opening."}</small></label>
     </fieldset>
     <LaunchBatchChecklist formId="launch-batch-form" courseTitle={c.title} courseId={courseId} currentBatch={c.batch} currentBatchId={currentBatchId} visibility={c.visibility} currentStatus={c.status} suggestedBatch={suggestedBatch} defaultFeeText={priceText(c.feePaise)} needsInstructor={c.needsInstructor} activeFacultyCount={activeFaculty.length}/>
     <button className="btn primary">Launch or restore batch</button>
    </form>
    {activeFaculty.length>0&&<form id="save-batch-faculty" action="/forms/admin/control/batch-faculty" method="post" hidden>
     <input type="hidden" name="slug" value={c.slug}/><input type="hidden" name="batch" value={c.batch}/>
    </form>}
    <form action="/forms/admin/control/batch-rules" method="post" className="panel formpanel s3a-card">
     <input type="hidden" name="slug" value={c.slug}/><input type="hidden" name="batch" value={c.batch}/>
     <h3>Edit current batch rules</h3><p>{c.title} · Active batch <code>{currentBatchId}</code> ({c.batch}).</p>
     <fieldset className="admin-fieldset"><legend>Seats &amp; deadline</legend>
      <label>Maximum applications (0 means unlimited)<input type="number" name="applicationLimit" min={0} max={100000} required defaultValue={rules.application_limit}/></label>
      <label>Application deadline (IST)<input type="datetime-local" name="closesAt" defaultValue={deadline}/></label>
      <p className="admin-field-hint">Applications close automatically at the deadline or when the seat limit is reached.</p>
     </fieldset>
     <fieldset className="admin-fieldset"><legend>Fee &amp; checkout</legend>
      <label>Course fee (₹, blank uses default)<input type="number" name="fee" min={1} max={999999.99} step=".01" defaultValue={rules.fee_paise===null?"":rules.fee_paise/100}/></label>
      <label>New online checkout orders<select name="paymentPaused" defaultValue={rules.payment_paused?"yes":"no"}><option value="no">Allow when checkout is configured</option><option value="yes">Pause new orders</option></select></label>
     </fieldset>
     <fieldset id="batch-faculty" className="admin-fieldset"><legend>Assign faculty to this batch</legend>
     <p>{assignedFaculty?<>Currently assigned: {assignedFaculty.name}{assignedFaculty.active?"":" (inactive)"}.</>:"No faculty assigned yet."}</p>
     {activeFaculty.length>0?<><label>Faculty for batch {currentBatchId}<select form="save-batch-faculty" required name="faculty" defaultValue={assignedFaculty?.active?assignedFaculty.id:""}>
      <option value="">Select a faculty member</option>
      {activeFaculty.map(f=><option key={f.id} value={f.id}>{f.name} ({f.email})</option>)}
     </select></label><p className="admin-field-hint">A batch with recorded income or completed classes cannot be reassigned.</p>
     <button type="submit" form="save-batch-faculty" className="btn secondary">Save faculty assignment</button></>:<p className="admin-field-hint">Activate a faculty profile under <a className="textlink" href={adminTarget("faculty-directory")}>Faculty Directory</a> to assign them.</p>}
     </fieldset>
     <fieldset className="admin-fieldset"><legend>Application form</legend>
      <label>Extra application fields (optional, one label per line)<textarea name="customFields" maxLength={410} defaultValue={formFields(rules).map(f=>(f.required?"*":"")+f.label).join("\n")}/></label>
      <p className="admin-field-hint">Leave blank to keep the original form. Prefix a label with * to make it required. Existing submissions keep their original fee and answers.</p>
     </fieldset>
     <button className="btn primary">Save batch rules</button>
    </form>
   </div>
   <div className="panel admin-batch-history s3a-card"><div className="admin-panel-line s3a-card-head"><h3>Batch history</h3><span className="s3a-badge s3a-badge--muted">{history.filter(b=>b.batch!==c.batch).length+1===1?"1 batch":history.filter(b=>b.batch!==c.batch).length+1+" batches"}</span></div>
    <div className="student-table-wrap" role="region" aria-label="Batch history" tabIndex={0}><table><thead><tr><th scope="col">Batch ID</th><th scope="col">Batch</th><th scope="col">Starts</th><th scope="col">Delivery</th><th scope="col">State</th></tr></thead><tbody>
     <tr><th scope="row"><code>{currentBatchId}</code></th><td>{c.batch}</td><td>{c.schedule||"—"}</td><td>{c.mode||"—"}</td><td><strong>Active</strong></td></tr>
     {history.filter(b=>b.batch!==c.batch).map(b=><tr key={b.batch}><th scope="row"><code>{formatBatchCode(courseId,b.batch,b.schedule)}</code></th><td>{b.batch}</td><td>{b.schedule||"—"}</td><td>{b.mode||"—"}</td><td>Previous · {b.status}</td></tr>)}
    </tbody></table></div>
   </div>
  </section>}
  {view==="catalogue"&&<section id="catalogue-controls" className="portal-section">
   <h2>Publish or hide a course</h2>
   <form action="/forms/admin/control/catalogue" method="post" className="panel formpanel">
    <input type="hidden" name="slug" value={c.slug}/>
    <label>Visibility for {c.title}<select name="visibility" defaultValue={c.visibility}><option value="draft">Draft · hidden</option><option value="published">Published · listed</option><option value="archived">Archived · hidden</option></select></label>
    <p>Publishing does not open applications. Hiding a course closes its current intake and preserves existing records.</p>
    <button className="btn primary">Save catalogue visibility</button>
   </form>
   <details className="panel formpanel"><summary>Create a course draft</summary>
    <form action="/forms/admin/control/catalogue" method="post" className="formpanel">
     <input type="hidden" name="visibility" value="draft"/><input type="hidden" name="create" value="yes"/>
     <label>Course URL slug (start with studio-)<input name="slug" required pattern="studio-[a-z0-9\-]+" maxLength={90}/></label>
     <Field name="title" label="Course title" max={100}/>
     <p className="admin-field-hint">An uppercase Course ID (for example <code>CPF</code>) is auto-created from the course title when saved.</p>
     <label>Subject<select name="track">{Object.keys(TRACK_DETAILS).map(k=><option key={k}>{k}</option>)}</select></label>
     <label>Format<select name="format"><option value="regular">Regular</option><option value="exclusive">Exclusive</option></select></label>
     <label>Summary<textarea name="summary" maxLength={450} required/></label><Field name="outcome" label="Learning outcome" max={300}/><Field name="instructor" label="Instructor" max={100}/><Field name="tools" label="Tools" max={150}/>
     <CurriculumFields base={0} ownName="dayTotal" label="Day"/>
     <button className="btn primary">Create draft</button>
    </form>
   </details>
  </section>}
  {view==="content"&&content&&<section id="website-content" className="portal-section"><h2>Website and student dashboard content</h2>
   <p className="admin-intro">Everything here is optional. Leave a field empty to use the default. <a className="textlink" href="/" target="_blank" rel="noopener">Open the homepage</a> in a new tab to check your changes after saving.</p>
   <nav className="admin-jump" aria-label="Jump to a group"><a href="#grp-brand">Branding</a><a href="#grp-home">Homepage text</a><a href="#grp-sections">Homepage sections</a><a href="#grp-student">Student dashboard</a><a href="#grp-legal">Contact &amp; policies</a></nav>
   <form id="content-form" action="/forms/admin/control/content" method="post" className="panel formpanel">
    <input type="hidden" name="slug" value={c.slug}/>
    <div id="grp-brand"><Group title="Branding and header" note="Logos must be HTTPS image links. The header tagline appears next to the logo on every page.">
     <div className="portal-fields"><Field name="tagline" label="Header tagline" value={content.tagline}/><Field name="studioLogo" label="Studio logo HTTPS URL" value={content.studioLogo} max={1200}/><Field name="instituteLogo" label="GL Bajaj logo HTTPS URL" value={content.instituteLogo} max={1200}/><Field name="brochure" label="Brochure HTTPS URL" value={content.brochure} max={1200}/></div>
    </Group></div>
    <div id="grp-home"><Group title="Homepage text" note="The first thing visitors read.">
     <div className="portal-fields"><Field name="headline" label="Homepage headline when no batch banner is featured" value={content.headline}/><Field name="catalogue" label="Catalogue title" value={content.catalogue}/><Field name="cta" label="Featured catalogue application button" value={content.cta} max={40}/></div>
     <label>Homepage introduction<textarea name="intro" maxLength={450} defaultValue={content.intro}/></label>
     <label>FAQ and help text<textarea name="faq" maxLength={1800} defaultValue={content.faq}/></label>
    </Group></div>
    <div id="grp-sections"><Group title="Homepage sections" note="One entry per line. Use the “|” character between parts. Sections stay hidden while their box is empty (partners fall back to the defaults).">
     <div className="admin-subhead"><strong>Homepage notices</strong> <span className="admin-field-hint">Shown under “Latest updates”, newest first. Leave the date as today to show it now, or pick a future date to schedule it. Up to 8.</span></div>
     <RowListEditor name="notices" maxRows={8} addLabel="Add a notice" today={istToday()} columns={[{key:"title",label:"Notice",max:140,required:true,placeholder:"Orientation moved to Saturday 11 AM"},{key:"date",label:"Show from",type:"date",required:true},{key:"link",label:"Link (optional)",type:"url",max:300,placeholder:"https://…"}]} initial={(content.notices??[]).map(n=>({title:n.title,date:n.date,link:n.link}))}/>
     <div className="admin-subhead"><strong>Partner companies</strong> <span className="admin-field-hint">Leave empty to show the default CodeChef, Cisco Webex and GL Bajaj. Up to 12.</span></div>
     <RowListEditor name="partners" maxRows={12} addLabel="Add a partner" columns={[{key:"name",label:"Name",max:60,required:true},{key:"role",label:"What they do",max:90},{key:"logo",label:"Logo link (HTTPS, optional)",type:"url",max:300},{key:"url",label:"Website (HTTPS, optional)",type:"url",max:300}]} initial={(content.partners??[]).map(n=>({name:n.name,role:n.role,logo:n.logo,url:n.url}))}/>
     <div className="admin-subhead"><strong>Student reviews</strong> <span className="admin-field-hint">Add only real reviews you have permission to publish, up to 6. The section stays hidden while this is empty.</span></div>
     <RowListEditor name="reviews" maxRows={6} addLabel="Add a review" columns={[{key:"name",label:"Student name",max:60,required:true},{key:"course",label:"Course",max:90},{key:"text",label:"What they said (10 to 400 characters)",type:"area",max:400,required:true}]} initial={(content.reviews??[]).map(n=>({name:n.name,course:n.course,text:n.text}))}/>
    </Group></div>
    <div id="grp-student"><Group title="Student dashboard" note="Choose which courses students see first. Use the course IDs listed below.">
     <label>Student slideshow course IDs <span className="admin-field-hint">Up to 6, one per line, in order.</span><textarea name="slides" defaultValue={content.slides.join("\n")}/></label>
     <label>Recommended course IDs <span className="admin-field-hint">Up to 12, in priority order.</span><textarea name="recommendations" defaultValue={content.recommendations.join("\n")}/></label>
     <details><summary>Show course IDs</summary><ul>{courses.filter(x=>!cDayNumber(x.slug)).map(x=><li key={x.slug}>{x.title} — Course ID: <code>{idMap?.get(x.slug)?.courseId??""}</code> · slug: <code>{x.slug}</code></li>)}</ul></details>
    </Group></div>
    <div id="grp-legal"><Group title="Contact and policies" note="Shown on the Contact us, Terms and Refund pages.">
     <div className="portal-fields"><Field name="contact" label="Support email" value={content.contact} max={150}/><Field name="phone" label="Support phone (shown on Contact us)" value={content.phone} max={30}/></div>
     <label>Organiser postal address (shown on Contact us)<textarea name="address" maxLength={300} defaultValue={content.address}/></label>
     <label>Terms &amp; conditions <span className="admin-field-hint">Shown at /terms. Blank lines start new paragraphs.</span><textarea name="terms" maxLength={5000} defaultValue={content.terms}/></label>
    </Group></div>
    <SaveBar formId="content-form" label="Save website content"/>
   </form>
   <FormHelpers formId="content-form"/>
  </section>}
  {view==="messages"&&notices&&<section id="notice-templates" className="portal-section"><h2>On-site messages</h2>
   <form id="notices-form" action="/forms/admin/control/notices" method="post" className="panel formpanel">
    <input type="hidden" name="slug" value={c.slug}/>
    <p className="admin-intro">These messages appear only in the relevant application status or enrolled student view. Saving does not send emails or WhatsApp messages.</p>
    {([["receipt","Application received","Shown to a student right after they apply."],["accepted","Application accepted","Shown when you accept an application."],["declined","Application declined","Shown when you decline an application."],["classReminder","Enrolled student reminder","Shown on the dashboard of students enrolled in the batch."]] as const).map(([name,label,where])=><Group key={name} title={label} note={where}><label><span className="sr-only">{label}</span><textarea name={name} maxLength={500} defaultValue={notices[name]} rows={3}/></label></Group>)}
    <SaveBar formId="notices-form" label="Save on-site messages"/>
   </form>
   <FormHelpers formId="notices-form"/>
  </section>}
  {view==="resources"&&<section id="learning-materials" className="portal-section"><h2>Class resources</h2>
   <div className="dt-facts" aria-label="Course length">
    <span><strong>{c.title}</strong><small>Course ID {courseId} · Batch ID {currentBatchId}</small></span>
    <span><strong>{dayCount} class day{dayCount===1?"":"s"}</strong><small>{c.teachingDetails?c.teachingDetails.hours+" hours in total":"Set the hours and lectures when the course is approved"}</small></span>
    <span><strong>{materials.filter(x=>x.day!==FINAL_DAY&&(x.resource_url||rec(x.day)||x.slides_url)).length} of {dayCount} days filled</strong><small>Slides upload as PPT, PPTX or PDF</small></span>
   </div>
   <p className="dt-help">For each class day, upload the lecture slides (PPT, PPTX or PDF, up to 20 MB), add the Webex recording link and any extra resource link. Enrolled students can download the slides once that day&apos;s class ends. Upload two or three files per save for large decks.</p>
   {(()=>{
    const hid=(day:number)=><><input type="hidden" name="slug" value={c.slug}/><input type="hidden" name="batch" value={c.batch}/><input type="hidden" name="recordingFields" value="yes"/><input type="hidden" name="onlyDay" value={day}/></>;
    const tabs=[...days.map(day=>{const m=materials.find(x=>x.day===day),n=[m?.resource_url,rec(day),m?.slides_url].filter(Boolean).length;return {key:String(day),label:"Day "+day,note:n?n+" of 3 added":"Empty",set:n>0};}),{key:"final",label:"Final",note:finalRow?.assignment_url?"link added":"not added",set:!!finalRow?.assignment_url}];
    const panels=[...days.map(day=>{const m=materials.find(x=>x.day===day);return <form key={day} action="/forms/admin/control/materials" method="post" encType="multipart/form-data" className="tb">{hid(day)}
     <div className="tb-grid">
      <Field name={"recordingUrl"+day} label="Webex recording link (students see it as Watch recording)" value={rec(day)} max={1500}/>
      <label>Lecture slides file (PPT, PPTX or PDF)<input type="file" name={"slidesFile"+day} accept=".ppt,.pptx,.pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/pdf"/></label>
      <Field name={"slidesTitle"+day} label="Slides title (optional)" value={m?.slides_title} max={120}/>
      <span/>
      <Field name={"resourceTitle"+day} label="Extra resource title (optional)" value={m?.resource_title} max={120}/><Field name={"resourceUrl"+day} label="Extra resource HTTPS URL (optional)" value={m?.resource_url} max={1200}/>
     </div>
     {m?.slides_url&&<p className="tb-hint">Slides saved: {m.slides_title||"Lecture slides"} · <a className="textlink" href={m.slides_url}>Download</a> · uploading a new file replaces it. <label><input type="checkbox" name={"slidesRemove"+day} value="yes"/> Remove slides</label></p>}
     <button className="btn primary">Save Day {day}</button>
    </form>;}),
    <form key="final" action="/forms/admin/control/materials" method="post" className="tb">{hid(FINAL_DAY)}
     <div className="tb-grid"><Field name={"assignmentTitle"+FINAL_DAY} label="Final assessment title" value={finalRow?.assignment_title} max={120}/><Field name={"assignmentUrl"+FINAL_DAY} label="CodeChef HTTPS assessment URL" value={finalRow?.assignment_url} max={1200}/></div>
     <p className="tb-hint">Students see this after their last class day. Only codechef.com links are accepted.</p>
     <button className="btn primary">Save final assessment</button>
    </form>];
    return <div className="panel formpanel"><DayTabs name="class-resources" tabs={tabs} panels={panels}/></div>;
   })()}
   <div className="day-tests" id="day-tests">
    <div><h2>Day tests</h2>
    <p>Auto-graded multiple-choice tests that students take on the website after each class. Upload a question paper (PDF or text) or build the questions here.</p></div>
    <DayTabs name="day-tests" tabs={days.map(day=>{const t=tests.find(x=>x.day===day);return {key:String(day),label:"Day "+day,note:t?t.questions.length+" questions · "+t.duration_minutes+" min":"Not set",set:!!t};})} panels={days.map(day=>{const t=tests.find(x=>x.day===day);return <TestBuilder key={day} slug={c.slug} batch={c.batch} day={day} initial={{title:t?.title??"",pass:t?.pass_percent??50,minutes:t?.duration_minutes??30,questions:(t?.questions??[]).map(q=>({q:q.q,options:q.options,answer:q.answer}))}} extra={<PenaltyField slug={c.slug} batch={c.batch} day={day}/>}/>;})}/>
   </div>
  </section>}
  {view==="summary"&&<section id="batch-reports" className="portal-section"><div className="s3a-section-head"><div><h2>Batch and fee reports</h2><p>Applications, acceptances, enrollments, and verified fees grouped by batch.</p></div><span className="s3a-badge s3a-badge--muted">{reports.length} batch{reports.length===1?"":"es"}</span></div>
   {reports.length?<div className="panel portal-panel student-table-wrap report-table-wrap" role="region" aria-label="Batch and fee report" tabIndex={0}><table className="report-table"><thead><tr><th scope="col">Course and batch</th><th scope="col">Applications</th><th scope="col">Accepted</th><th scope="col">Enrolled</th><th scope="col">Verified fees</th></tr></thead><tbody>{reports.map(row=>{const cid=idMap?.get(row.slug)?.courseId??"";const bid=cid?formatBatchCode(cid,row.batch):row.batch;return <tr key={row.slug+"/"+row.batch}><td><a className="textlink" href={adminTarget("applications",{course:row.slug,filter:row.slug,batch:row.batch})}>{courses.find(x=>x.slug===row.slug)?.title??row.slug} · {cid?cid+" · ":""}{bid}{row.batch!==bid.toLowerCase()?" ("+row.batch+")":""}</a></td><td>{row.applications}</td><td>{row.accepted}</td><td>{row.enrolled}</td><td>{priceText(row.verified)}</td></tr>;})}</tbody></table></div>:<p className="mutedbox">Reports appear after the first application.</p>}
  </section>}
  {view==="audit"&&log&&<section id="change-history" className="portal-section"><div className="s3a-section-head"><div><h2>Recent admin changes</h2><p>Immutable audit trail of configuration, admissions, finance, and role updates.</p></div><span className="s3a-badge s3a-badge--muted">{log.total} {log.total===1?"change":"changes"}</span></div>
   <form method="get" action="/admin" className="panel formpanel audit-filters s3a-toolbar">
    <input type="hidden" name="section" value="reports"/><input type="hidden" name="view" value="audit"/>
    <label>Search<input name="q" maxLength={80} defaultValue={audit.q??""} placeholder="Email, course or action"/></label>
    <label>Changed by<select name="actor" defaultValue={audit.actor??""}><option value="">Everyone</option>{log.actors.map(a=><option key={a} value={a}>{a}</option>)}</select></label>
    <label>Type of change<select name="action" defaultValue={audit.action??""}><option value="">All changes</option>{log.actions.map(a=><option key={a} value={a}>{a}</option>)}</select></label>
    <label>From (IST)<input type="date" name="from" defaultValue={audit.from??""}/></label>
    <label>To (IST)<input type="date" name="to" defaultValue={audit.to??""}/></label>
    <div className="audit-filter-actions"><button className="btn primary">Apply filters</button>{(audit.q||audit.actor||audit.action||audit.from||audit.to)&&<a className="btn secondary" href="/admin?section=reports&view=audit">Clear filters</a>}</div>
   </form>
   <p className="mutedbox">{log.total} {log.total===1?"change":"changes"} found{log.total>0?" · page "+log.page:""}.</p>
   {log.rows.length?<ul className="panel portal-checklist">{log.rows.map(e=><li key={e.id}><strong>{e.action} · {e.target}</strong><small>{new Date(e.created_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST · {e.actor}</small>
    {e.next&&["save content","save notices"].includes(e.action)&&<form action="/forms/admin/control/restore" method="post"><input type="hidden" name="event" value={e.id}/><input type="hidden" name="slug" value={c.slug}/><input type="hidden" name="returnAuditQ" value={audit.q??""}/><input type="hidden" name="returnAuditActor" value={audit.actor??""}/><input type="hidden" name="returnAuditAction" value={audit.action??""}/><input type="hidden" name="returnAuditFrom" value={audit.from??""}/><input type="hidden" name="returnAuditTo" value={audit.to??""}/><input type="hidden" name="returnAuditPage" value={audit.page??""}/><button className="btn secondary">Restore settings before this change</button></form>}
   </li>)}</ul>:<p className="mutedbox">{audit.q||audit.actor||audit.action||audit.from||audit.to?"No changes match these filters.":"No admin changes recorded yet."}</p>}
   {(log.page>1||log.more)&&<nav className="audit-pager" aria-label="Change history pages">
    {log.page>1&&<a className="btn secondary" href={"/admin?"+new URLSearchParams({section:"reports",view:"audit",...audit,page:String(log.page-1)} as Record<string,string>).toString()}>Newer</a>}
    {log.more&&<a className="btn secondary" href={"/admin?"+new URLSearchParams({section:"reports",view:"audit",...audit,page:String(log.page+1)} as Record<string,string>).toString()}>Older</a>}
   </nav>}
  </section>}
 </>;
}
export function ApplicantTools({id,slug,notes,record,eligible,amount,offline,answers,returnFields,dayCount=5}:{dayCount?:number;returnFields:Record<string,string>;id:string;slug:string;notes:Note[];record?:Learning;eligible:boolean;amount:number;offline:boolean;answers:string}){
 const present:number[]=record?JSON.parse(record.attendance):[];
 const response=JSON.parse(answers) as {details?:{phone?:string;programme?:string;year?:string;motivation?:string};answers?:{label:string;value:string}[]};
 const d=response.details,prefs=readLearningPreferences(answers,true);
 const extra=[...(d?[{label:"Mobile number",value:d.phone??""},{label:"Programme and branch",value:d.programme??""},{label:"Year or status",value:d.year??""},{label:"Learning goals",value:d.motivation??""}]:[]),...(prefs?[{label:"Interests",value:prefs.interests.join(", ")},{label:"Current skills",value:prefs.skills},{label:"Experience level",value:skillLevels.find(([id])=>id===prefs.level)?.[1]??""}]:[]),...(response.answers??[])];
 const hidden=Object.entries(returnFields).map(([name,value])=><input key={name} type="hidden" name={name} value={value}/>);
 return <details className="portal-details"><summary>Application details, notes, payments & attendance</summary>
  <form className="formpanel" action="/forms/admin/control/note" method="post"><input type="hidden" name="slug" value={slug}/><input type="hidden" name="id" value={id}/>{hidden}
   <label>Private staff note<textarea name="note" minLength={2} maxLength={1000} required/></label><button className="btn secondary">Add note</button>
  </form>
  {notes.length>0&&<ul className="portal-checklist">{notes.map(n=><li key={n.id}><p>{n.note}</p><small>{n.created_at.slice(0,10)} · {n.actor}</small></li>)}</ul>}
  {extra.length>0&&<dl>{extra.map((a,i)=><div key={i}><dt>{a.label}</dt><dd>{a.value||"Not provided"}</dd></div>)}</dl>}
  {offline&&amount>0&&<form className="formpanel" action="/forms/admin/control/offline-payment" method="post">
   <input type="hidden" name="slug" value={slug}/><input type="hidden" name="id" value={id}/>{hidden}
   <label>Verified offline payment reference<input name="reference" required maxLength={64}/></label>
   <label>Received amount (₹)<input type="number" name="amount" required min={1} step=".01" defaultValue={amount/100}/></label>
   <p>Record only an independently verified payment. This does not collect money. Recording it accepts the application and grants class access.</p>
   <button className="btn secondary">Record verified offline payment</button>
  </form>}
  {eligible&&<form className="formpanel" action="/forms/admin/control/learning" method="post">
   <input type="hidden" name="slug" value={slug}/><input type="hidden" name="id" value={id}/>{hidden}
   <fieldset><legend>Classes attended</legend>{dayList(dayCount).map(day=><label className="check" key={day}><input type="checkbox" value="yes" name={"present"+day} defaultChecked={present.includes(day)}/>Day {day}</label>)}</fieldset>
   <label>Score (0–100)<input type="number" name="score" min={0} max={100} defaultValue={record?.score??""}/></label>
   <label>Result<select name="result" defaultValue={record?.result??"pending"}><option value="pending">Pending</option><option value="passed">Passed</option><option value="not_passed">Not passed</option></select></label>
   <button className="btn secondary">Save attendance and result</button>
  </form>}
  {(record?.certificate_id||(eligible&&record?.result==="passed"))&&<form className="formpanel" action="/forms/admin/control/certificate" method="post">
   <input type="hidden" name="slug" value={slug}/><input type="hidden" name="id" value={id}/>{hidden}
   {record.certificate_id&&<a className="textlink" href={"/certificate?id="+record.certificate_id}>View issued certificate</a>}
   <button className="btn secondary" name="operation" value={record.certificate_id?"revoke":"issue"}>{record.certificate_id?"Revoke certificate":"Issue certificate"}</button>
  </form>}
 </details>;
}
