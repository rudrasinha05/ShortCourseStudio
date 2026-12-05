"use client";
import {useEffect,useRef,useState} from "react";
import {Menu,X} from "lucide-react";

/** Three-line menu button for phones. It flips data-menu on the header bar; CSS does the rest. */
export function MenuToggle(){
 const [open,setOpen]=useState(false);
 const ref=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  const bar=ref.current?.closest(".nav-sticky");
  if(!bar)return;
  bar.setAttribute("data-menu",open?"open":"closed");
  if(!open)return;
  const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){setOpen(false);ref.current?.focus();}};
  const click=(e:MouseEvent)=>{if(!bar.contains(e.target as Node))setOpen(false);else if((e.target as HTMLElement).closest("nav a"))setOpen(false);};
  document.addEventListener("keydown",key);document.addEventListener("click",click);
  return()=>{document.removeEventListener("keydown",key);document.removeEventListener("click",click);};
 },[open]);
 return <button ref={ref} type="button" className="menu-toggle" aria-label={open?"Close menu":"Open menu"} aria-expanded={open} onClick={()=>setOpen(o=>!o)}>{open?<X size={22} aria-hidden="true"/>:<Menu size={22} aria-hidden="true"/>}</button>;
}
