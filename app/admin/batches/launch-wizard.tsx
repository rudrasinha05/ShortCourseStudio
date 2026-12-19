"use client";
import {useState} from "react";
import {BatchScheduleFields} from "../batch-schedule-fields";

export type LaunchCourse={slug:string;title:string;batch:string;status:string;feeText:string};
export type LaunchFaculty={id:string;name:string;email:string};
const steps=["Course","Schedule","Seats & fee","Go live"];

// One guided form for launching a batch. All steps stay in the page (hidden, not removed) so every value is posted.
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
   const v=(f?.elements.namedItem("batchStart") as HTMLInputElement|null)?.value;
   if(!v){setErr("Choose the start date and time of the batch.");return;}
  }
  setStep(s=>Math.min(3,s+1));
 };
 return <form id="launch-wizard" method="post" action="/admin/batches/action" className="lw">
  <input type="hidden" name="op" value="launch"/><input type="hidden" name="slug" value={slug}/><input type="hidden" name="batch" value={course?.batch??""}/>
  <ol className="lw-steps" aria-label="Launch steps">{steps.map((s,i)=><li key={s} className={i===step?"on":i<step?"done":""}><button type="button" onClick={()=>i<=step&&setStep(i)} aria-current={i===step?"step":undefined}><span>{i+1}</span>{s}</button></li>)}</ol>
  <div className="lw-pane" hidden={step!==0}>
   <label>Course<select value={slug} onChange={e=>setSlug(e.target.value)}>{courses.map(c=><option key={c.slug} value={c.slug}>{c.title} · now {c.batch} ({c.status})</option>)}</select></label>
   <label>What do you want to do<select name="batchAction" value={action} onChange={e=>setAction(e.target.value)}><option value="new">Create a new batch</option><option value="restore">Restore a previous batch</option></select></label>
   <label>Batch ID {action==="new"?"(optional)":"(required)"}<input name="nextBatch" maxLength={30} pattern="[a-z0-9][a-z0-9\-]{0,29}" placeholder={action==="new"?"Leave blank to generate":"e.g. batch-1"}/></label>
   {blocked&&<p className="lw-warn" role="note">This course&apos;s current batch is open. Close applications first.</p>}
  </div>
  <div className="lw-pane" hidden={step!==1}><BatchScheduleFields schedule="" mode=""/></div>
  <div className="lw-pane" hidden={step!==2}>
   <label>Course fee in rupees (blank = default {course?.feeText})<input type="number" name="fee" min={1} max={999999.99} step=".01"/></label>
   <label>Seat limit (0 = unlimited)<input type="number" name="applicationLimit" min={0} max={100000} defaultValue={0}/></label>
   <label>Application deadline (IST)<input type="datetime-local" name="closesAt"/></label>
   <label>Minimum students to run (optional)<input name="minStudents" inputMode="numeric" maxLength={5}/></label>
   <label>New online checkout<select name="paymentPaused" defaultValue="no"><option value="no">Allow</option><option value="yes">Pause</option></select></label>
  </div>
  <div className="lw-pane" hidden={step!==3}>
   <label>Faculty<select name="faculty" defaultValue=""><option value="">Assign later</option>{faculty.map(f=><option key={f.id} value={f.id}>{f.name} ({f.email})</option>)}</select></label>
   <label>Applications<select name="openApplications" value={open} onChange={e=>setOpen(e.target.value)}><option value="no">Keep closed (draft)</option><option value="yes">Announce and open now</option></select></label>
   {open==="no"&&<label>Open by itself at (IST, optional)<input type="datetime-local" name="opensAt"/></label>}
   <fieldset className="lw-auto"><legend>Automation</legend>
    <label className="lw-check"><input type="checkbox" name="autoClose" value="1" defaultChecked/> Close admission when the batch starts</label>
    <label className="lw-check"><input type="checkbox" name="autoComplete" value="1" defaultChecked/> Mark completed 24 hours after the last class</label>
   </fieldset>
   <p className="lw-hint">Launch creates the batch for <strong>{course?.title}</strong>. Old applications and student access stay on their own batch.</p>
  </div>
  {err&&<p className="bo-error" role="alert">{err}</p>}
  <div className="lw-nav">
   <button type="button" className="btn secondary" onClick={()=>{setErr("");setStep(s=>Math.max(0,s-1));}} disabled={step===0}>Back</button>
   {step<3?<button type="button" className="btn primary" onClick={next}>Next</button>:<button type="submit" className="btn primary" disabled={blocked}>Launch batch</button>}
  </div>
 </form>;
}
