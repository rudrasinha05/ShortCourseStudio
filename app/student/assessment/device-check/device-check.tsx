"use client";
import {useState} from "react";

type Result={camera:boolean;mic:boolean;fullscreen:boolean;network:boolean};
const rows:[keyof Result,string][]=[["camera","Camera"],["mic","Microphone"],["fullscreen","Full screen"],["network","Internet connection"]];

// Advisory only. The result is saved for support staff and never blocks the test.
export function DeviceCheck({course,back}:{course:string;back:string}){
 const [result,setResult]=useState<Result|null>(null),[busy,setBusy]=useState(false);
 const run=async()=>{
  setBusy(true);
  const out:Result={camera:false,mic:false,fullscreen:false,network:false};
  try{const s=await navigator.mediaDevices.getUserMedia({video:true});out.camera=s.getVideoTracks().length>0;s.getTracks().forEach(t=>t.stop());}catch{/* reported as not working */}
  try{const s=await navigator.mediaDevices.getUserMedia({audio:true});out.mic=s.getAudioTracks().length>0;s.getTracks().forEach(t=>t.stop());}catch{/* reported as not working */}
  out.fullscreen=typeof document.documentElement.requestFullscreen==="function";
  out.network=navigator.onLine;
  if(out.network){try{const r=await fetch(location.pathname+"?ping=1",{method:"HEAD",cache:"no-store"});out.network=r.ok;}catch{out.network=false;}}
  setResult(out);setBusy(false);
  try{await fetch("/student/assessment/device-check/log",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({course,...out})});}catch{/* advisory only */}
 };
 return <div className="ax-card">
  <button type="button" className="btn primary" onClick={run} disabled={busy}>{busy?"Checking...":result?"Check again":"Start device check"}</button>
  {result&&<ul className="ax-checks" aria-live="polite">{rows.map(([key,label])=><li key={key} className={result[key]?"ax-ok":"ax-warn"}><strong>{label}</strong>: {result[key]?"Working":"Not working"}</li>)}</ul>}
  {result&&Object.values(result).some(v=>!v)&&<p className="mutedbox">Some checks did not pass. You can still take the test, but fix these first if you can.</p>}
  <p><a className="textlink" href={back}>Back to your test</a></p>
 </div>;
}
