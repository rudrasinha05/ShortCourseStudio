"use client";
import {useState} from "react";
import {BatchScheduleFields} from "../batch-schedule-fields";

export type LaunchCourse={slug:string;title:string;batch:string;status:string;feeText:string};
export type LaunchFaculty={id:string;name:string;email:string};
const steps=["Course","Applications","Seats & fee","Faculty & class"];

// One guided form for starting an application round (a new batch). All steps stay in the page (hidden, not removed) so every value is posted.
export function LaunchWizard({courses,faculty,preset}:{courses:LaunchCourse[];faculty:LaunchFaculty[];preset?:string}){
 const [step,setStep]=useState(0);
 const [slug,setSlug]=useState(courses.find(c=>c.slug===preset)?.slug??courses[0]?.slug??"");
 const [action,setAction]=useState("new");
 const [open,setOpen]=useState("no");
 const [err,setErr]=useState("");
 const course=courses.find(c=>c.slug===slug);
 const blocked=course?.status==="open";
 const next=()=>{
  setErr("");
  if(step===0&&blocked){setErr("This course has an open batch. Close its applications first, then launch the next batch.");return;}
  if(step===1&&action==="new"){
   const f=document.getElementById("launch-wizard") as HTMLFormElement|null;
   const read=(n:string)=>((f?.elements.namedItem(n) as HTMLInputElement|null)?.value??"").trim();
   const close=read("closesAt"),opens=read("opensAt");
   if(!close){setErr("Set the date applications close. Every batch is an application round with an open and a close date.");return;}
   if(open==="no"&&!opens){setErr("Choose the date applications open, or pick Right now.");return;}
   if(open==="no"&&opens>=close){setErr("Applications must close after they open.");return;}
  }
  setStep(s=>Math.min(3,s+1));
 };
 return <form id="launch-wizard" method="post" action="/admin/batches/action" className="lw">
  <input type="hidden" name="op" value="launch"/><input type="hidden" name="slug" value={slug}/><input type="hidden" name="batch" value={course?.batch??""}/>
  <ol className="lw-steps" aria-label="Application round steps">{steps.map((s,i)=><li key={s} className={i===step?"on":i<step?"done":""}><button type="button" onClick={()=>i<=step&&setStep(i)} aria-current={i===step?"step":undefined}><span>{i+1}</span>{s}</button></li>)}</ol>
  <div className="lw-pane" hidden={step!==0}>
   <label>Course<select value={slug} onChange={e=>setSlug(e.target.value)}>{courses.map(c=><option key={c.slug} value={c.slug}>{c.title} · now {c.batch} ({c.status})</option>)}</select></label>
   <label>What do you want to do<select name="batchAction" value={action} onChange={e=>setAction(e.target.value)}><option value="new">Create a new batch</option><option value="restore">Restore a previous batch</option></select></label>
   <label>Batch ID {action==="new"?"(optional)":"(required)"}<input name="nextBatch" maxLength={30} pattern="[a-z0-9][a-z0-9\-]{0,29}" placeholder={action==="new"?"Leave blank to generate":"e.g. batch-1"}/></label>
   {blocked&&<p className="lw-warn" role="note">This course&apos;s current batch is open. Close applications first.</p>}
  </div>
  <div className="lw-pane" hidden={step!==1}>
   <label>Applications open<select name="openApplications" value={open} onChange={e=>setOpen(e.target.value)}><option value="no">On a date I choose</option><option value="yes">Right now</option></select></label>
   {open==="no"&&<label>Applications open on (IST)<input type="datetime-local" name="opensAt"/></label>}
   <label>Applications close on (IST)<input type="datetime-local" name="closesAt"/><small className="admin-field-hint">Students see a countdown in the last 2 days.</small></label>
   <p className="lw-hint">{action==="new"?"Every batch is an application round, so both dates are needed. The class start date is added later, after applications close.":"Restoring an old batch keeps its saved dates. Dates here are optional."}</p>
  </div>
  <div className="lw-pane" hidden={step!==2}>
   <label>Course fee in rupees (blank = default {course?.feeText})<input type="number" name="fee" min={1} max={999999.99} step=".01"/></label>
   <label>Seat limit (0 = unlimited)<input type="number" name="applicationLimit" min={0} max={100000} defaultValue={0}/></label>
   <label>Minimum students to run (optional)<input name="minStudents" inputMode="numeric" maxLength={5}/></label>
   <label>New online checkout<select name="paymentPaused" defaultValue="no"><option value="no">Allow</option><option value="yes">Pause</option></select></label>
  </div>
  <div className="lw-pane" hidden={step!==3}>
   <label>Faculty<select name="faculty" defaultValue=""><option value="">Assign later</option>{faculty.map(f=><option key={f.id} value={f.id}>{f.name} ({f.email})</option>)}</select></label>
   <fieldset className="lw-auto"><legend>Class details (optional, add after applications close)</legend><BatchScheduleFields schedule="" mode=""/></fieldset>
   <fieldset className="lw-auto"><legend>Automation</legend>
    <label className="lw-check"><input type="checkbox" name="autoClose" value="1" defaultChecked/> Close admission when the batch starts</label>
    <label className="lw-check"><input type="checkbox" name="autoComplete" value="1" defaultChecked/> Mark completed 24 hours after the last class</label>
   </fieldset>
   <p className="lw-hint">This starts a new application round for <strong>{course?.title}</strong>. Old applications and student access stay on their own batch.</p>
  </div>
  {err&&<p className="bo-error" role="alert">{err}</p>}
  <div className="lw-nav">
   <button type="button" className="btn secondary" onClick={()=>{setErr("");setStep(s=>Math.max(0,s-1));}} disabled={step===0}>Back</button>
   {step<3?<button type="button" className="btn primary" onClick={next}>Next</button>:<button type="submit" className="btn primary" disabled={blocked}>Start application round</button>}
  </div>
 </form>;
}
