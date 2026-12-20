"use client";

import {useEffect,useRef,useState,type MouseEvent} from "react";
import "./student-auth-tabs.css";

type Mode="signin"|"signup";

export function StudentAuthTabs({signup,signInHref,signUpHref}:{signup:boolean;signInHref:string;signUpHref:string}){
 const current:Mode=signup?"signup":"signin";
 const [selected,setSelected]=useState<Mode>(current);
 const timer=useRef<number|undefined>(undefined);

 useEffect(()=>{
  const reset=()=>{window.clearTimeout(timer.current);timer.current=undefined;setSelected(current);};
  reset();
  // A back/forward-cache restoration must show the actual page's mode.
  window.addEventListener("pageshow",reset);
  return()=>{window.clearTimeout(timer.current);window.removeEventListener("pageshow",reset);};
 },[current]);

 function switchMode(event:MouseEvent<HTMLAnchorElement>,next:Mode){
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  if(next===current){
   if(timer.current!==undefined){event.preventDefault();window.clearTimeout(timer.current);timer.current=undefined;setSelected(current);}
   return;
  }
  event.preventDefault();
  const href=event.currentTarget.href;
  window.clearTimeout(timer.current);
  setSelected(next);
  // Let the pill finish sliding, then use the original document navigation.
  timer.current=window.setTimeout(()=>{timer.current=undefined;window.location.assign(href);},260);
 }

 return <nav className="scs-student-auth-switch" aria-label="Student account options" data-selected={selected}>
  <span className="scs-student-auth-slider" aria-hidden="true"/>
  <a href={signInHref} aria-current={current==="signin"?"page":undefined} data-mode="signin" onClick={event=>switchMode(event,"signin")}>Sign in</a>
  <a href={signUpHref} aria-current={current==="signup"?"page":undefined} data-mode="signup" onClick={event=>switchMode(event,"signup")}>Create account</a>
 </nav>;
}
