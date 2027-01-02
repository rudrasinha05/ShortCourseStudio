import "../../batch-ops/batch-ops.css";
import {assignableFaculty} from "@/lib/expert";
import "../../s3-admin.css";
import "../batches.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {batchIsLive,db,enrolledSql,getCourses,isAdminIdentity} from "@/lib/enrollment";
import {portalRoleHeader} from "@/lib/portal-session";
import {adminDashboard} from "@/lib/portals";
import {getMaterials} from "@/lib/admin-controls";
import {getClassSessions,getSharedClassLink} from "@/lib/class-sessions";
import {courseDayCount,dayList,FINAL_DAY} from "@/lib/course-days";
import {getAssessments} from "@/lib/assessments";
import {TestBuilder} from "@/app/test-builder";
import {PenaltyField} from "@/app/penalty-field";
import {DayTabs} from "@/app/day-tabs";
import {batchReadiness} from "@/lib/batch-readiness";
import {rescheduleHistory} from "@/lib/batch-reschedule";
export const dynamic="force-dynamic";
export const metadata={title:"Batch room",robots:{index:false,follow:false},referrer:"same-origin" as const};
type Q={[k:string]:string|undefined};
const safeJson=(t:string):{schedule?:string}=>{try{return JSON.parse(t)}catch{return {}}};

