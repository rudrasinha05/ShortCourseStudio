"use client";

import {useEffect,useRef,useState,type ReactNode} from "react";
import {BookOpen,Search,SlidersHorizontal,X} from "lucide-react";

export function CatalogBrowser({children,tracks}:{children:ReactNode;tracks:string[]}){
 const root=useRef<HTMLDivElement>(null);
 const [query,setQuery]=useState(""),[track,setTrack]=useState(""),[format,setFormat]=useState(""),[status,setStatus]=useState("");
 const [count,setCount]=useState<number|null>(null);
 const filtering=!!(query||track||format||status);
 useEffect(()=>{
  const area=root.current;if(!area)return;
  const tokens=query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  const cards=Array.from(area.querySelectorAll<HTMLElement>("[data-course]"));
  let visible=0;
  for(const card of cards){
   const search=card.dataset.course?.toLocaleLowerCase()??"";
   const match=tokens.every(token=>search.includes(token))&&(!track||card.dataset.track===track)&&(!format||card.dataset.format===format)&&(!status||card.dataset.status===status);
   card.hidden=!match;if(match)visible++;
  }
  for(const group of area.querySelectorAll<HTMLElement>(".track,.course-format")){
   const entries=Array.from(group.querySelectorAll<HTMLElement>("[data-course]"));
   group.hidden=entries.length>0&&entries.every(card=>card.hidden);
  }
  setCount(visible);
 },[query,track,format,status]);
 const clear=()=>{setQuery("");setTrack("");setFormat("");setStatus("");};
 return <div className="catalog-browser">
  <div className="catalog-toolbar" role="search" aria-label="Find a course">
   <label className="catalog-search"><span>Search courses</span><div><Search size={18} aria-hidden="true"/><input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search a topic, skill or course…"/></div></label>
   <label><span>Subject</span><select value={track} onChange={event=>setTrack(event.target.value)}><option value="">All subjects</option>{tracks.map(item=><option key={item}>{item}</option>)}</select></label>
   <label><span>Format</span><select value={format} onChange={event=>setFormat(event.target.value)}><option value="">All formats</option><option value="regular">Regular</option><option value="exclusive">Exclusive</option></select></label>
   <label><span>Applications</span><select value={status} onChange={event=>setStatus(event.target.value)}><option value="">Any status</option><option value="open">Open now</option><option value="soon">Coming soon</option><option value="closed">Closed</option><option value="paused">Paused</option></select></label>
  </div>
  <div className="catalog-results"><p role="status" aria-live="polite"><SlidersHorizontal size={14} aria-hidden="true"/> {count===null?"Browse course plans":`${count} course plan${count===1?"":"s"}${filtering?" match your filters":" to explore"}`}</p>{filtering&&<button type="button" className="text-button" onClick={clear}><X size={14}/> Clear filters</button>}</div>
  {count===0&&<div className="empty-state" role="status"><BookOpen size={28} aria-hidden="true"/><h3>No matching courses</h3><p>Try a different skill or select another subject.</p><button type="button" className="btn secondary" onClick={clear}>Reset filters</button></div>}
  <div ref={root} className="catalog-content" data-filtering={filtering||undefined}>{children}</div>
 </div>;
}
