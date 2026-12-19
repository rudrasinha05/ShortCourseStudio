"use client";
import {useState,useSyncExternalStore} from "react";
import {CalendarPlus} from "lucide-react";
// Shown the first time an enrolled student opens their course, until they add the calendar or dismiss it.
export function CalendarPrompt({slug}:{slug:string}){
 const key="scs-cal-"+slug;
 const [closed,setClosed]=useState(false);
 const seen=useSyncExternalStore(()=>()=>{},()=>{try{return localStorage.getItem(key)==="1";}catch{return false;}},()=>true);
 const show=!seen&&!closed;
 if(!show)return null;
 const done=()=>{try{localStorage.setItem(key,"1");}catch{/* private mode: prompt may show again */}setClosed(true);};
 return <section className="sd-card" data-tone="current" aria-label="Add classes to your calendar" style={{margin:"0 0 16px"}}>
  <div className="sd-tl-head"><strong>Never miss a class</strong></div>
  <p className="sd-line">Add all your class days to your phone or computer calendar. You will get a reminder before every class.</p>
  <div className="actions"><a className="btn primary" href={"/api/calendar/"+encodeURIComponent(slug)} download onClick={()=>window.setTimeout(done,400)}><CalendarPlus size={16} aria-hidden="true"/> Add to calendar</a><button type="button" className="btn secondary" onClick={done}>Not now</button></div>
 </section>;
}
