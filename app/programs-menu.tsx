"use client";
import {useEffect,useRef,useState} from "react";
import {ChevronDown} from "lucide-react";

/** Desktop "Programs" dropdown in the navbar. Phones show a plain STEP link in the stacked menu instead. */
export function ProgramsMenu(){
 const [open,setOpen]=useState(false);
 const box=useRef<HTMLDivElement>(null);
 const btn=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  if(!open)return;
  const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){setOpen(false);btn.current?.focus();}};
  const click=(e:MouseEvent)=>{if(box.current&&!box.current.contains(e.target as Node))setOpen(false);};
  document.addEventListener("keydown",key);document.addEventListener("click",click);
  return()=>{document.removeEventListener("keydown",key);document.removeEventListener("click",click);};
 },[open]);
 return <div className="programs-menu" ref={box}>
  <button ref={btn} type="button" className="programs-menu-btn" aria-expanded={open} aria-controls="programs-menu-panel" onClick={()=>setOpen(o=>!o)}>Programs <ChevronDown size={14} aria-hidden="true"/></button>
  {open&&<div id="programs-menu-panel" className="programs-menu-panel"><a href="/programs/step">STEP</a></div>}
 </div>;
}
