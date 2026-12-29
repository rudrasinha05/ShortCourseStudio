"use client";
import {useEffect,useRef,useState,useSyncExternalStore} from "react";
import {ChevronDown,CircleHelp,LayoutDashboard,LogOut,Moon,Sun,UserRound} from "lucide-react";

const subscribeTheme=(cb:()=>void)=>{
 const obs=new MutationObserver(cb);
 obs.observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
 return()=>{obs.disconnect();};
};

/** Profile dropdown on every screen size: profile, dashboard, help, theme and sign out. Signed-out visitors get a menu with sign in, help and theme. */
export function ProfileMenu({avatar,dashboard,guestHref}:{avatar:React.ReactNode;dashboard:boolean;guestHref?:string}){
 const [open,setOpen]=useState(false);
 const box=useRef<HTMLDivElement>(null);
 const btn=useRef<HTMLButtonElement>(null);
 const dark=useSyncExternalStore(subscribeTheme,()=>document.documentElement.dataset.theme==="dark",()=>false);
 useEffect(()=>{
  if(!open)return;
  const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){setOpen(false);btn.current?.focus();}};
  const click=(e:MouseEvent)=>{if(box.current&&!box.current.contains(e.target as Node))setOpen(false);};
  document.addEventListener("keydown",key);document.addEventListener("click",click);
  return()=>{document.removeEventListener("keydown",key);document.removeEventListener("click",click);};
 },[open]);
 const flip=()=>{
  const next=dark?"light":"dark";
  document.documentElement.dataset.theme=next;
  try{localStorage.setItem("scs-theme",next);}catch{}
 };
 return <div className={"profile-menu"+(guestHref?" profile-menu-guest":"")} ref={box}>
  <button ref={btn} type="button" className="profile-menu-btn" aria-expanded={open} aria-controls="profile-menu-panel" aria-label={guestHref?"Open menu":"Open profile menu"} onClick={()=>setOpen(o=>!o)}>{avatar}<ChevronDown size={14} aria-hidden="true"/></button>
  {open&&<div id="profile-menu-panel" className="profile-menu-panel">
   {guestHref&&<a href={guestHref} target="_top"><UserRound size={16} aria-hidden="true"/> Sign in / Sign up</a>}
   {!guestHref&&<a href="/profile"><UserRound size={16} aria-hidden="true"/> My profile</a>}
   {dashboard&&!guestHref&&<a href="/student"><LayoutDashboard size={16} aria-hidden="true"/> Dashboard</a>}
   <a href="/help"><CircleHelp size={16} aria-hidden="true"/> Help</a>
   <button type="button" onClick={flip}>{dark?<Sun size={16} aria-hidden="true"/>:<Moon size={16} aria-hidden="true"/>} {dark?"Light mode":"Dark mode"}</button>
   {!guestHref&&<form action="/session/logout" method="post" target="_top"><button type="submit"><LogOut size={16} aria-hidden="true"/> Sign out</button></form>}
  </div>}
 </div>;
}
