"use client";
import {useState} from "react";

export type PickApplicant={id:string;name:string;email:string;college:string;createdAt:string};
export type PickFaculty={id:string;name:string;email:string};

// Pick paid students and put them into one new batch. "Select all" picks everyone shown by the current filters.
export function ApplicantPicker({slug,applicants,faculty}:{slug:string;applicants:PickApplicant[];faculty:PickFaculty[]}){
 const [chosen,setChosen]=useState<Set<string>>(new Set());
 const all=applicants.length>0&&chosen.size===applicants.length;
 const toggle=(id:string)=>setChosen(prev=>{const n=new Set(prev);if(n.has(id))n.delete(id);else n.add(id);return n;});
 return <form method="post" action="/admin/batches/action" className="formpanel ap">
  <input type="hidden" name="op" value="createBatch"/><input type="hidden" name="slug" value={slug}/>
  <div className="ap-bar">
   <button type="button" className="btn secondary" onClick={()=>setChosen(all?new Set():new Set(applicants.map(a=>a.id)))} disabled={!applicants.length}>{all?"Clear selection":"Select all ("+applicants.length+")"}</button>
   <strong aria-live="polite">{chosen.size} selected</strong>
  </div>
  {applicants.length?<div className="ap-list" role="group" aria-label="Students who applied and paid">
   {applicants.map(a=><label key={a.id} className="ap-row"><input type="checkbox" name="application" value={a.id} checked={chosen.has(a.id)} onChange={()=>toggle(a.id)}/><span><strong>{a.name}</strong><small>{a.email} · {a.college||"College not given"}</small></span></label>)}
  </div>:<p className="bm-empty">No paid students are waiting for a batch.</p>}
  <label>Class start (IST, optional)<input type="datetime-local" name="start"/></label>
  <label>Instructor (optional)<select name="faculty" defaultValue=""><option value="">Assign later</option>{faculty.map(f=><option key={f.id} value={f.id}>{f.name} ({f.email})</option>)}</select></label>
  <button className="btn primary" type="submit" disabled={!chosen.size}>Create batch with {chosen.size} student{chosen.size===1?"":"s"}</button>
 </form>;
}
