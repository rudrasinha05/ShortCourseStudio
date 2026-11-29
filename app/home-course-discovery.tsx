"use client";

import {useMemo,useState} from "react";
import {ArrowRight,CalendarDays,Search,SlidersHorizontal} from "lucide-react";
import {WishlistButton} from "./wishlist-client";

export type DiscoveryCourse={
 slug:string;title:string;track:string;format:"Regular"|"Exclusive";
 level:string;blurb:string;href:string;
};
export type DiscoveryBatch={
 slug:string;title:string;track:string;href:string;
 date:string|null;mode:string;status:string;canApply:boolean;
};

export function HomeCourseDiscovery({courses,batches,student}:{courses:DiscoveryCourse[];batches:DiscoveryBatch[];student:boolean}){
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
 const shown=matches.slice(0,4);
 return <div className="home-discovery" aria-label="Find courses and upcoming batches">
  <section className="smart-finder" aria-labelledby="smart-finder-heading">
   <div className="discovery-heading">
    <div><span className="eyebrow"><SlidersHorizontal size={15} aria-hidden="true"/> EXPLORE BY INTEREST</span>
     <h2 id="smart-finder-heading">Smart Course Finder</h2>
     <p>Find a practical five-day course that matches what you want to learn.</p>
    </div>
    <span className="finder-total">{courses.length} courses</span>
   </div>
   <div className="finder-controls">
    <label className="finder-search" htmlFor="home-course-query"><span>Search topic or skill</span>
     <span className="finder-input-wrap"><Search size={18} aria-hidden="true"/><input id="home-course-query" type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="e.g. Python, AI, SQL, Networks"/></span>
    </label>
    <label htmlFor="home-course-track"><span>Subject</span><select id="home-course-track" value={track} onChange={e=>setTrack(e.target.value)}><option value="all">All subjects</option>{tracks.map(item=><option key={item} value={item}>{item}</option>)}</select></label>
    <label htmlFor="home-course-format"><span>Format</span><select id="home-course-format" value={format} onChange={e=>setFormat(e.target.value)}><option value="all">All formats</option><option value="regular">Regular</option><option value="exclusive">Exclusive</option></select></label>
   </div>
   <div className="finder-summary"><p role="status">{matches.length} matching {matches.length===1?"course":"courses"}{matches.length>4?" · showing first 4":""}</p>
    {(query||track!=="all"||format!=="all")&&<button type="button" className="finder-reset" onClick={()=>{setQuery("");setTrack("all");setFormat("all");}}>Clear filters</button>}
   </div>
   {shown.length?<div className="finder-results">{shown.map(course=><article className="finder-result" key={course.slug}>
    <div className="finder-result-meta"><span>{course.track}</span><span>{course.format}</span></div>
    <h3><a href={course.href}>{course.title}</a></h3>
    <p>{course.level} · 5 days / 15 hours</p>
    <a className="finder-link" href={course.href}>View course plan <ArrowRight size={15} aria-hidden="true"/></a>
   </article>)}</div>:<div className="finder-empty">No courses match these filters. Try another subject or search term.</div>}
   <a className="finder-browse" href="#courses">Browse full course catalogue <ArrowRight size={16} aria-hidden="true"/></a>
  </section>
  <section className="batch-tracker" aria-labelledby="batch-tracker-heading">
   <div className="discovery-heading">
    <div><span className="eyebrow"><CalendarDays size={15} aria-hidden="true"/> BATCH UPDATES</span>
     <h2 id="batch-tracker-heading">Upcoming Batch Tracker</h2>
     <p>Batch dates and registration status are updated when the organiser announces them.</p>
    </div>
    <a className="batch-portal-link" href="/student?view=applications">My applications <ArrowRight size={15} aria-hidden="true"/></a>
   </div>
   {batches.length?<div className="batch-tracker-list">{batches.map(batch=><article className="batch-tracker-row" key={batch.slug}>
    <div className="batch-track-details"><span className="batch-track-subject">{batch.track}</span><h3><a href={batch.href}>{batch.title}</a></h3><p>{batch.date??"Date to be announced"}{batch.mode?" · "+batch.mode:""}</p></div>
    <div className="batch-track-actions"><span className={"batch-track-status "+(batch.canApply?"is-open":"")}>{batch.status}</span><a className="batch-track-link" href={batch.canApply?"/apply?course="+encodeURIComponent(batch.slug):batch.href}>{batch.canApply?"Apply now":"Course details"} <ArrowRight size={14} aria-hidden="true"/></a><WishlistButton student={student} slug={batch.slug} title={batch.title}/></div>
   </article>)}</div>:<p className="finder-empty">No upcoming batches are listed yet. Explore the catalogue and save a course to your Student wishlist.</p>}
   <p className="batch-tracker-note">Wishlist saves courses to your Student account; it does not subscribe you to notifications.</p>
  </section>
 </div>;
}
