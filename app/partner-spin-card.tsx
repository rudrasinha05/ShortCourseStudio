"use client";

import {useState,type FocusEvent,type PointerEvent,type ReactNode} from "react";
import "./partner-spin-card.css";

/** Keep the link stationary while its two matching faces perform a single 3D spin. */
export function PartnerSpinCard({href,children}:{href?:string|null;children:ReactNode}){
 const [spinning,setSpinning]=useState(false);
 function spin(){
  if(window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  setSpinning(true);
 }
 function onPointerEnter(event:PointerEvent<HTMLElement>){
  // Touch users should open the existing partner link without an extra tap.
  if(event.pointerType!=="touch")spin();
 }
 function onFocus(event:FocusEvent<HTMLElement>){
  if(event.currentTarget.matches(":focus-visible"))spin();
 }
 const faces=<div className="partner-spin-rotator" onAnimationEnd={event=>{if(event.target===event.currentTarget)setSpinning(false);}}>
  <div className="partner-card partner-spin-face">{children}</div>
  <div className="partner-card partner-spin-face partner-spin-rear" aria-hidden="true">{children}</div>
 </div>;
 const props={className:"partner-spin-card","data-spinning":spinning,onPointerEnter,onFocus};
 return href?<a {...props} href={href} target="_blank" rel="noopener noreferrer">{faces}</a>:<div {...props}>{faces}</div>;
}