// One room per batch: its students, class schedule, resources and slides, and certificates.
export default async function BatchRoom({searchParams}:{searchParams:Promise<Q>}){
  const h=await headers(),q=await searchParams;
  if(!(h.get(portalRoleHeader)==="admin"&&isAdminIdentity(h)))redirect("/admin/login");
  const slug=q.course??"",batch=q.batch??"";
  const course=(await getCourses()).find(c=>c.slug===slug);
  if(!course||!await batchIsLive(slug,batch))notFound();
  const d=db();
  const [students,sessions,shared,materials,dayCount,passed,tests]=await Promise.all([
    d.prepare("SELECT id,name,email,college,payment_state,review_state FROM applications WHERE slug=? AND batch=? AND review_state<>'declined' ORDER BY name").bind(slug,batch).all<{id:string;name:string;email:string;college:string;payment_state:string;review_state:string}>().then(r=>r.results),
    getClassSessions(slug,batch,true),getSharedClassLink(slug,batch),getMaterials(slug,batch),courseDayCount(slug),
    d.prepare("SELECT SUM(CASE WHEN l.certificate_id IS NULL THEN 1 ELSE 0 END) AS waiting,SUM(CASE WHEN l.certificate_id IS NOT NULL THEN 1 ELSE 0 END) AS issued FROM applications a JOIN learning_records l ON l.application_id=a.id WHERE a.slug=? AND a.batch=? AND "+enrolledSql("a.")+" AND l.result='passed'").bind(slug,batch).first<{waiting:number|null;issued:number|null}>(),
    getAssessments(slug,batch),
  ]);
  const eligible=new Set((await assignableFaculty().catch(()=>[])).map(f=>f.id));
  const faculty=((await adminDashboard().catch(()=>null))?.faculty??[]).filter(f=>f.active&&eligible.has(f.id));
  const assigned=(await d.prepare("SELECT faculty_id FROM faculty_assignments WHERE slug=? AND batch=?").bind(slug,batch).first<{faculty_id:string}>())?.faculty_id??"";
  const ready=await batchReadiness(slug,batch).catch(()=>null),history=await rescheduleHistory(slug,batch).catch(()=>[]);
  const days=dayList(dayCount),mat=(day:number)=>materials.find(m=>m.day===day),ses=(day:number)=>(sessions as {day:number;starts_at:string;ends_at:string;live_url:string;replay_url:string}[]).find(s=>s.day===day);
  const final=mat(FINAL_DAY);
  const state=(await d.prepare("SELECT status FROM batch_archive WHERE slug=? AND batch=?").bind(slug,batch).first<{status:string}>())?.status??"current";
  return <Frame portalHeader={{role:"Admin",path:"/admin/batches/room",signedIn:true}}><div className="wrap portal batch-ops s3a-page-shell">
   <a className="textlink s3a-back-link" href={"/admin/batches?course="+slug+"#create-batch"}>Back to batches</a>
   <div className="s3a-page-head bm-head"><div className="s3a-page-head-copy"><span className="s3a-badge">Batch room</span><h1>{course.title} · {batch.toUpperCase()}</h1>
    <p>{students.length} student{students.length===1?"":"s"} · {course.mode||"Mode not set"} · {state==="completed"?"Completed":state==="running"?"Running":"Open for applications"}. Everything here is only for this batch.</p></div></div>
   {q.msg&&<p role={q.ok==="1"?"status":"alert"} className={q.ok==="1"?"bo-note":"bo-error"}>{q.msg}</p>}
   <section className="panel bo-card s3a-card" aria-labelledby="rm-students"><div className="s3a-card-head"><h2 id="rm-students">Students</h2></div>
    {students.length?<ul className="bm-feed log">{students.map(s=><li key={s.id}><span className="dot" aria-hidden="true"/><span>{s.name}<small>{s.email} · {s.college||"College not given"}</small></span></li>)}</ul>:<p className="bm-empty">No students yet.</p>}</section>
   {ready?.independent&&<p className="mutedbox" role="status">{ready.text}</p>}
   <section className="panel bo-card s3a-card" aria-labelledby="rm-resched"><div className="s3a-card-head"><h2 id="rm-resched">Reschedule this batch</h2></div>
    <p>Moves the start and class times. Students, payments and attendance stay as they are. Students and the instructor are told.</p>
    <form method="post" action="/admin/engagements/action" className="formpanel"><input type="hidden" name="op" value="reschedule"/><input type="hidden" name="to" value="room"/><input type="hidden" name="slug" value={slug}/><input type="hidden" name="batch" value={batch}/>
     <label>New batch start (IST, optional)<input type="datetime-local" name="start"/></label>
     <label>Reason<input name="reason" required maxLength={300}/></label>
     <button className="btn secondary" type="submit">Reschedule and notify</button></form>
    {history.length>0&&<><h3>Reschedule history</h3><ul className="portal-checklist">{history.map(x=>{const o=safeJson(x.old_schedule),n=safeJson(x.new_schedule);return <li key={x.id}><strong>{new Date(x.created_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"})} · {x.actor}</strong><span>{o.schedule||"No date"} → {n.schedule||"No date"}. Reason: {x.reason}</span></li>;})}</ul></>}
   </section>
   <section className="panel bo-card s3a-card" aria-labelledby="rm-fac"><div className="s3a-card-head"><h2 id="rm-fac">Instructor</h2></div>
    <form method="post" action="/admin/batches/room/action" className="formpanel"><input type="hidden" name="op" value="faculty"/><input type="hidden" name="slug" value={slug}/><input type="hidden" name="batch" value={batch}/>
     <label>Instructor of this batch<select name="faculty" defaultValue={assigned}><option value="">Not assigned</option>{faculty.map(f=><option key={f.id} value={f.id}>{f.name} ({f.email})</option>)}</select></label>
     <button className="btn secondary" type="submit">Save instructor</button></form></section>
   <section className="panel bo-card s3a-card" aria-labelledby="rm-sched"><div className="s3a-card-head"><h2 id="rm-sched">Class schedule</h2></div>
    <form method="post" action="/admin/batches/room/action" className="formpanel"><input type="hidden" name="op" value="sessions"/><input type="hidden" name="slug" value={slug}/><input type="hidden" name="batch" value={batch}/>
     <label>One class link for every day (optional, https://)<input name="sharedLive" type="url" defaultValue={shared} maxLength={1500}/></label>
     {days.map(day=>{const s=ses(day);return <fieldset key={day} className="lw-auto"><legend>Day {day}</legend>
      <label>Starts (IST)<input type="datetime-local" name={"start"+day} defaultValue={s?.starts_at??""}/></label>
      <label>Ends (IST)<input type="datetime-local" name={"end"+day} defaultValue={s?.ends_at??""}/></label>
      <label>Live class link (optional)<input type="url" name={"live"+day} defaultValue={s?.live_url??""} maxLength={1500}/></label>
      <label>Recording link (optional)<input type="url" name={"replay"+day} defaultValue={s?.replay_url??""} maxLength={1500}/></label></fieldset>;})}
     <button className="btn primary" type="submit">Save schedule</button></form></section>
   <section className="panel bo-card s3a-card" aria-labelledby="rm-res"><div className="s3a-card-head"><h2 id="rm-res">Resources, slides and recordings</h2></div>
    <p className="mutedbox">Upload PPT or PDF slides, add resource links and recording links for this batch only. Students of this batch see them in their dashboard.</p>
    <form method="post" action="/admin/batches/room/action" encType="multipart/form-data" className="formpanel"><input type="hidden" name="op" value="materials"/><input type="hidden" name="slug" value={slug}/><input type="hidden" name="batch" value={batch}/><input type="hidden" name="recordingFields" value="yes"/>
     {days.map(day=>{const m=mat(day);return <fieldset key={day} className="lw-auto"><legend>Day {day}</legend>
      <label>Resource title<input name={"resourceTitle"+day} defaultValue={m?.resource_title??""} maxLength={120}/></label>
      <label>Resource link (https://)<input type="url" name={"resourceUrl"+day} defaultValue={m?.resource_url??""}/></label>
      <label>Slides title<input name={"slidesTitle"+day} defaultValue={m?.slides_title??""} maxLength={120}/></label>
      <label>Slides file (PPT, PPTX or PDF){m?.slides_url&&<small> · a file is already saved; choose a new one to replace it</small>}<input type="file" name={"slidesFile"+day} accept=".ppt,.pptx,.pdf"/></label>
      {m?.slides_url&&<label className="bm-check"><input type="checkbox" name={"slidesRemove"+day} value="yes"/> Remove saved slides</label>}
      <label>Recording link (https://)<input type="url" name={"recordingUrl"+day} defaultValue={ses(day)?.replay_url??""}/></label></fieldset>;})}
     <fieldset className="lw-auto"><legend>Final assessment (CodeChef, optional)</legend>
      <label>Title<input name={"resourceTitle"+FINAL_DAY} defaultValue={final?.resource_title??""} maxLength={120}/></label>
      <label>Link<input type="url" name={"resourceUrl"+FINAL_DAY} defaultValue={final?.resource_url??""}/></label>
      <label>Assessment title<input name={"assignmentTitle"+FINAL_DAY} defaultValue={final?.assignment_title??""} maxLength={120}/></label>
      <label>Assessment link (codechef.com)<input type="url" name={"assignmentUrl"+FINAL_DAY} defaultValue={final?.assignment_url??""}/></label></fieldset>
     <button className="btn primary" type="submit">Save resources</button></form></section>
   <section className="panel bo-card s3a-card" aria-labelledby="rm-tests"><div className="s3a-card-head"><h2 id="rm-tests">Day tests</h2></div>
    <p className="mutedbox">Auto-graded multiple-choice tests that students of this batch take after each class.</p>
    <DayTabs name="day-tests" tabs={days.map(day=>{const t=tests.find(x=>x.day===day);return {key:String(day),label:"Day "+day,note:t?t.questions.length+" questions · "+t.duration_minutes+" min":"Not set",set:!!t};})} panels={days.map(day=>{const t=tests.find(x=>x.day===day);return <TestBuilder key={day} slug={slug} batch={batch} day={day} initial={{title:t?.title??"",pass:t?.pass_percent??50,minutes:t?.duration_minutes??30,questions:(t?.questions??[]).map(q=>({q:q.q,options:q.options,answer:q.answer}))}} extra={<PenaltyField slug={slug} batch={batch} day={day}/>}/>;})}/></section>
   <section className="panel bo-card s3a-card" aria-labelledby="rm-cert"><div className="s3a-card-head"><h2 id="rm-cert">Certificates</h2></div>
    <p className="mutedbox">{passed?.issued??0} issued · {passed?.waiting??0} passed and waiting. Certificates are numbered with this batch ID.</p>
    <form method="post" action="/admin/batches/room/action" className="formpanel"><input type="hidden" name="op" value="certificates"/><input type="hidden" name="slug" value={slug}/><input type="hidden" name="batch" value={batch}/>
     <button className="btn primary" type="submit" disabled={!(passed?.waiting)}>Issue certificates to passed students</button></form>
    {state==="running"&&<form method="post" action="/admin/batches/room/action" className="formpanel"><input type="hidden" name="op" value="complete"/><input type="hidden" name="slug" value={slug}/><input type="hidden" name="batch" value={batch}/>
     <p>When the last class is over, mark the batch completed. The room stays open for recordings and certificates.</p><button className="btn secondary" type="submit">Mark batch completed</button></form>}</section>
  </div></Frame>;
}
