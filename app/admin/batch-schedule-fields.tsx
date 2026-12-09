"use client";
import {CalendarDays} from "lucide-react";
import {useCallback,useEffect,useRef,useState} from "react";
import {deliveryModes,readBatchStart,readDeliveryMode} from "@/lib/batch-schedule";

export function BatchScheduleFields({schedule,mode}:{schedule:string;mode:string}){
 const start=readBatchStart(schedule),oldMode=readDeliveryMode(mode);
 const [delivery,setDelivery]=useState<string>(oldMode.delivery);
 const input=useRef<HTMLInputElement>(null);
 const openPicker=()=>{
  const field=input.current;
  if(!field)return;
  field.focus();
  try{field.showPicker?.();}catch{/* The native control stays usable without showPicker. */}
 };
 return <div className="admin-batch-schedule">
  <input type="hidden" name="structuredSchedule" value="1"/>
  <div className="portal-fields">
   <div className="admin-date-field">
    <label>Batch starts (IST)<input type="datetime-local" name="batchStart" ref={input} defaultValue={start} min="2000-01-01T00:00" max="2099-12-31T23:59"/></label>
    <button type="button" className="btn secondary" onClick={openPicker}><CalendarDays size={16} aria-hidden="true"/> Pick date &amp; time</button>
   </div>
   <label>Delivery mode<select name="deliveryMode" value={delivery} onChange={e=>setDelivery(e.target.value)}><option value="">Choose a mode</option>{deliveryModes.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
  </div>
  {schedule&&!start&&<p className="mutedbox">Current schedule: {schedule}. Pick a date and time to replace it.</p>}
  {mode&&!oldMode.delivery&&<p className="mutedbox">Current delivery: {mode}. Choose a mode to replace it.</p>}
  <label hidden={delivery!=="offline"&&delivery!=="hybrid"} className={delivery==="offline"||delivery==="hybrid"?undefined:"admin-venue-hidden"}>Campus venue (optional)<input name="venue" maxLength={70} defaultValue={oldMode.venue}/></label>
 </div>;
}

type ChecklistProps={
 formId:string;courseTitle:string;courseId:string;currentBatch:string;currentBatchId:string;
 visibility:string;currentStatus:string;suggestedBatch:string;defaultFeeText:string;
 needsInstructor:boolean;activeFacultyCount:number;
};
type ChecklistSnapshot={
 batchAction:string;targetBatch:string;hasStart:boolean;delivery:string;fee:string;limit:string;
 closesAt:string;facultyName:string;openNow:boolean;
};

export function LaunchBatchChecklist({
 formId,courseTitle,courseId,currentBatch,currentBatchId,visibility,currentStatus,suggestedBatch,defaultFeeText,needsInstructor,activeFacultyCount,
}:ChecklistProps){
 const [snap,setSnap]=useState<ChecklistSnapshot>({
  batchAction:"new",targetBatch:suggestedBatch,hasStart:false,delivery:"",fee:"",limit:"0",
  closesAt:"",facultyName:"",openNow:false,
 });
 const sync=useCallback(()=>{
  const form=document.getElementById(formId) as HTMLFormElement|null;
  if(!form)return;
  const field=(name:string)=>form.elements.namedItem(name) as HTMLInputElement|HTMLSelectElement|null;
  const batchAction=field("batchAction")?.value||"new";
  const rawBatch=field("nextBatch")?.value.trim()||"";
  const hasStart=!!field("batchStart")?.value.trim();
  const delivery=field("deliveryMode")?.value||"";
  const fee=field("fee")?.value.trim()||"";
  const limit=field("applicationLimit")?.value.trim()||"";
  const closesAt=field("closesAt")?.value.trim()||"";
  const fac=field("faculty") as HTMLSelectElement|null;
  const facultyName=fac&&fac.selectedIndex>0?fac.options[fac.selectedIndex].text:"";
  const openNow=field("openApplications")?.value==="yes";
  setSnap({
   batchAction,
   targetBatch:rawBatch||(batchAction==="new"?suggestedBatch:""),
   hasStart,delivery,fee,limit,closesAt,facultyName,openNow,
  });
 },[formId,suggestedBatch]);
 useEffect(()=>{
  const form=document.getElementById(formId);
  if(!form)return;
  const onUpdate=()=>sync();
  form.addEventListener("input",onUpdate);
  form.addEventListener("change",onUpdate);
  const raf=requestAnimationFrame(sync);
  return()=>{form.removeEventListener("input",onUpdate);form.removeEventListener("change",onUpdate);cancelAnimationFrame(raf);};
 },[formId,sync]);

 const batchReady=!!snap.targetBatch&&snap.targetBatch!==currentBatch;
 const scheduleReady=snap.batchAction==="restore"||(snap.hasStart&&!!snap.delivery);
 const feeReady=true;
 const openBlocked=snap.openNow&&(visibility!=="published"||!scheduleReady||(needsInstructor&&!snap.facultyName));
 const readyCount=[true,batchReady,scheduleReady,feeReady,!openBlocked].filter(Boolean).length;

 return <fieldset className="admin-fieldset" aria-live="polite">
  <legend>Launch readiness checklist ({readyCount}/5 core checks ready)</legend>
  <ul className="portal-checklist">
   <li><strong>Course</strong><span>Ready · {courseTitle} (Course ID: <code>{courseId}</code>{visibility!=="published"?" · hidden in "+visibility+" — publish to open":""})</span></li>
   <li><strong>Batch ID &amp; scope</strong><span>{batchReady?"Ready":"Enter a target batch ID"} · {snap.batchAction==="restore"?"Restore":"New batch"} <code>{(snap.targetBatch||"auto").toUpperCase()}</code> (archives {currentBatchId} / {currentBatch})</span></li>
   <li><strong>Schedule &amp; delivery</strong><span>{scheduleReady?(snap.hasStart&&snap.delivery?"Ready · Start date and "+snap.delivery+" delivery set":"Using saved schedule from restored batch"):"Pick a batch start date and delivery mode"+(snap.openNow?" before opening":"")}</span></li>
   <li><strong>Fee, seats &amp; deadline</strong><span>{snap.fee?"₹"+snap.fee:"Default "+defaultFeeText} · {snap.limit&&snap.limit!=="0"?snap.limit+" seats":"Unlimited seats"} · {snap.closesAt?"Closes "+snap.closesAt.replace("T"," ")+" IST":"No deadline"}</span></li>
   <li><strong>Faculty</strong><span>{snap.facultyName?"Assigned · "+snap.facultyName:activeFacultyCount?(needsInstructor?"Required before opening":"Optional · assign now or later"):"No active faculty yet"}</span></li>
   <li><strong>Admissions</strong><span>{currentStatus==="open"?"Close the current open batch first before launching":snap.openNow?(openBlocked?"Blocked — publish course and complete schedule"+(needsInstructor?" and faculty":"")+" to open":"Will open applications immediately on launch"):"Will launch as draft (applications locked)"}</span></li>
  </ul>
 </fieldset>;
}
