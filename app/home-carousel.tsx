"use client";
import {useEffect,useRef,useState,useSyncExternalStore,type ReactNode} from "react";
import {ArrowLeft,ArrowRight,Pause,Play} from "lucide-react";

const REDUCED_MOTION="(prefers-reduced-motion: reduce)";
function subscribeReducedMotion(onChange:()=>void){
 const query=window.matchMedia(REDUCED_MOTION);
 query.addEventListener("change",onChange);
 return ()=>query.removeEventListener("change",onChange);
}

export function HomeCarousel({slides}:{slides:{id:string;title:string;content:ReactNode}[]}){
 const [index,setIndex]=useState(0),[direction,setDirection]=useState<"next"|"previous">("next");
 const [userPlaying,setUserPlaying]=useState<boolean|null>(null),[hover,setHover]=useState(false),[focus,setFocus]=useState(false);
 const touch=useRef<{x:number;y:number}|null>(null);
 const reducedMotion=useSyncExternalStore(subscribeReducedMotion,()=>window.matchMedia(REDUCED_MOTION).matches,()=>true);
 const playing=userPlaying??!reducedMotion;
 const total=slides.length,active=total?index%total:0;
 useEffect(()=>{
  if(!playing||hover||focus||total<2)return;
  const timer=window.setInterval(()=>{if(!document.hidden){setDirection("next");setIndex(i=>(i+1)%total);}},7500);
  return ()=>window.clearInterval(timer);
 },[playing,hover,focus,total]);
 const move=(delta:number)=>{setUserPlaying(false);setDirection(delta<0?"previous":"next");setIndex(i=>(i+delta+total)%total);};
 const select=(i:number)=>{setUserPlaying(false);setDirection(i<active?"previous":"next");setIndex(i);};
 if(!total)return null;
 return <section className="home-carousel scs-poster-carousel" aria-roledescription="carousel" aria-label="Featured courses"
   onPointerEnter={e=>{if(e.pointerType==="mouse")setHover(true);}} onPointerLeave={e=>{if(e.pointerType==="mouse")setHover(false);}}
   onFocusCapture={()=>setFocus(true)} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget))setFocus(false);}}>
  <div className="home-carousel-stage" data-direction={direction}
   onTouchStart={e=>{touch.current=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null;}}
   onTouchCancel={()=>{touch.current=null;}}
   onTouchEnd={e=>{const start=touch.current,end=e.changedTouches[0];touch.current=null;if(!start||!end||total<2)return;const dx=end.clientX-start.x,dy=end.clientY-start.y;if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.4)move(dx<0?1:-1);}}>
   {slides.map((slide,i)=><div key={slide.id} className="home-carousel-slide" hidden={i!==active} role="group" aria-roledescription="slide" aria-label={slide.title+" · "+(i+1)+" of "+total}>{slide.content}</div>)}
  </div>
  {total>1&&<div className="home-carousel-controls">
   <div className="home-carousel-counter"><strong role="status" aria-live={playing?"off":"polite"}>{active+1} / {total}</strong><div className="scs-poster-dots" role="group" aria-label="Select featured course">
    {slides.map((slide,i)=><button key={slide.id} type="button" aria-label={"Show "+slide.title} aria-current={i===active?"true":undefined} onClick={()=>select(i)}><span aria-hidden="true"/></button>)}
   </div></div>
   <div className="home-carousel-buttons">
    <button type="button" onClick={()=>move(-1)} aria-label="Previous featured course"><ArrowLeft size={18} aria-hidden="true"/></button>
    <button type="button" onClick={()=>{setUserPlaying(!playing);if(!playing){setFocus(false);setHover(false);}}} aria-label={playing?"Pause slideshow":"Play slideshow"}>{playing?<Pause size={17} aria-hidden="true"/>:<Play size={17} aria-hidden="true"/>}</button>
    <button type="button" onClick={()=>move(1)} aria-label="Next featured course"><ArrowRight size={18} aria-hidden="true"/></button>
   </div>
  </div>}
 </section>;
}
