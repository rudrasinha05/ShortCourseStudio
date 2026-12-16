"use client";
import {useEffect,useState,type ReactNode} from "react";
import {ArrowLeft,ArrowRight,Pause,Play} from "lucide-react";

export function HomeCarousel({slides}:{slides:{id:string;title:string;content:ReactNode}[]}){
 const [index,setIndex]=useState(0),[playing,setPlaying]=useState(true),[focus,setFocus]=useState(false);
 const total=slides.length;
 useEffect(()=>{
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  const change=()=>{if(reduced.matches)setPlaying(false);};
  change();
  reduced.addEventListener("change",change);
  return ()=>reduced.removeEventListener("change",change);
 },[]);
 useEffect(()=>{
  if(!playing||focus||total<2)return;
  const timer=window.setInterval(()=>{if(!document.hidden)setIndex(i=>(i+1)%total);},2500);
  return ()=>window.clearInterval(timer);
 },[playing,focus,total]);
 const move=(delta:number)=>{setPlaying(false);setIndex(i=>(i+delta+total)%total);};
 if(!total)return null;
 return <section className="home-carousel" aria-roledescription="carousel" aria-label="Featured courses" data-playing={playing} data-focus={focus}
   onFocusCapture={()=>setFocus(true)}
   onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget))setFocus(false);}}>
  <div className="home-carousel-stage">
   {slides.map((slide,i)=><div key={slide.id} className="home-carousel-slide" hidden={i!==index} role="group" aria-roledescription="slide" aria-label={slide.title+" · "+(i+1)+" of "+total}>{slide.content}</div>)}
  </div>
  {total>1&&<div className="home-carousel-controls">
   <div className="home-carousel-counter"><span>COURSE COLLECTION</span><strong role="status" aria-live={playing?"off":"polite"}>{String(index+1).padStart(2,"0")} / {String(total).padStart(2,"0")}</strong></div>
   <div className="home-carousel-pagination" role="group" aria-label="Choose a featured course">{slides.map((slide,i)=><button key={slide.id} type="button" aria-label={"Show featured course: "+slide.title} aria-current={i===index?"true":undefined} onClick={()=>{setPlaying(false);setIndex(i);}}/>)}</div>
   <div className="home-carousel-buttons">
    <button type="button" onClick={()=>move(-1)} aria-label="Previous featured course"><ArrowLeft size={18} aria-hidden="true"/></button>
    <button type="button" onClick={()=>setPlaying(p=>!p)} aria-label={playing?"Pause slideshow":"Play slideshow"}>{playing?<Pause size={17} aria-hidden="true"/>:<Play size={17} aria-hidden="true"/>}</button>
    <button type="button" onClick={()=>move(1)} aria-label="Next featured course"><ArrowRight size={18} aria-hidden="true"/></button>
   </div>
  </div>}
 </section>;
}
