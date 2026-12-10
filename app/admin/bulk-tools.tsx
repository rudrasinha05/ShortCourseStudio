"use client";
import {useCallback,useEffect,useState} from "react";

type Props={group:string;label:string;columns:string[];fileName:string};
const MAX_DELETE=50,MAX_MAIL=40;
// Stops spreadsheet apps from running a cell that starts with = + - @ as a formula.
const cell=(v:string)=>{const t=/^\s*[=+\-@]/.test(v)||/^[\r\t\n]/.test(v)?"'"+v:v;return '"'+t.replace(/"/g,'""')+'"';};

/** Select-all + bulk actions for a table whose rows carry `input[data-bulk-row=group]` checkboxes. */
export function BulkTools({group,label,columns,fileName}:Props){
 const [count,setCount]=useState(0);
 const [scope,setScope]=useState<string[]>([]);
 const [emailCount,setEmailCount]=useState(0);
 const [protectedCount,setProtectedCount]=useState(0);
 const [note,setNote]=useState("");
 const rows=useCallback(()=>Array.from(document.querySelectorAll<HTMLInputElement>('input[data-bulk-row="'+group+'"]')),[group]);
 const sync=useCallback(()=>{
  const all=rows(),on=all.filter(x=>x.checked);
  setCount(on.length);
  setScope(on.map(x=>x.dataset.label||x.dataset.email||x.dataset.id||""));
  setEmailCount(new Set(on.map(x=>x.dataset.email??"").filter(Boolean)).size);
  setProtectedCount(on.filter(x=>x.dataset.protected==="yes").length);
  const head=document.querySelector<HTMLInputElement>('input[data-bulk-all="'+group+'"]');
  if(head){head.checked=all.length>0&&on.length===all.length;head.indeterminate=on.length>0&&on.length<all.length;}
 },[group,rows]);
 useEffect(()=>{
  const onChange=(e:Event)=>{
   const t=e.target as HTMLInputElement|null;
   if(!t||t.type!=="checkbox")return;
   if(t.dataset.bulkAll===group)rows().forEach(x=>{x.checked=t.checked;});
   else if(t.dataset.bulkRow!==group)return;
   setNote("");sync();
  };
  document.addEventListener("change",onChange);
  const raf=requestAnimationFrame(sync);
  return()=>{document.removeEventListener("change",onChange);cancelAnimationFrame(raf);};
 },[group,rows,sync]);
 const picked=()=>rows().filter(x=>x.checked);
 const fields=(x:HTMLInputElement):string[]=>{try{return JSON.parse(x.dataset.fields??"[]");}catch{return [];}};
 const emails=()=>Array.from(new Set(picked().map(x=>x.dataset.email??"").filter(Boolean)));
 const clear=()=>{rows().forEach(x=>{x.checked=false;});setNote("");sync();};
 const copy=async()=>{
  const list=emails();
  try{await navigator.clipboard.writeText(list.join(", "));setNote("Copied "+list.length+" email address"+(list.length===1?"":"es")+".");}
  catch{setNote("Could not copy. Your browser blocked clipboard access.");}
 };
 const csv=()=>{
  const lines=[columns.map(cell).join(","),...picked().map(x=>fields(x).map(v=>cell(String(v??""))).join(","))];
  const blob=new Blob(["\ufeff"+lines.join("\r\n")],{type:"text/csv;charset=utf-8"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=fileName+"-"+new Date().toISOString().slice(0,10)+".csv";
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  setNote("Downloaded "+picked().length+" row"+(picked().length===1?"":"s")+" as CSV.");
 };
 const mail=()=>{
  const list=emails();
  if(list.length>MAX_MAIL){setNote("Too many addresses for one email. Select 40 or fewer, or use Copy emails.");return;}
  location.href="mailto:?bcc="+encodeURIComponent(list.join(","));
 };
 const remove=()=>{
  const on=picked();
  if(on.length>MAX_DELETE){setNote("Select "+MAX_DELETE+" or fewer students to delete at once.");return;}
  const q=new URLSearchParams();
  on.forEach(x=>q.append("item",(x.dataset.kind??"")+":"+(x.dataset.id??"")));
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full-page navigation is required on vinext
  location.href="/admin/students/delete/bulk?"+q.toString();
 };
 const preview=scope.slice(0,5).join(", ")+(scope.length>5?" + "+(scope.length-5)+" more":"");
 const tooManyMail=count>0&&emailCount>MAX_MAIL;
 const tooManyDelete=count>MAX_DELETE;
 return <div className="bulk-bar" role="group" aria-label={label+" bulk actions"}>
  <strong className="bulk-count" aria-live="polite">{count?count+" selected":"None selected"}</strong>
  <button type="button" className="btn secondary" onClick={copy} disabled={!count}>Copy emails</button>
  <button type="button" className="btn secondary" onClick={csv} disabled={!count}>Download CSV</button>
  <button type="button" className="btn secondary" onClick={mail} disabled={!count||tooManyMail}>Email selected</button>
  <button type="button" className="btn secondary bulk-danger" onClick={remove} disabled={!count||tooManyDelete}>Delete selected…</button>
  {count>0&&<button type="button" className="textlink" onClick={clear}>Clear selection</button>}
  {count===0&&<span className="admin-field-hint">Select rows below to copy emails, export CSV, send email, or preview bulk deletion.</span>}
  {count>0&&<span className="admin-field-hint" role="status">Scope ({count} {group==="students"?"student":"account"}{count===1?"":"s"}): {preview}.{protectedCount>0?` ${protectedCount} have protected records and will be kept on the delete confirmation screen.`:""}{tooManyMail?` Email selected is disabled for ${emailCount} addresses (max ${MAX_MAIL}); use Copy emails or Download CSV.`:""}{tooManyDelete?` Delete selected is disabled for ${count} rows (max ${MAX_DELETE} at once).`:""}</span>}
  {note&&<span className="admin-field-hint" role="status">{note}</span>}
 </div>;
}
