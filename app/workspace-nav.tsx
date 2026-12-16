"use client";

import {useEffect,useId,useRef,useState,type ReactNode} from "react";
import {Menu,X} from "lucide-react";

export function WorkspaceNav({label,children}:{label:string;children:ReactNode}){
 const [open,setOpen]=useState(false);
 const id=useId(),panel=useRef<HTMLElement>(null),trigger=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  if(!open)return;
  const mobile=window.matchMedia("(max-width: 760px)");
  if(!mobile.matches)return;
  const previous=document.body.style.overflow;
  document.body.style.overflow="hidden";
  const frame=requestAnimationFrame(()=>panel.current?.querySelector<HTMLButtonElement>("button")?.focus());
  const close=()=>{setOpen(false);trigger.current?.focus();};
  const key=(event:KeyboardEvent)=>{
   if(event.key==="Escape"){event.preventDefault();close();}
   if(event.key!=="Tab")return;
   const items=panel.current?.querySelectorAll<HTMLElement>('a[href],button:not([disabled])');
   if(!items?.length)return;
   const first=items[0],last=items[items.length-1];
   if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
   else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  };
  const resize=()=>{if(!mobile.matches)close();};
  document.addEventListener("keydown",key);mobile.addEventListener("change",resize);
  return()=>{cancelAnimationFrame(frame);document.body.style.overflow=previous;document.removeEventListener("keydown",key);mobile.removeEventListener("change",resize);};
 },[open]);
 return <div className="workspace-navigation">
  <button ref={trigger} type="button" className="workspace-menu-toggle" aria-controls={id} aria-expanded={open} onClick={()=>setOpen(v=>!v)}><Menu size={18} aria-hidden="true"/> Workspace menu</button>
  {open&&<button type="button" className="workspace-scrim" aria-label="Close workspace navigation" onClick={()=>{setOpen(false);trigger.current?.focus();}}/>}
  <nav ref={panel} id={id} className="admin-sidebar" aria-label={label} data-open={open||undefined} onClick={event=>{if((event.target as HTMLElement).closest("a"))setOpen(false);}}>
   <div className="workspace-drawer-head"><strong>Workspace</strong><button type="button" aria-label="Close workspace menu" onClick={()=>{setOpen(false);trigger.current?.focus();}}><X size={20}/></button></div>
   {children}
   <a className="workspace-home-link" href="/">Back to course catalogue</a>
  </nav>
 </div>;
}
