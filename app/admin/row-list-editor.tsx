"use client";
import {useState} from "react";
// Row editor for pipe-separated admin lists (notices, partners, reviews).
// It submits one hidden field in the same "a | b | c" line format the server already reads.
export type RowColumn={key:string;label:string;type?:"text"|"date"|"url"|"area";max?:number;placeholder?:string;required?:boolean};
const clean=(v:string)=>v.replace(/[|\r\n]+/g," ").trim();
export function RowListEditor({name,columns,initial,maxRows,addLabel,today}:{name:string;columns:RowColumn[];initial:Record<string,string>[];maxRows:number;addLabel:string;today?:string}){
 const blank=()=>Object.fromEntries(columns.map(c=>[c.key,c.type==="date"&&today?today:""]));
 const [rows,setRows]=useState<Record<string,string>[]>(initial.length?initial:[]);
 const set=(i:number,k:string,v:string)=>setRows(r=>r.map((x,j)=>j===i?{...x,[k]:v}:x));
 const move=(i:number,d:number)=>setRows(r=>{const n=[...r],t=i+d;if(t<0||t>=n.length)return n;[n[i],n[t]]=[n[t],n[i]];return n;});
 const value=rows.map(r=>columns.map(c=>clean(r[c.key]??"")).join(" | ").replace(/( \|\s*)+$/,"")).filter(l=>l.replace(/\|/g,"").trim()).join("\n");
 return <div className="row-editor">
  <input type="hidden" name={name} value={value}/>
  {rows.length===0&&<p className="mutedbox">Nothing added yet.</p>}
  {rows.map((r,i)=><fieldset key={i} className="row-editor-item">
   <legend>#{i+1}</legend>
   <div className="row-editor-fields">{columns.map(c=><label key={c.key} className={c.type==="area"?"row-wide":undefined}><span>{c.label}{c.required?" *":""}</span>
    {c.type==="area"?<textarea value={r[c.key]??""} maxLength={c.max} placeholder={c.placeholder} onChange={e=>set(i,c.key,e.target.value)}/>
    :<input type={c.type==="date"?"date":c.type==="url"?"url":"text"} value={r[c.key]??""} maxLength={c.max} placeholder={c.placeholder} onChange={e=>set(i,c.key,e.target.value)}/>}</label>)}</div>
   <div className="row-editor-actions">
    <button type="button" className="btn secondary" onClick={()=>move(i,-1)} disabled={i===0} aria-label={"Move #"+(i+1)+" up"}>Up</button>
    <button type="button" className="btn secondary" onClick={()=>move(i,1)} disabled={i===rows.length-1} aria-label={"Move #"+(i+1)+" down"}>Down</button>
    <button type="button" className="btn secondary" onClick={()=>setRows(x=>x.filter((_,j)=>j!==i))}>Remove</button>
   </div></fieldset>)}
  <button type="button" className="btn secondary" disabled={rows.length>=maxRows} onClick={()=>setRows(r=>[...r,blank()])}>{addLabel}</button>
  {rows.length>=maxRows&&<span className="admin-field-hint"> Limit of {maxRows} reached.</span>}
 </div>;
}
