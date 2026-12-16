/** Card motion is progressive: content stays visible if observers are unavailable. */
export function installCardEffects(){
 const cards=Array.from(document.querySelectorAll<HTMLElement>(".course,.premium-poster,.admin-quick-card,.admin-metrics>a,.portal-panel,.profile-card,.next-action,.programme-glance,.glance-facts>div,.portal-checklist,.panel.formpanel"));
 const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
 const pointer=window.matchMedia("(any-hover: hover)");
 const cleanup:Array<()=>void>=[];
 const frames=new Map<HTMLElement,number>();
 let observer:IntersectionObserver|undefined;
 const reset=(card:HTMLElement)=>{card.style.removeProperty("--card-rx");card.style.removeProperty("--card-ry");card.style.removeProperty("--pointer-x");card.style.removeProperty("--pointer-y");};
 cards.forEach((card,index)=>{
  card.classList.add("motion-card");card.style.setProperty("--motion-delay",(index%3)*80+"ms");
  const interactive=card.matches(".course,.premium-poster,.admin-quick-card,.admin-metrics>a,.profile-card")&&!card.querySelector("form,input,textarea,select");
  if(interactive){
   card.classList.add("motion-tilt");
   const shine=document.createElement("span");shine.className="card-pointer-glow";shine.setAttribute("aria-hidden","true");card.appendChild(shine);
   const move=(event:PointerEvent)=>{
    if(reduced.matches||!pointer.matches||event.pointerType==="touch")return;
    if(frames.has(card))cancelAnimationFrame(frames.get(card)!);
    frames.set(card,requestAnimationFrame(()=>{
     frames.delete(card);
     const bounds=card.getBoundingClientRect();if(!bounds.width||!bounds.height)return;
     const x=Math.max(0,Math.min(1,(event.clientX-bounds.left)/bounds.width));
     const y=Math.max(0,Math.min(1,(event.clientY-bounds.top)/bounds.height));
     card.style.setProperty("--pointer-x",x*100+"%");card.style.setProperty("--pointer-y",y*100+"%");
     card.style.setProperty("--card-rx",(0.5-y)*3+"deg");card.style.setProperty("--card-ry",(x-0.5)*3+"deg");
    }));
   };
   const leave=()=>{if(frames.has(card)){cancelAnimationFrame(frames.get(card)!);frames.delete(card);}reset(card);};
   card.addEventListener("pointermove",move);card.addEventListener("pointerleave",leave);
   cleanup.push(()=>{card.removeEventListener("pointermove",move);card.removeEventListener("pointerleave",leave);shine.remove();});
  }
 });
 const observe=()=>{
  observer?.disconnect();cards.forEach(card=>{card.classList.remove("motion-entered","motion-visible");reset(card);});
  if(reduced.matches)return;
  if(typeof IntersectionObserver==="undefined"){cards.forEach(card=>card.classList.add("motion-entered","motion-visible"));return;}
  observer=new IntersectionObserver(entries=>{
   entries.forEach(entry=>{
    const card=entry.target as HTMLElement;
    card.classList.toggle("motion-visible",entry.isIntersecting);
    if(entry.isIntersecting)card.classList.add("motion-entered");
   });
  },{threshold:0.08,rootMargin:"0px 0px 20px 0px"});
  cards.forEach(card=>observer?.observe(card));
 };
 try{observe();}catch{cards.forEach(card=>card.classList.add("motion-visible"));}
 reduced.addEventListener("change",observe);
 return()=>{
  observer?.disconnect();reduced.removeEventListener("change",observe);cleanup.forEach(fn=>fn());frames.forEach(frame=>cancelAnimationFrame(frame));
  cards.forEach(card=>{card.classList.remove("motion-card","motion-tilt","motion-entered","motion-visible");card.style.removeProperty("--motion-delay");reset(card);});
 };
}
