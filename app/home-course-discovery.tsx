"use client";

import {useEffect,useMemo,useRef,useState} from "react";
import {ArrowRight,Search,SlidersHorizontal,X} from "lucide-react";
import {durationText} from "@/lib/duration";

export type DiscoveryCourse={
 slug:string;title:string;track:string;format:"Regular"|"Exclusive";
 level:string;blurb:string;href:string;
};

export function HomeCourseDiscovery({courses}:{courses:DiscoveryCourse[]}){
 const [open,setOpen]=useState(false);
 const root=useRef<HTMLElement>(null);
 const search=useRef<HTMLInputElement>(null);
 useEffect(()=>{
  const outside=(event:PointerEvent)=>{if(root.current&&!root.current.contains(event.target as Node))setOpen(false);};
  document.addEventListener("pointerdown",outside);
  return ()=>document.removeEventListener("pointerdown",outside);
 },[]);
 const [query,setQuery]=useState("");
 const [track,setTrack]=useState("all");
 const [format,setFormat]=useState("all");
 const tracks=useMemo(()=>[...new Set(courses.map(course=>course.track))].sort((a,b)=>a.localeCompare(b)),[courses]);
 const matches=useMemo(()=>{
  const term=query.trim().toLowerCase();
  return courses.filter(course=>
   (track==="all"||course.track===track)&&
   (format==="all"||course.format.toLowerCase()===format)&&
   (!term||[course.title,course.track,course.blurb,course.level].some(value=>value.toLowerCase().includes(term)))
  );
 },[courses,query,track,format]);
 const shown=matches;
 return <section ref={root} className="compact-course-search" aria-label="Smart Course Finder" onKeyDown={e=>{if(e.key==="Escape"&&open){e.preventDefault();setOpen(false);search.current?.blur();}}}>
   <div className="compact-search-bar">
    <button type="button" className="compact-search-icon" aria-label="Search courses" onClick={()=>{setOpen(true);search.current?.focus();}}><Search size={21} aria-hidden="true"/></button>
    <input ref={search} id="home-course-query" type="search" aria-label="Search courses or skills" placeholder="Search courses, topics or skills…" value={query} onFocus={()=>setOpen(true)} onChange={e=>{setQuery(e.target.value);setOpen(true);}} aria-controls={open?"course-search-results":undefined} autoComplete="off"/>
    <button type="button" className="compact-search-toggle" aria-expanded={open} aria-controls={open?"course-search-results":undefined} onClick={()=>setOpen(v=>!v)} aria-label={open?"Close course search":"Open course filters"}>{open?<X size={19} aria-hidden="true"/>:<SlidersHorizontal size={19} aria-hidden="true"/>}</button>
   </div>
   {open&&<div id="course-search-results" className="compact-search-panel smart-finder">
   <div className="finder-controls">
    <label htmlFor="home-course-track"><span>Subject</span><select id="home-course-track" value={track} onChange={e=>setTrack(e.target.value)}><option value="all">All subjects</option>{tracks.map(item=><option key={item} value={item}>{item}</option>)}</select></label>
    <label htmlFor="home-course-format"><span>Format</span><select id="home-course-format" value={format} onChange={e=>setFormat(e.target.value)}><option value="all">All formats</option><option value="regular">Regular</option><option value="exclusive">Exclusive</option></select></label>
   </div>
   <div className="finder-summary"><p role="status">{matches.length} matching {matches.length===1?"course":"courses"}</p>
    {(query||track!=="all"||format!=="all")&&<button type="button" className="finder-reset" onClick={()=>{setQuery("");setTrack("all");setFormat("all");}}>Clear filters</button>}
   </div>
   {shown.length?<div className="finder-results">{shown.map(course=><article className="finder-result" key={course.slug}>
    <div className="finder-result-meta"><span>{course.track}</span><span>{course.format}</span></div>
    <h3><a href={course.href}>{course.title}</a></h3>
    <p>{course.level} · {durationText(course)}</p>
    <a className="finder-link" href={course.href}>View course plan <ArrowRight size={15} aria-hidden="true"/></a>
   </article>)}</div>:<div className="finder-empty">No courses match these filters. Try another subject or search term.</div>}
   <a className="finder-browse" href="/courses" onClick={()=>setOpen(false)}>Browse full course catalogue <ArrowRight size={16} aria-hidden="true"/></a>
   </div>}
 </section>;
}
