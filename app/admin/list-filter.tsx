"use client";
import {useEffect,useState} from "react";

function filterDom(target:string,q:string,status:string){
 const root=document.getElementById(target);
 if(!root)return null;
 const items=Array.from(root.querySelectorAll<HTMLElement>("[data-q]"));
 const needle=q.trim().toLowerCase();
 let n=0;
 for(const el of items){
  const ok=(!needle||(el.dataset.q||"").includes(needle))&&(status==="all"||el.dataset.status===status);
  el.hidden=!ok;if(ok)n++;
 }
 return n;
}

/** Search and status filter for a server-rendered list. Items carry data-q (lowercase text) and data-status. */
export function ListFilter({target,noun,statuses}:{target:string;noun:string;statuses?:string[]}){
 const [q,setQ]=useState("");
 const [status,setStatus]=useState("all");
 const [shown,setShown]=useState<number|null>(null);
 useEffect(()=>{filterDom(target,q,status);},[q,status,target]);
 return <div className="admin-filter" role="search">
  <label className="admin-filter-search"><span className="sr-only">Search {noun}</span><input type="search" value={q} onChange={e=>{const next=e.target.value;setQ(next);setShown(filterDom(target,next,status));}} placeholder={"Search "+noun+" by name, email or department"} maxLength={80}/></label>
  {statuses&&<label><span className="sr-only">Filter by status</span><select value={status} onChange={e=>{const next=e.target.value;setStatus(next);setShown(filterDom(target,q,next));}}><option value="all">All</option>{statuses.map(s=><option key={s} value={s}>{s[0].toUpperCase()+s.slice(1)}</option>)}</select></label>}
  <span className="admin-filter-count" aria-live="polite">{shown===null?"":shown===0?"No match":shown+" shown"}</span>
 </div>;
}
