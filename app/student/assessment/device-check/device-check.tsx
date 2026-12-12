"use client";
import {useState} from "react";
import {Camera,CheckCircle2,Maximize2,Mic,Wifi,XCircle} from "lucide-react";

type Result={camera:boolean;mic:boolean;fullscreen:boolean;network:boolean};
const rows:[keyof Result,string,typeof Camera][]=[["camera","Camera",Camera],["mic","Microphone",Mic],["fullscreen","Full screen",Maximize2],["network","Internet connection",Wifi]];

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
 const passedCount=result?Object.values(result).filter(Boolean).length:0;
 return <div className="ax-card" style={{border:0,padding:0,background:"transparent"}}>
  <ul className="ax-checks s3-check-list" aria-live="polite">
   {rows.map(([key,label,Icon])=>{
    const checked=result!==null;
    const ok=checked&&result[key];
    return <li key={key} className={`s3-check-item${checked?(ok?" ax-ok":" ax-warn"):""}`}>
     <span className="s3-check-label">
      <Icon size={18} aria-hidden="true"/>
      <strong>{label}</strong>
     </span>
     {checked?<span className={ok?"k-pill":"k-pill danger"}>{ok?<CheckCircle2 size={14} aria-hidden="true"/>:<XCircle size={14} aria-hidden="true"/>} {ok?"Working":"Not working"}</span>:<span className="k-pill muted">{busy?"Checking…":"Ready"}</span>}
    </li>;
   })}
  </ul>
  {result&&<div className="s3-progress-wrap">
   <div className="s3-progress-head"><span>Readiness summary</span><strong className="s3-mono">{passedCount}/4 checks passed</strong></div>
   <div className="s3-progress-track" aria-hidden="true"><div className="s3-progress-fill" data-tone={passedCount===4?"ok":"warn"} style={{width:`${(passedCount/4)*100}%`}}/></div>
  </div>}
  {result&&Object.values(result).some(v=>!v)&&<p className="mutedbox">Some checks did not pass. You can still take the test, but fix these first if you can.</p>}
  <div className="s3-check-actions">
   <button type="button" className="btn primary" onClick={run} disabled={busy}>{busy?"Checking...":result?"Check again":"Start device check"}</button>
   <a className="btn secondary textlink" href={back} style={{marginTop:0}}>Back to your test</a>
  </div>
 </div>;
}
