import {AcademicLink} from "@/app/academic-link";
import "./faculty-restyle.css";
import {FacultyGuidelines} from "./guidelines";
import {loadReminderContact} from "@/lib/class-reminders";
import {ReminderContactForm} from "@/app/reminder-contact-form";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {ArrowRight,BookOpen,ClipboardPlus,KeyRound,LayoutDashboard,LifeBuoy,UserRound,Wallet} from "lucide-react";
import {Frame} from "@/app/ui";
import {PortalAccount,PortalNotice,Stats} from "@/app/portal-ui";
import {facultyDashboard,facultyFor,facultyStatusFor,money,proposalSlug,teachingDays} from "@/lib/portals";
import {getCourses} from "@/lib/enrollment";
import {PenaltyField} from "@/app/penalty-field";
import {getClassSessions,formatClassTime} from "@/lib/class-sessions";
import {batchRoster,batchStudentLearning,sessionState} from "@/lib/class-slides";
import {getMaterials} from "@/lib/admin-controls";
import {getAssessments,batchPerformance,formatQuestions} from "@/lib/assessments";
import {facultyAccess,verificationEmailAvailable} from "@/lib/faculty-auth";
import {facultyProfile} from "@/lib/onboarding";
import {courseAndBatchIds,formatBatchCode} from "@/lib/ids";
import {TRACKS} from "@/lib/courses";
import {FacultyPayoutBank} from "./payout-bank-panel";

