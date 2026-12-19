"use client";
import {useEffect,useRef,useState} from "react";

const MAX_UNITS=60;
const clamp=(n:number,fallback:number)=>Number.isInteger(n)&&n>=1?Math.min(MAX_UNITS,n):fallback;

// One fieldset per class day. The number of days follows another input of the same form (`followName`, e.g. the
// "Number of days" or "Number of lectures" box), or shows its own box when `ownName` is given.
// `base` is the first field index: 1 for proposal forms (topic1..), 0 for the course editors (topic0..).
export function CurriculumFields({hours=false,followName,ownName,base=1,defaultCount=5,label="Unit",initial}:{hours?:boolean;followName?:string;ownName?:string;base?:0|1;defaultCount?:number;label?:string;initial?:[string,string][]}){
 const root=useRef<HTMLDivElement>(null);
 const [count,setCount]=useState(clamp(initial?.length??defaultCount,5));
 useEffect(()=>{
  if(!followName)return;
  const input=root.current?.closest("form")?.querySelector<HTMLInputElement>('[name="'+followName+'"]');
  if(!input)return;
  const sync=()=>setCount(c=>clamp(Number(input.value),c));
  sync();
  input.addEventListener("input",sync);
  return ()=>input.removeEventListener("input",sync);
 },[followName]);
 return <div className="faculty-session-plan" ref={root}>
  {ownName&&<label>Number of {label.toLowerCase()}s<input name={ownName} type="number" min={1} max={MAX_UNITS} value={count} onChange={e=>setCount(clamp(Number(e.target.value),count))} required/></label>}
  {Array.from({length:count},(_,k)=>{
   const i=base+k;
   return <fieldset key={i}>
    <legend>{label} {k+1}</legend>
    <label>Topics and subtopics<input name={"topic"+i} required minLength={2} maxLength={140} defaultValue={initial?.[k]?.[0]}/></label>
    <label>Practical or class activity<textarea name={"practical"+i} required minLength={2} maxLength={320} rows={2} defaultValue={initial?.[k]?.[1]}/></label>
    {hours&&<div className="portal-fields">
     <label>Theory hours<input name={"theory"+i} type="number" min="0" max="500" step="0.25" required/></label>
     <label>Practical hours<input name={"lab"+i} type="number" min="0" max="500" step="0.25" required/></label>
    </div>}
   </fieldset>;
  })}
 </div>;
}
