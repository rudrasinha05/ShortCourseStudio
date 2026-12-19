"use client";
import {WishlistButton} from "@/app/wishlist-client";
import {useEffect,useRef,useState} from "react";
import {ArrowLeft,ArrowRight} from "lucide-react";

type Slide={slug:string;title:string;track:string;blurb:string;status:string;art?:string};
// The description shows 3 lines, then a "More…" button. The button only appears when the text really is longer than 3 lines.
function Blurb({text}:{text:string}){
 const [open,setOpen]=useState(false),[long,setLong]=useState(false);
 const el=useRef<HTMLParagraphElement>(null);
 useEffect(()=>{
  const p=el.current;
  if(!p||typeof ResizeObserver==="undefined")return;
  const check=()=>{if(!p.classList.contains("open"))setLong(p.scrollHeight>p.clientHeight+1);};
  const ro=new ResizeObserver(check);ro.observe(p);check();
  return()=>ro.disconnect();
 },[text]);
 return <div className="portal-blurb">
  <p ref={el} className={open?"open":""} id="slide-blurb">{text}</p>
  {(long||open)&&<button type="button" className="portal-more" aria-expanded={open} aria-controls="slide-blurb" onClick={()=>setOpen(o=>!o)}>{open?"Less":"More…"}</button>}
 </div>;
}
export function CourseSlideshow({slides}:{slides:Slide[]}){
 const [index,setIndex]=useState(0);
 if(!slides.length)return null;
 const slide=slides[index];
 return <section className="portal-slideshow" aria-label="Featured course slideshow" aria-roledescription="carousel">
  <div aria-live="polite" className="portal-slide" key={slide.slug}>
   <div className="portal-slide-art">{/* Decorative; the title beside it names the course. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={slide.art??"/logo-shield.svg"} alt="" aria-hidden="true" width={1200} height={500} decoding="async" className={slide.art?"":"plain"}/></div>
   <div className="portal-slide-text">
   <span className="eyebrow">Featured courses · {slide.track}</span>
   <h2>{slide.title}</h2><Blurb text={slide.blurb}/>
   <div className="actions"><a className="btn secondary" href={"/courses/"+slide.slug}>Explore course <ArrowRight size={16} aria-hidden="true"/></a><WishlistButton student slug={slide.slug} title={slide.title}/></div>
   </div>
  </div>
  <div className="portal-slide-controls">
   <button type="button" className="btn secondary" aria-label="Previous course" onClick={()=>setIndex((index+slides.length-1)%slides.length)}><ArrowLeft size={17} aria-hidden="true"/></button>
   <span> {index+1} / {slides.length} </span>
   <button type="button" className="btn secondary" aria-label="Next course" onClick={()=>setIndex((index+1)%slides.length)}><ArrowRight size={17} aria-hidden="true"/></button>
  </div>
 </section>;
}
