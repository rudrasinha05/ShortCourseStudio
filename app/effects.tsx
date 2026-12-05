"use client";
import {useEffect} from "react";

// Small page-wide touches: a reading-progress bar, numbers that count up once, and a light tilt on course cards.
export function PageEffects(){
 useEffect(()=>{
  const reduce=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const bar=document.getElementById("scroll-progress");
  let raf=0;
  const onScroll=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{const h=document.documentElement;const max=h.scrollHeight-h.clientHeight;if(bar)bar.style.transform="scaleX("+(max>0?Math.min(1,h.scrollTop/max):0)+")";});};
  window.addEventListener("scroll",onScroll,{passive:true});onScroll();
  const cleanups:Array<()=>void>=[()=>window.removeEventListener("scroll",onScroll)];
  if(!reduce){
   const nums=[...document.querySelectorAll<HTMLElement>(".home-stats strong")].filter(el=>/^\d+$/.test((el.textContent||"").trim()));
   if(nums.length&&"IntersectionObserver" in window){
    const io=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){
     const el=e.target as HTMLElement;io.unobserve(el);const end=Number(el.textContent);const t0=performance.now();
     const tick=(t:number)=>{const p=Math.min(1,(t-t0)/900);el.textContent=String(Math.round(end*(1-Math.pow(1-p,3))));if(p<1)requestAnimationFrame(tick);else el.textContent=String(end);};
     requestAnimationFrame(tick);}},{threshold:.6});
    nums.forEach(n=>io.observe(n));cleanups.push(()=>io.disconnect());
   }
   const fine=window.matchMedia("(pointer: fine)").matches;
   if(fine){
    const move=(e:PointerEvent)=>{const card=(e.target as HTMLElement).closest?.<HTMLElement>(".home-section .course");if(!card)return;const r=card.getBoundingClientRect();card.style.setProperty("--tx",(((e.clientY-r.top)/r.height-.5)*-6).toFixed(2)+"deg");card.style.setProperty("--ty",(((e.clientX-r.left)/r.width-.5)*8).toFixed(2)+"deg");};
    const out=(e:PointerEvent)=>{const card=(e.target as HTMLElement).closest?.<HTMLElement>(".home-section .course");if(card){card.style.setProperty("--tx","0deg");card.style.setProperty("--ty","0deg");}};
    document.addEventListener("pointermove",move);document.addEventListener("pointerout",out);
    cleanups.push(()=>{document.removeEventListener("pointermove",move);document.removeEventListener("pointerout",out);});
   }
  }
  return()=>cleanups.forEach(f=>f());
 },[]);
 return null;
}

// The opening sequence is switched on by the inline script in layout.tsx for full page loads.
// This covers arriving at the home page by in-app navigation, and turns it off again when leaving.
export function HomeIntro(){
 useEffect(()=>{
  const root=document.documentElement;
  if(!root.classList.contains("home-intro")&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches)root.classList.add("home-intro");
  return()=>root.classList.remove("home-intro");
 },[]);
 return null;
}
