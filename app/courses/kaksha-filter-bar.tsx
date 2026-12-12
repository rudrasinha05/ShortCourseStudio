"use client";
import {useId,useState} from "react";
import {Search} from "lucide-react";

const STATUS_OPTIONS=[
 {id:"all",label:"Any status"},
 {id:"open",label:"Admissions open"},
 {id:"soon",label:"Upcoming"},
 {id:"closed",label:"Closed"},
] as const;

function applyCatalogueFilter(nextQuery:string,nextSubject:string,nextStatus:string):number|null{
 const root=typeof document!=="undefined"?document.getElementById("courses"):null;
 if(!root)return null;
 const q=nextQuery.trim().toLowerCase();
 const filtering=Boolean(q||nextSubject!=="all"||nextStatus!=="all");
 const cards=Array.from(root.querySelectorAll<HTMLElement>("article.course"));
 let visible=0;
 for(const card of cards){
  const trackEl=card.closest<HTMLElement>("section.track");
  const trackId=trackEl?.id??"";
  const badge=card.querySelector(".badge");
  const cardStatus=badge?.classList.contains("open")?"open":badge?.classList.contains("closed")?"closed":"soon";
  const hay=(card.textContent??"").toLowerCase();
  const matchQ=!q||hay.includes(q);
  const matchSub=nextSubject==="all"||trackId===nextSubject||(nextSubject==="exclusive"&&Boolean(card.closest("#exclusive-courses")));
  const matchStat=nextStatus==="all"||cardStatus===nextStatus;
  const show=matchQ&&matchSub&&matchStat;
  card.hidden=!show;
  if(show)visible++;
 }
 const tracks=Array.from(root.querySelectorAll<HTMLElement>("section.track"));
 for(const tr of tracks){
  const hasVisible=Array.from(tr.querySelectorAll<HTMLElement>("article.course")).some(c=>!c.hidden);
  tr.hidden=!hasVisible&&filtering;
 }
 return filtering?visible:null;
}

export function KakshaCatalogueFilter({subjects}:{subjects:readonly {id:string;label:string}[]}){
 const inputId=useId();
 const [query,setQuery]=useState("");
 const [subject,setSubject]=useState("all");
 const [status,setStatus]=useState("all");
 const [shownCount,setShownCount]=useState<number|null>(null);

 const update=(nextQ:string,nextSub:string,nextStat:string)=>{
  setQuery(nextQ);
  setSubject(nextSub);
  setStatus(nextStat);
  setShownCount(applyCatalogueFilter(nextQ,nextSub,nextStat));
 };

 return <div className="k-cat-controls" aria-label="Filter courses">
  <div className="k-cat-search-row">
   <div className="k-cat-search-wrap">
    <Search size={17} aria-hidden="true"/>
    <label htmlFor={inputId} className="sr-only">Search courses</label>
    <input
     id={inputId}
     type="search"
     className="k-cat-search-input"
     placeholder="Search courses by name, topic, or code…"
     value={query}
     onChange={e=>update(e.target.value,subject,status)}
    />
   </div>
   <div className="k-cat-pills" role="group" aria-label="Filter by subject">
    <button type="button" className="k-cat-pill" aria-pressed={subject==="all"} onClick={()=>update(query,"all",status)}>All</button>
    {subjects.map(s=><button key={s.id} type="button" className="k-cat-pill" aria-pressed={subject===s.id} onClick={()=>update(query,s.id,status)}>{s.label}</button>)}
   </div>
  </div>
  <div className="k-cat-pills" role="group" aria-label="Filter by status">
   {STATUS_OPTIONS.map(opt=><button key={opt.id} type="button" className="k-cat-pill" aria-pressed={status===opt.id} onClick={()=>update(query,subject,opt.id)}>{opt.label}</button>)}
   {shownCount!==null&&<span className="k-cat-count" role="status" aria-live="polite">{shownCount} {shownCount===1?"course":"courses"} matching</span>}
  </div>
 </div>;
}
