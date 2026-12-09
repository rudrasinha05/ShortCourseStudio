"use client";
import {Children,useCallback,useEffect,useRef,useState,useSyncExternalStore,type ReactNode} from "react";
import {ArrowLeft,ArrowRight,Pause,Play} from "lucide-react";

const REDUCED="(prefers-reduced-motion: reduce)";
const subscribe=(cb:()=>void)=>{const q=window.matchMedia(REDUCED);q.addEventListener("change",cb);return()=>q.removeEventListener("change",cb);};

/** One horizontal rail of cards (3 visible on desktop, 2 on tablet, 1 on phones) that slides one card at a time. */
export function CourseRail({children,label,noun="courses"}:{children:ReactNode;label:string;noun?:string}){
 const track=useRef<HTMLDivElement>(null);
 const total=Children.count(children);
 const [first,setFirst]=useState(0),[visible,setVisible]=useState(3);
 const [userPlaying,setUserPlaying]=useState<boolean|null>(null),[hover,setHover]=useState(false),[focus,setFocus]=useState(false);
 const reduced=useSyncExternalStore(subscribe,()=>window.matchMedia(REDUCED).matches,()=>true);
 const playing=userPlaying??!reduced;
 const metrics=useCallback(()=>{
  const t=track.current;if(!t)return null;
  const card=t.firstElementChild as HTMLElement|null;if(!card)return null;
  const gap=parseFloat(getComputedStyle(t).columnGap)||0,step=card.offsetWidth+gap;
  return {t,step,visible:Math.max(1,Math.round((t.clientWidth+gap)/step))};
 },[]);
 const sync=useCallback(()=>{const m=metrics();if(!m)return;setVisible(m.visible);setFirst(Math.min(total-1,Math.round(m.t.scrollLeft/m.step)));},[metrics,total]);
 useEffect(()=>{
  const t=track.current;if(!t)return;
  window.addEventListener("resize",sync);
  const ro=typeof ResizeObserver!=="undefined"?new ResizeObserver(sync):null;
  ro?.observe(t);
  const raf=ro?0:requestAnimationFrame(sync);
  return()=>{window.removeEventListener("resize",sync);ro?.disconnect();if(raf)cancelAnimationFrame(raf);};
 },[sync]);
 const go=useCallback((delta:number,wrap=true)=>{
  const m=metrics();if(!m)return;
  const max=Math.max(0,total-m.visible),at=Math.round(m.t.scrollLeft/m.step);
  let next=at+delta;
  if(wrap){if(next>max)next=0;else if(next<0)next=max;}else next=Math.min(max,Math.max(0,next));
  m.t.scrollTo({left:next*m.step,behavior:reduced?"auto":"smooth"});
 },[metrics,total,reduced]);
 useEffect(()=>{
  if(!playing||hover||focus||total<=visible)return;
  const id=window.setInterval(()=>{if(!document.hidden)go(1);},3800);
  return()=>window.clearInterval(id);
 },[playing,hover,focus,total,visible,go]);
 const last=Math.min(total,first+visible);
 const pages=Math.max(1,total-visible+1);
 return <div className="course-rail" role="group" aria-roledescription="carousel" aria-label={label}
  onMouseEnter={()=>setHover(true)} onMouseLeave={()=>setHover(false)} onFocusCapture={e=>setFocus((e.target as HTMLElement).matches(":focus-visible"))}
  onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget))setFocus(false);}}>
  <div className="course-rail-track" ref={track} onScroll={sync} tabIndex={0} aria-label={label+" list. Use the arrow keys to scroll."}
   onKeyDown={e=>{if(e.key==="ArrowRight"){e.preventDefault();go(1,false);}else if(e.key==="ArrowLeft"){e.preventDefault();go(-1,false);}}}>{children}</div>
  {total>visible&&<div className="course-rail-controls">
   <span className="course-rail-count" role="status" aria-live={playing?"off":"polite"}>{first+1}–{last} of {total}</span>
   <div className="course-rail-dots" aria-hidden="true">{Array.from({length:pages},(_,i)=><i key={i} data-on={i===Math.min(first,pages-1)||undefined}/>)}</div>
   <div className="course-rail-buttons">
    <button type="button" onClick={()=>{setUserPlaying(false);go(-1);}} aria-label={"Previous "+noun}><ArrowLeft size={18} aria-hidden="true"/></button>
    <button type="button" onClick={()=>setUserPlaying(!playing)} aria-label={playing?"Pause slideshow":"Play slideshow"}>{playing?<Pause size={16} aria-hidden="true"/>:<Play size={16} aria-hidden="true"/>}</button>
    <button type="button" onClick={()=>{setUserPlaying(false);go(1);}} aria-label={"Next "+noun}><ArrowRight size={18} aria-hidden="true"/></button>
   </div>
  </div>}
 </div>;
}