export const dynamic="force-dynamic";
export const metadata={title:"Faculty Portal",robots:{index:false,follow:false}};
const notices:Record<string,string>={"session-saved":"Class schedule and meeting links saved.","session-invalid":"Enter valid start and end times (IST) and HTTPS links for your assigned batch.","reminders-saved":"Reminder preferences saved.","reminders-invalid":"Enter an Indian mobile number or include the country code.",submitted:"Course submitted for administrator review.","progress-saved":"Class progress updated.","test-saved":"Day test saved. Students can take it after the class ends.","test-invalid":"The test needs a title and questions in the format shown (at least one question, each with 2–6 options and an Answer line).","slides-saved":"Slides saved. Students see them once the class day ends.","slides-invalid":"Enter both a slides title and an HTTPS link, or clear both, for a batch assigned to you.",invalid:"Could not save the details. Check the form and your batch assignment.",retry:"Could not complete the request. Try again."};
const proposalStatuses:Record<string,string>={submitted:"Submitted for review",revision_requested:"Revision requested",approved:"Approved",declined:"Declined"};
const sections=[
 {id:"overview",label:"Overview",description:"See your teaching progress and next actions.",icon:LayoutDashboard},
 {id:"teaching",label:"Assigned batches",description:"Manage your schedule and mark completed classes.",icon:BookOpen},
 {id:"proposals",label:"Course submissions",description:"Send a syllabus for review and see your proposal status.",icon:ClipboardPlus},
 {id:"income",label:"Income",description:"View the amounts recorded for your batches.",icon:Wallet},
 {id:"guidelines",label:"Faculty guidelines",description:"Enrollment, assignments, final projects and teaching responsibilities.",icon:BookOpen},
 {id:"profile",label:"My profile",description:"Review your faculty details and sign-in account.",icon:UserRound},
] as const;
type FacultyView=typeof sections[number]["id"];
const url=(view:FacultyView)=>view==="overview"?"/faculty":"/faculty?view="+view;
export default async function Faculty({searchParams}:{searchParams:Promise<{message?:string;view?:string;auth?:string;bankStatus?:string}>}){
 const [h,p]=await Promise.all([headers(),searchParams]);
 const group=sections.find(s=>s.id===p.view)??sections[0],view=group.id;
 const {account,identity:user}=await facultyAccess(h);
 if(!user&&!account)redirect(view==="overview"?"/faculty/login":"/faculty/login?view="+view);
 const faculty=user?await facultyFor(user):null;
 const signedInEmail=account?.email??user?.email??"";
 if(!faculty){
  const [profileStatus,onboarding]=await Promise.all([user?facultyStatusFor(user.email):null,account&&account.verified_at?facultyProfile(account.id):null]);
  const disabled=profileStatus?.active===0;
  return <Frame portalHeader={{role:"Faculty",path:url(view),signedIn:true}}><div className="wrap portal admin-shell faculty-shell">
   <header className="admin-hero"><div><p className="admin-kicker">Short Course Studio</p><h1>Faculty Portal</h1><p>Teaching workspace</p></div><PortalAccount email={signedInEmail} path="/faculty" facultyUsername={account?.username}/></header>
   <div className="admin-layout"><nav className="admin-sidebar faculty-access-nav" aria-label="Faculty access guide">
    <p className="admin-nav-label">Access guide</p>
    <a href="#faculty-access-status"><KeyRound size={17} aria-hidden="true"/><span><strong>Access status</strong><small>Check your workspace access</small></span></a>
    <a href="#faculty-access-account"><UserRound size={17} aria-hidden="true"/><span><strong>Account setup</strong><small>Use your registered email</small></span></a>
    <a href="#faculty-access-help"><LifeBuoy size={17} aria-hidden="true"/><span><strong>Sign-in help</strong><small>Find the right next step</small></span></a>
   </nav>
   <div className="admin-workspace faculty-access-content">
    <section id="faculty-access-status" className="admin-section-head"><p className="admin-kicker">Faculty workspace</p><h2>{account&&!account.verified_at?"Verify your faculty email":disabled?"Faculty access is disabled":"Faculty access is not enabled"}</h2><p>{account&&!account.verified_at?"Confirm your email address before accessing the teaching workspace.":disabled?"Your faculty profile is currently inactive. Ask an administrator to re-enable your faculty access.":"You’re signed in. To use the teaching workspace, your account needs an active faculty profile registered with the same email."}</p></section>
    {account&&!account.verified_at&&<section className="panel formpanel" aria-label="Email verification">
     {p.auth==="email-sent"?<p className="success" role="status">Verification link sent. Open it while signed in to this faculty account.</p>:p.auth==="rate"?<p className="error" role="alert">Too many requests. Please wait and try again.</p>:p.auth==="email-failed"?<p className="error" role="alert">Could not send the link. Please try again.</p>:null}
     {verificationEmailAvailable()?<form method="post" action="/faculty/auth/resend" target="_top"><input type="hidden" name="view" value={view}/><button className="btn primary">Send a verification link</button></form>:<p>Verification emails are not set up on this site, so the course organiser verifies faculty accounts. Share your username <strong>{account.username}</strong> and email <strong>{account.email}</strong> with them, then reopen this page once they confirm.</p>}
    </section>}
    <section id="faculty-access-account" className="panel formpanel"><h3>Check your sign-in email</h3><ol className="faculty-access-steps">
     <li><strong>Check the email shown above.</strong> If it’s different from your registered faculty email, sign out and sign back in with the correct account.</li>
     <li><strong>Ask an administrator to enable access.</strong> If the email is correct, share it with your course organiser so they can check or activate your faculty profile. Reopen this page once they confirm.</li>
     {account&&account.verified_at&&!onboarding&&<li><strong>Finish your background profile.</strong> <a className="textlink" href="/profile/complete?role=faculty">Complete your faculty profile</a> so the organiser can review your department, designation and qualification.</li>}
    </ol></section>
    <section id="faculty-access-help" className="panel formpanel"><h3>Still need help?</h3><p>Use the sign-in guide if you’re having trouble switching accounts or finding the right one.</p><div className="actions"><a className="btn secondary" href="/help#sign-in">Get sign-in help <ArrowRight size={16} aria-hidden="true"/></a></div></section>
   </div></div>
  </div></Frame>;
 }
 const [{assignments,proposals,progress,payouts},courses]=await Promise.all([facultyDashboard(faculty),view==="teaching"||view==="proposals"||view==="income"?getCourses():[]]);
 const reminderContact=view==="profile"?await loadReminderContact("faculty:"+faculty.id):null;
 const sessions=view==="teaching"?await Promise.all(assignments.map(a=>getClassSessions(a.slug,a.batch))):[];
 const [materials,rosters,tests,perf,studentLearning,idMap]=view==="teaching"?await Promise.all([Promise.all(assignments.map(a=>getMaterials(a.slug,a.batch))),Promise.all(assignments.map(a=>batchRoster(a.slug,a.batch))),Promise.all(assignments.map(a=>getAssessments(a.slug,a.batch))),Promise.all(assignments.map(a=>batchPerformance(a.slug,a.batch))),Promise.all(assignments.map(a=>batchStudentLearning(a.slug,a.batch))),courseAndBatchIds(courses)]):[[],[],[],[],[],null];
 const income=assignments.reduce((n,a)=>n+a.earned,0),paid=assignments.reduce((n,a)=>n+a.paid,0);
 const revisions=proposals.filter(x=>x.status==="revision_requested");
 const stats=[["Assigned batches",assignments.length,"teaching"],["Completed classes",progress.length,"teaching"],["Awaiting review",proposals.filter(x=>x.status==="submitted").length,"proposals"]] as const;
 const actions=[
  {label:"Manage assigned batches",help:"Check class timings and record progress.",view:"teaching",icon:BookOpen},
  {label:"Submit a course",help:"Send a new or revised syllabus for review.",view:"proposals",icon:ClipboardPlus},
 ] as const;
 const noticeMessage=p.message?(view==="proposals"&&p.message==="invalid"?"Could not submit the proposal. Check all required fields, use an HTTPS syllabus link, and upload a valid PDF under 2 MB.":notices[p.message]):p.auth==="email-verified"?"Email verified. Your Faculty Portal access is active.":undefined;
 const noticeOk=p.message==="session-saved"||p.message==="slides-saved"||p.message==="test-saved"||p.message==="submitted"||p.message==="progress-saved"||p.message==="reminders-saved"||(!p.message&&p.auth==="email-verified");
 return <Frame portalHeader={{role:"Faculty",path:url(view),signedIn:true}}><div className="wrap portal admin-shell faculty-shell">
  <header className="admin-hero"><div><p className="admin-kicker">Short Course Studio</p><h1>Faculty Portal</h1><p>{faculty.name} · {faculty.designation}</p></div><PortalAccount email={signedInEmail} path={url(view)} facultyUsername={account?.username}/></header>
   <AcademicLink kind="faculty"/>
  <div className="admin-layout">
   <nav className="admin-sidebar" aria-label="Faculty sections"><p className="admin-nav-label">Workspace</p>{sections.map(({id,label,icon:Icon})=><a href={url(id)} key={id} aria-current={id===view?"page":undefined}><Icon size={17} aria-hidden="true"/><span>{label}</span></a>)}</nav>
   <div className="admin-workspace">
    <div className="admin-section-head"><p className="admin-kicker">Workspace / {group.label}</p><h2>{group.label}</h2><p>{group.description}</p></div>
    <PortalNotice message={noticeMessage} ok={noticeOk}/>
    {view==="overview"&&<>
     <div className="admin-metrics" aria-label="Key numbers">{stats.map(([label,value,target])=><a key={label} href={url(target)}><span>{label}</span><strong>{value}</strong><ArrowRight size={16} aria-hidden="true"/></a>)}</div>
     {revisions.length>0&&<p className="mutedbox faculty-revision-banner" role="status"><strong>{revisions.length} course proposal{revisions.length===1?" needs":"s need"} revision.</strong> <a className="textlink" href={url("proposals")}>Review feedback and submit an update</a></p>}
     {assignments.length===0&&proposals.length===0&&<p className="mutedbox">No batches are assigned to you yet, and you have not submitted a course proposal. Start with a proposal or check back after an administrator assigns a batch.</p>}
     <section className="portal-section"><h2>Quick actions</h2><div className="admin-quick-grid">{actions.map(({label,help,view,icon:Icon})=><a className="panel admin-quick-card" href={url(view)} key={view}><span className="admin-icon"><Icon size={19} aria-hidden="true"/></span><span><strong>{label}</strong><small>{help}</small></span><ArrowRight size={16} aria-hidden="true"/></a>)}</div></section>
     {faculty.bio&&<section className="panel portal-panel" aria-label="My faculty bio"><h2>My bio</h2><p>{faculty.bio}</p><a className="textlink" href={url("profile")}>View profile</a></section>}
    </>}
    {view==="guidelines"&&<FacultyGuidelines/>}
    {view==="profile"&&<div className="faculty-profile-grid">
     <section className="panel formpanel faculty-profile-card" aria-labelledby="faculty-profile-name">
      <div className="faculty-profile-heading">
       <span className="admin-icon"><UserRound size={22} aria-hidden="true"/></span>
       <div><h3 id="faculty-profile-name">{faculty.name}</h3><p>{faculty.designation} · {faculty.department}</p></div>
      </div>
      <dl className="faculty-profile-details">
       <div><dt>Sign-in email</dt><dd>{signedInEmail}</dd></div>
       {account?.username&&<div><dt>Username</dt><dd>{account.username}</dd></div>}
       <div><dt>Qualification</dt><dd>{faculty.qualification||"Not provided"}</dd></div>
      </dl>
      {faculty.bio&&<div className="faculty-profile-bio"><h4>About me</h4><p>{faculty.bio}</p></div>}
      <p className="faculty-profile-note">Contact the administrator to update your faculty details.</p>
     </section>
     <ReminderContactForm role="faculty" contact={reminderContact}/>
    </div>}
  {view==="teaching"&&<section className="portal-section" id="assigned"><h2>My assigned batches</h2>
   {assignments.length?assignments.map((a,i)=>{
    const c=courses.find(x=>x.slug===a.slug),done=new Set(progress.filter(x=>x.slug===a.slug&&x.batch===a.batch).map(x=>x.day)),percent=done.size*20;
    const ids=idMap?.get(a.slug);
    const batchId=ids?formatBatchCode(ids.courseId,a.batch,c?.schedule):a.batch;
    const finalMat=materials[i].find(m=>m.day===6);
    const students=studentLearning[i]??[];
    return <article className="panel portal-panel faculty-batch-card" key={a.slug+"/"+a.batch}>
     <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:8,marginBottom:6}}>
      <span className="k-pill mono-outline">{ids?`${ids.courseId} · ${batchId}`:`Batch ${a.batch}`}</span>
      <span className="k-pill">{done.size} of 5 days complete · {rosters[i].enrolled} enrolled</span>
     </div>
     <h3>{c?.title??a.slug}</h3><p>{ids?<>Course ID <code>{ids.courseId}</code> · Batch ID <code>{batchId}</code> · </>:null}Batch {a.batch} · <strong>{percent}% complete</strong> · {5-done.size} classes remaining · {rosters[i].enrolled} enrolled student{rosters[i].enrolled===1?"":"s"}</p>
     <progress max={100} value={percent} aria-label={(c?.title??a.slug)+" completion"}/>
     <div className="panel" style={{padding:"14px 16px",margin:"12px 0",background:"var(--surface-2)"}} aria-label="Before you start checklist">
      <strong style={{display:"block",fontSize:13.5,marginBottom:8}}>Before you start</strong>
      <ul className="k-readiness-list" style={{margin:0}}>
       <li><span className={"k-check-badge"+(sessions[i].some(s=>s.live_url)?"":" alert")} aria-hidden="true">{sessions[i].some(s=>s.live_url)?"✓":"!"}</span><span>{sessions[i].filter(s=>s.live_url).length} of 5 class links scheduled</span></li>
       <li><span className={"k-check-badge"+(materials[i].some(m=>m.slides_url)?"":" alert")} aria-hidden="true">{materials[i].some(m=>m.slides_url)?"✓":"!"}</span><span>{materials[i].filter(m=>m.slides_url).length} slide decks uploaded</span></li>
       <li><span className={"k-check-badge"+(tests[i].length>0?"":" alert")} aria-hidden="true">{tests[i].length>0?"✓":"!"}</span><span>{tests[i].length} daily proctored {tests[i].length===1?"test":"tests"} ready</span></li>
      </ul>
     </div>
     <ul className="portal-checklist faculty-day-list">{teachingDays.map(day=>{
      const slot=sessions[i][day-1],complete=done.has(day),dayState=sessionState(slot,complete),dayMat=materials[i].find(m=>m.day===day);
      return <li className="faculty-day-card" data-state={dayState} data-complete={complete?"yes":"no"} key={day}><strong>{complete?"✓ ":""}Day {day} · {c?.days[day-1]?.[0]??"Class"}</strong><span>{slot.starts_at?formatClassTime(slot.starts_at)+" IST":"Not scheduled"} · {complete?"Completed":"Remaining"}</span>
       <form method="post" action="/forms/faculty/progress"><input type="hidden" name="slug" value={a.slug}/><input type="hidden" name="batch" value={a.batch}/><input type="hidden" name="day" value={day}/><button className="btn secondary" name="done" value={complete?"no":"yes"}>{complete?"Undo completion":"Mark complete"}</button></form>
       <small>{dayState==="live"?"Live now":dayState==="completed"?"Class finished":"Upcoming"} · {rosters[i].perDay[day-1]}/{rosters[i].enrolled} attended</small>
       {slot.live_url&&<a className="textlink" href={slot.live_url} target="_blank" rel="noopener noreferrer">Open meeting link</a>}
       {(dayMat?.resource_url||dayMat?.assignment_url)&&<small>{dayMat.resource_url&&<a className="textlink" href={dayMat.resource_url} target="_blank" rel="noopener noreferrer">{dayMat.resource_title||"Resource"}</a>}{dayMat.resource_url&&dayMat.assignment_url?" · ":""}{dayMat.assignment_url&&<a className="textlink" href={dayMat.assignment_url} target="_blank" rel="noopener noreferrer">{dayMat.assignment_title||"Assignment"}</a>}</small>}
       <details className="portal-details"><summary>{slot.live_url?"Meeting link added · edit":"Add meeting link / schedule"}</summary>
        <form method="post" action="/forms/faculty/session" className="portal-fields">
         <input type="hidden" name="slug" value={a.slug}/><input type="hidden" name="batch" value={a.batch}/><input type="hidden" name="day" value={day}/>
         <label>Start date and time (IST)<input type="datetime-local" name="start" defaultValue={slot.starts_at}/></label>
         <label>End date and time (IST)<input type="datetime-local" name="end" defaultValue={slot.ends_at}/></label>
         <label>Meeting HTTPS link<input type="url" name="live" maxLength={1500} defaultValue={slot.live_url} placeholder="https://meet.google.com/…"/></label>
         <label>Recording HTTPS link (optional)<input type="url" name="replay" maxLength={1500} defaultValue={slot.replay_url} placeholder="https://…"/></label>
         <p className="mutedbox">Enter start and end times when adding a meeting link. Enrolled students see the saved link in their course timeline. Clear fields to remove the schedule or link.</p>
         <button className="btn secondary">Save meeting and schedule</button>
        </form>
       </details>
       <details className="portal-details"><summary>{dayMat?.slides_url?"Slides added · edit":"Add lecture slides"}</summary>
        <form method="post" action="/forms/faculty/slides" className="portal-fields"><input type="hidden" name="slug" value={a.slug}/><input type="hidden" name="batch" value={a.batch}/><input type="hidden" name="day" value={day}/>
         <label>Slides title<input name="slidesTitle" maxLength={120} defaultValue={dayMat?.slides_title??""} placeholder="Day 1 slides"/></label>
         <label>Slides HTTPS link (PPT, PDF or Google Slides)<input name="slidesUrl" type="url" maxLength={1200} defaultValue={dayMat?.slides_url??""} placeholder="https://…"/></label>
         <p className="mutedbox">{dayState==="completed"?"Class is finished, so enrolled students can open these slides now.":"Students see these slides only after this class day ends."} Clear both fields to remove them.</p>
         <button className="btn secondary">Save slides</button></form>
       </details>
       {dayMat?.slides_url&&<small>{dayState==="completed"?"Slides unlocked for students":"Slides locked until class ends"}</small>}
       {(()=>{const t=tests[i].find(x=>x.day===day),stat=perf[i].get(day);return <details className="portal-details"><summary>{t?"Day "+day+" test · "+(stat?stat.submitted+" submitted · average "+stat.average+"%"+(stat.flagged?" · "+stat.flagged+" with violations":""):"no submissions yet")+" · edit":"Add Day "+day+" test"}</summary>
        <form method="post" action="/forms/faculty/assessment" className="portal-fields"><input type="hidden" name="slug" value={a.slug}/><input type="hidden" name="batch" value={a.batch}/><input type="hidden" name="day" value={day}/>
         <label>Test title<input name="title" maxLength={120} defaultValue={t?.title??""} placeholder={"Day "+day+" quick test"}/></label>
         <label>Pass mark (%)<input name="pass" type="number" min={0} max={100} defaultValue={t?.pass_percent??50}/></label>
         <label>Time limit (minutes)<input name="minutes" type="number" min={1} max={180} defaultValue={t?.duration_minutes??30}/></label><PenaltyField slug={a.slug} batch={a.batch} day={day}/>
         <label>Questions<textarea name="questions" rows={10} spellCheck={false} defaultValue={t?formatQuestions(t.questions):""} placeholder={"Q: What does HTML stand for?\nA) HyperText Markup Language\nB) High Text Machine Language\nAnswer: A\n\nQ: Next question…"}/></label>
         <p className="mutedbox">One block per question, separated by a blank line. Options A), B), C)… and an Answer line. Students take the test once, in a proctored full-screen window, after the class ends; it is graded automatically. Clear title and questions to remove it.</p>
         <button className="btn secondary">Save test</button></form></details>;})()}
      </li>;
     })}</ul>
     {finalMat?.assignment_url&&<p className="mutedbox"><strong>Final assessment (CodeChef):</strong> <a className="textlink" href={finalMat.assignment_url} target="_blank" rel="noopener noreferrer">{finalMat.assignment_title||"Open final assessment"}</a> · Unlocks for students after all 5 classes finish.</p>}
     <details className="portal-details"><summary>Enrolled students, attendance &amp; results ({students.length})</summary>
      {students.length?<div className="student-table-wrap tablewrap faculty-table-wrap" role="region" aria-label="Enrolled students attendance and results" tabIndex={0}>
       <table className="tablewrap faculty-table"><thead><tr><th scope="col">Student</th><th scope="col">Attendance</th><th scope="col">Day tests</th><th scope="col">Final result</th></tr></thead><tbody>
        {students.map(st=><tr key={st.id}>
         <td><strong>{st.name}</strong><br/><small>{st.email}</small></td>
         <td>{st.attendance.length}/5 days{st.attendance.length>0?<><br/><small>Days {st.attendance.join(", ")}</small></>:null}</td>
         <td>{st.taken}/{tests[i].length}{st.avg!==null?" · "+st.avg+"% avg":""}{st.violations>0?" · "+st.violations+" violations":""}</td>
         <td>{st.result.replaceAll("_"," ")}{st.score!==null?" · "+st.score+"%":""}{st.certificate_id?" · Certified":""}</td>
        </tr>)}
       </tbody></table>
      </div>:<p className="mutedbox">No enrolled students in this batch yet.</p>}
     </details>
    </article>;
   }):<p className="mutedbox">No batches assigned yet. Approved courses and batches assigned by the administrator will appear here.</p>}
  </section>}
  {view==="proposals"&&<section className="portal-section" id="proposals">
   <section className="panel formpanel" aria-labelledby="submission-form-title">
    <h3 id="submission-form-title">Faculty Course Submission Form</h3>
    <p>Download the fillable form to prepare your proposal. Submit your assignment list as a separate PDF.</p>
    <a className="btn secondary" href="/faculty/course-submission-form">Download fillable PDF</a>
   </section>
   {proposals.length>0?<div className="grid">{proposals.map(p=>{const liveCourse=courses.find(c=>c.slug===proposalSlug(p.id));return <article className="panel portal-panel faculty-proposal-card" key={p.id}><h3>{p.title}</h3><p>{p.track} · {p.format==="exclusive"?"Exclusive":"Regular"} · {proposalStatuses[p.status]??p.status}</p>{p.revision_note&&<p className="mutedbox faculty-revision-note"><strong>Revision note:</strong> {p.revision_note}</p>}{p.status==="approved"&&(liveCourse?.visibility==="published"?<a className="textlink" href={"/courses/"+proposalSlug(p.id)}>View course</a>:<small>Approved (currently {liveCourse?.visibility??"draft"} in catalogue)</small>)}<details className="portal-details"><summary>Submitted syllabus</summary><p>{p.summary}</p><ol>{(JSON.parse(p.days) as [string,string][]).map(([topic,lab],i)=><li key={i}>{topic} — {lab}</li>)}</ol>{p.syllabus_url&&<a className="textlink" href={p.syllabus_url} target="_blank" rel="noopener noreferrer">Open syllabus document</a>}</details></article>;})}</div>:<p className="mutedbox">No course proposals submitted yet. Use the form below to submit a five-session syllabus for administrator review.</p>}
   <form className="panel formpanel faculty-proposal-form" action="/forms/faculty/proposal" method="post" encType="multipart/form-data">
    <header className="faculty-proposal-heading">
     <div><h3>Submit a new or revised course</h3><p>An administrator reviews your proposal before it appears in the catalogue.</p></div>
     <span className="faculty-course-duration">Duration as submitted</span>
    </header>
    <section className="faculty-proposal-part" aria-labelledby="faculty-course-details">
     <h4 id="faculty-course-details">Course details</h4>
     <div className="portal-fields">
      <label>Course title<input name="title" required minLength={2} maxLength={100}/></label>
      <label>Subject track<select name="track">{TRACKS.map(t=><option key={t}>{t}</option>)}</select></label>
      <label>Course format<select name="format"><option value="regular">Regular</option><option value="exclusive">Exclusive</option></select></label>
      <label>Level or prerequisites<input name="level" required minLength={2} maxLength={80}/></label>
     </div>
     <label>Course summary<textarea name="summary" required minLength={2} maxLength={450} rows={3}/></label>
     <label>Learning outcome or final project<textarea name="outcome" required minLength={2} maxLength={300} rows={3}/></label>
     <label>Tools and resources<input name="tools" required minLength={2} maxLength={250}/></label>
    </section>
    <section className="faculty-proposal-part" aria-labelledby="faculty-session-plan">
     <h4 id="faculty-session-plan">Session plan</h4>
     <p>Plan a lecture and a practical activity for each session.</p>
     <div className="faculty-session-plan">{teachingDays.map(day=><fieldset key={day}>
      <legend>Day {day}</legend>
      <div className="portal-fields">
       <label>Lecture topics<input name={"topic"+day} required minLength={2} maxLength={140}/></label>
       <label>Practical or class activity<textarea name={"practical"+day} required minLength={2} maxLength={320} rows={2}/></label>
      </div>
     </fieldset>)}</div>
    </section>
    <section className="faculty-proposal-part" aria-labelledby="faculty-proposal-syllabus">
     <h4 id="faculty-proposal-syllabus">Supporting syllabus (optional)</h4>
     <p>Upload a PDF up to 2 MB or share an HTTPS link.</p>
     <div className="portal-fields">
      <label>Syllabus PDF<input name="syllabus" type="file" accept="application/pdf,.pdf"/></label>
      <label>Syllabus link<input name="syllabusUrl" type="url" placeholder="https://…" maxLength={700}/></label>
     </div>
    </section>
    <div className="faculty-proposal-actions"><button className="btn primary"><ClipboardPlus size={17} aria-hidden="true"/> Submit for review</button></div>
   </form>
  </section>}
  {view==="income"&&<section className="portal-section" id="income"><h2>Faculty income</h2><p>Amounts recorded by the administrator. This dashboard does not send payments.</p>
   <Stats items={[["Earned",money(income)],["Paid",money(paid)],["Outstanding",money(income-paid)]]}/>
   <FacultyPayoutBank id={faculty.id} status={p.bankStatus}/>
   {await (await import("@/app/admin/reports-link")).PayoutStatementLink()}
   {assignments.length>0?<ul className="panel portal-checklist faculty-ledger-list">{assignments.map(a=><li key={a.slug+"/"+a.batch}><strong>{courses.find(c=>c.slug===a.slug)?.title??a.slug} · {a.batch}</strong><span>{money(a.earned)} earned · {money(a.paid)} paid</span></li>)}</ul>:<p className="mutedbox">No assigned batches with recorded income yet.</p>}
   <h3>Income record history</h3>
   {payouts.length>0?<ul className="panel portal-checklist faculty-ledger-list">{payouts.map((entry,i)=><li key={entry.created_at+"-"+i}><strong>{courses.find(c=>c.slug===entry.slug)?.title??entry.slug} · {entry.batch}</strong><span>{entry.created_at.slice(0,10)} · Earned {money(entry.earned_before)} → {money(entry.earned_after)} · Paid {money(entry.paid_before)} → {money(entry.paid_after)}</span></li>)}</ul>:<p className="mutedbox">No income updates recorded yet.</p>}
  </section>}
   </div>
  </div>
 </div></Frame>;
}
