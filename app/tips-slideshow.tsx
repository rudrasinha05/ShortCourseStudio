"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {ChevronLeft,ChevronRight,Pause,Play} from "lucide-react";

export type Tip={n:number;text:string;chapter:string};
// Slides change by themselves every few seconds. Hover, keyboard focus, a hidden tab, the pause button and
// "reduce motion" all stop the movement, so nobody loses their place while reading.
export function TipsSlideshow({slides,seconds=15}:{slides:Tip[][];seconds?:number}){
 const [i,setI]=useState(0);
 const [paused,setPaused]=useState(false);
 const [hold,setHold]=useState(false);
 const [reduce,setReduce]=useState(false);
 const [hidden,setHidden]=useState(false);
 const root=useRef<HTMLElement>(null);
 const count=slides.length;
 useEffect(()=>{
  const m=window.matchMedia("(prefers-reduced-motion: reduce)");
  const set=()=>setReduce(m.matches),vis=()=>setHidden(document.hidden);
  set();vis();m.addEventListener("change",set);document.addEventListener("visibilitychange",vis);
  return()=>{m.removeEventListener("change",set);document.removeEventListener("visibilitychange",vis);};
 },[]);
 const running=count>1&&!paused&&!hold&&!reduce&&!hidden;
 useEffect(()=>{
  if(!running)return;
  const t=window.setInterval(()=>setI(x=>(x+1)%count),seconds*1000);
  return()=>window.clearInterval(t);
 },[running,count,seconds]);
 const go=useCallback((d:number)=>setI(x=>(x+d+count)%count),[count]);
 if(!count)return null;
 return <section ref={root} className="tips-box" aria-roledescription="carousel" aria-label="Tips for the day"
  onMouseEnter={()=>setHold(true)} onMouseLeave={()=>setHold(false)} onFocus={()=>setHold(true)} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setHold(false);}}
  onKeyDown={e=>{if(e.key==="ArrowRight")go(1);if(e.key==="ArrowLeft")go(-1);}}>
  <div className="tips-head"><div><span className="eyebrow">TIPS</span><h2>Tips for the day</h2></div>
   {count>1&&<div className="tips-ctl">
    <button type="button" onClick={()=>go(-1)} aria-label="Previous tips"><ChevronLeft size={16} aria-hidden="true"/></button>
    {!reduce&&<button type="button" onClick={()=>setPaused(p=>!p)} aria-label={paused?"Play slideshow":"Pause slideshow"}>{paused?<Play size={16} aria-hidden="true"/>:<Pause size={16} aria-hidden="true"/>}</button>}
    <button type="button" onClick={()=>go(1)} aria-label="Next tips"><ChevronRight size={16} aria-hidden="true"/></button>
   </div>}
  </div>
  <div className="tips-stage" aria-live={running?"off":"polite"}>
   {slides.map((s,k)=><ul key={k} className={"tips-slide"+(k===i?" on":"")} hidden={k!==i} aria-label={"Tips "+(k+1)+" of "+count}>
    {s.map(t=><li key={t.n}><span className="tips-no">{String(t.n).padStart(4,"0")}</span><div><p>{t.text}</p><small>{t.chapter}</small></div></li>)}
   </ul>)}
  </div>
  {count>1&&<div className="tips-dots" role="group" aria-label="Choose tips">{slides.map((_,k)=><button type="button" key={k} className={k===i?"on":""} onClick={()=>setI(k)} aria-label={"Show tips "+(k+1)} aria-current={k===i}/>)}</div>}
  {running&&<span className="tips-bar" key={i} style={{animationDuration:seconds+"s"}} aria-hidden="true"/>}
 </section>;
}
