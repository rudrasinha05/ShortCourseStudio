"use client";
import {useRef,useState,type ReactNode} from "react";

type Tab={key:string;label:string;note:string;set:boolean};

// One day at a time: the chips switch the panel below, so the page never lists every day at once.
export function DayTabs({name,tabs,panels,initial=0}:{name:string;tabs:Tab[];panels:ReactNode[];initial?:number}){
 const [active,setActive]=useState(Math.min(initial,Math.max(tabs.length-1,0)));
 const top=useRef<HTMLDivElement>(null);
 const pick=(i:number)=>{setActive(i);requestAnimationFrame(()=>top.current?.scrollIntoView({behavior:"smooth",block:"start"}));};
 return <div className="dt-tabs" ref={top}>
  <div className="dt-summary" role="tablist" aria-label={name}>{tabs.map((t,i)=><button type="button" role="tab" key={t.key} id={"tab-"+name+"-"+t.key} aria-selected={i===active} aria-controls={"panel-"+name+"-"+t.key} className={"dt-chip"+(t.set?" dt-set":"")+(i===active?" dt-active":"")} onClick={()=>pick(i)}><strong>{t.label}</strong><small>{t.note}</small></button>)}</div>
  {panels.map((p,i)=><section key={tabs[i].key} role="tabpanel" id={"panel-"+name+"-"+tabs[i].key} aria-labelledby={"tab-"+name+"-"+tabs[i].key} hidden={i!==active} className="dt-card dt-panel"><h3 className="dt-panel-title">{tabs[i].label}<small>{tabs[i].note}</small></h3><div className="dt-body">{p}</div></section>)}
 </div>;
}
