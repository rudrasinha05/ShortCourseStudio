"use client";
import {useEffect,useRef,useState} from "react";

/** Search and status filter for a server-rendered list. Items carry data-q (lowercase text) and data-status. */
export function ListFilter({target,noun,statuses}:{target:string;noun:string;statuses?:string[]}){
 const [q,setQ]=useState("");
 const [status,setStatus]=useState("all");
 const [shown,setShown]=useState<number|null>(null);
 const first=useRef(true);
 useEffect(()=>{
  const root=document.getElementById(target);
  if(!root)return;
  const items=Array.from(root.querySelectorAll<HTMLElement>("[data-q]"));
  const needle=q.trim().toLowerCase();
  let n=0;
  for(const el of items){
   const ok=(!needle||(el.dataset.q||"").includes(needle))&&(status==="all"||el.dataset.status===status);
   el.hidden=!ok;if(ok)n++;
  }
  if(first.current){first.current=false;if(!needle&&status==="all"){setShown(null);return}}
  setShown(n);
 },[q,status,target]);
 return <div className="admin-filter" role="search">
  <label className="admin-filter-search"><span className="sr-only">Search {noun}</span><input type="search" value={q} onChange={e=>setQ(e.target.value)} placeholder={"Search "+noun+" by name, email or department"} maxLength={80}/></label>
  {statuses&&<label><span className="sr-only">Filter by status</span><select value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All</option>{statuses.map(s=><option key={s} value={s}>{s[0].toUpperCase()+s.slice(1)}</option>)}</select></label>}
  <span className="admin-filter-count" aria-live="polite">{shown===null?"":shown===0?"No match":shown+" shown"}</span>
 </div>;
}
