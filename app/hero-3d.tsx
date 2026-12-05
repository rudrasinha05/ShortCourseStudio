"use client";
import {useEffect,useRef} from "react";

// Light 3D: the shield tilts toward the pointer (or drifts on its own on touch screens) and the chips float at different depths.
export function Hero3D({chips}:{chips:string[]}){
 const stage=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const el=stage.current;if(!el)return;
  if(window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  let raf=0;
  const set=(x:number,y:number)=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{el.style.setProperty("--ry",(x*16).toFixed(2)+"deg");el.style.setProperty("--rx",(-y*12).toFixed(2)+"deg");});};
  const move=(e:PointerEvent)=>{const r=el.getBoundingClientRect();set(((e.clientX-r.left)/r.width-.5)*2,((e.clientY-r.top)/r.height-.5)*2);};
  const leave=()=>set(0,0);
  el.addEventListener("pointermove",move);el.addEventListener("pointerleave",leave);
  return()=>{cancelAnimationFrame(raf);el.removeEventListener("pointermove",move);el.removeEventListener("pointerleave",leave);};
 },[]);
 return <div className="hero3d" ref={stage} aria-hidden="true">
  <div className="hero3d-scene">
   <div className="hero3d-glow"/>
   <img className="hero3d-shield" src="/logo-shield.svg" alt="" width={300} height={353}/>
   {chips.map((c,i)=><span className={"hero3d-chip chip"+i} key={c}>{c}</span>)}
  </div>
 </div>;
}
