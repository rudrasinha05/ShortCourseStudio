"use client";
import {useEffect,useRef} from "react";

const LAYERS=12;

// Full 3D: the shield is a real extruded solid (stacked layers with a dark edge), with orbit rings, cubes and chips at different depths.
// It spins one full revolution when the site is first opened (see the inline script in layout.tsx), then tilts toward the pointer.
export function Hero3D({chips,logo="/logo-shield.svg"}:{chips:string[];logo?:string}){
 const stage=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const el=stage.current;if(!el)return;
  if(window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  let raf=0;
  const set=(x:number,y:number)=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{el.style.setProperty("--ry",(x*22).toFixed(2)+"deg");el.style.setProperty("--rx",(-y*16).toFixed(2)+"deg");});};
  const move=(e:PointerEvent)=>{const r=el.getBoundingClientRect();set(((e.clientX-r.left)/r.width-.5)*2,((e.clientY-r.top)/r.height-.5)*2);};
  const leave=()=>set(0,0);
  el.addEventListener("pointermove",move);el.addEventListener("pointerleave",leave);
  return()=>{cancelAnimationFrame(raf);el.removeEventListener("pointermove",move);el.removeEventListener("pointerleave",leave);};
 },[]);
 return <div className="hero3d" ref={stage} aria-hidden="true">
  <div className="hero3d-scene">
   <div className="hero3d-glow"/>
   <div className="hero3d-floor"/>
   <div className="hero3d-orbit o1"><i/></div>
   <div className="hero3d-orbit o2"><i/></div>
   <div className="hero3d-spin">
    <div className="hero3d-solid">
     {Array.from({length:LAYERS},(_,i)=><img className="hero3d-layer" style={{transform:"translateZ("+(-i*3)+"px)",filter:i===0?undefined:"brightness("+(.34+i*.02)+") saturate(.85)"}} src={logo} alt="" aria-hidden="true" width={300} height={353} key={i}/>)}
     <span className="hero3d-sheen" style={logo!=="/logo-shield.svg"?{WebkitMaskImage:"url("+logo+")",maskImage:"url("+logo+")"}:undefined}/>
    </div>
   </div>
   <div className="hero3d-cube c1"><b/><b/><b/><b/><b/><b/></div>
   <div className="hero3d-cube c2"><b/><b/><b/><b/><b/><b/></div>
   {chips.map((c,i)=><span className={"hero3d-chip chip"+i} key={c}>{c}</span>)}
  </div>
 </div>;
}
