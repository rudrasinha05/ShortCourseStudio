"use client";

import {LogOut,PanelLeftClose,UserRound} from "lucide-react";
import {useEffect,useLayoutEffect,useRef,useState,type CSSProperties,type MouseEvent} from "react";
import {studentSections,studentUrl,type StudentView} from "./sections";
import "./student-sidebar.css";

const preferenceKey="scs-student-sidebar-collapsed";
const desktopQuery="(min-width: 821px)";

function readCollapsed(){
 try{return sessionStorage.getItem(preferenceKey)==="1";}catch{return false;}
}

export function StudentSidebar({view,email}:{view:StudentView;email:string}){
 const [selected,setSelected]=useState<StudentView>(view);
 const [collapsed,setCollapsed]=useState(false);
 const [ready,setReady]=useState(false);
 const [animateLayout,setAnimateLayout]=useState(false);
 const timer=useRef<number|undefined>(undefined);

 useLayoutEffect(()=>{
  setCollapsed(readCollapsed());
  setReady(true);
 },[]);

 useEffect(()=>{
  const reset=(event:PageTransitionEvent)=>{
   if(!event.persisted)return;
   window.clearTimeout(timer.current);
   timer.current=undefined;
   setSelected(view);
   setCollapsed(readCollapsed());
  };
  window.addEventListener("pageshow",reset);
  return()=>{window.clearTimeout(timer.current);window.removeEventListener("pageshow",reset);};
 },[view]);

 function toggleSidebar(){
  const next=!collapsed;
  setAnimateLayout(true);
  setCollapsed(next);
  try{sessionStorage.setItem(preferenceKey,next?"1":"0");}catch{}
 }

 function navigate(event:MouseEvent<HTMLAnchorElement>,next:StudentView){
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
  window.clearTimeout(timer.current);
  timer.current=undefined;
  if(next===view||!window.matchMedia(desktopQuery).matches||window.matchMedia("(prefers-reduced-motion: reduce)").matches){
   setSelected(view);
   return;
  }
  event.preventDefault();
  const href=event.currentTarget.href;
  setSelected(next);
  // Finish the animated highlight, then navigate through the existing student route.
  timer.current=window.setTimeout(()=>{timer.current=undefined;window.location.assign(href);},390);
 }

 const activeIndex=studentSections.findIndex(section=>section.id===selected);
 return <nav className="admin-sidebar scs-student-sidebar" aria-label="Student sections" data-collapsed={collapsed} data-ready={ready} data-animate-layout={animateLayout}>
  <div className="scs-sidebar-head">
   <p className="admin-nav-label scs-sidebar-title">Workspace</p>
   <button className="scs-sidebar-collapse" type="button" aria-label={collapsed?"Expand sidebar":"Collapse sidebar"} aria-expanded={!collapsed} aria-controls="scs-student-sidebar-nav" title={collapsed?"Expand sidebar":"Collapse sidebar"} onClick={toggleSidebar}>
    <PanelLeftClose size={18} aria-hidden="true"/>
   </button>
  </div>
  <div className="scs-sidebar-nav" id="scs-student-sidebar-nav" style={{"--student-nav-index":Math.max(0,activeIndex)} as CSSProperties}>
   <span className="scs-sidebar-slider" aria-hidden="true"/>
   {studentSections.map(({id,label,icon:Icon})=><a className="scs-sidebar-item" href={studentUrl(id)} aria-label={label} title={label} aria-current={id===view?"page":undefined} data-active={id===selected} key={id} onClick={event=>navigate(event,id)}>
    <Icon size={19} aria-hidden="true"/><span className="scs-sidebar-label">{label}</span>
   </a>)}
  </div>
  <div className="scs-sidebar-account">
   <a className="scs-sidebar-identity" href="/profile" aria-label="My profile" title="My profile">
    <span className="scs-sidebar-avatar"><UserRound size={17} aria-hidden="true"/></span>
    <span className="scs-sidebar-identity-text" title={email}><small>Signed in as</small><strong>{email}</strong></span>
   </a>
   <form action="/session/logout" method="post" target="_top">
    <button className="scs-sidebar-signout" type="submit" aria-label="Sign out" title="Sign out"><LogOut size={17} aria-hidden="true"/><span className="scs-sidebar-label">Sign out</span></button>
   </form>
  </div>
 </nav>;
}
