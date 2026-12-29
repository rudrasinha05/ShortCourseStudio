"use client";
import {useEffect,useState} from "react";

export function BatchCountdown({target,initialNow,label="Batch starts in",doneLabel="Batch start time reached",aria="Countdown to class start"}:{target:number;initialNow:number;label?:string;doneLabel?:string;aria?:string}){
 const [now,setNow]=useState(initialNow);
 useEffect(()=>{
  const tick=()=>setNow(Date.now());
  tick();
  const timer=window.setInterval(tick,1000);
  return ()=>window.clearInterval(timer);
 },[target]);
 const total=Math.max(0,Math.ceil((target-now)/1000));
 const parts=[["Days",Math.floor(total/86400)],["Hours",Math.floor(total/3600)%24],["Min",Math.floor(total/60)%60],["Sec",total%60]] as const;
 return <div className="batch-countdown" aria-label={aria}>
  <strong>{total?label:doneLabel}</strong>
  {total>0&&<dl>{parts.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{String(value).padStart(2,"0")}</dd></div>)}</dl>}
 </div>;
}
