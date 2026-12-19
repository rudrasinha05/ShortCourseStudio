"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {Archive,Copy,DoorClosed,DoorOpen,Download,FilePen,Rocket,Trash2,X} from "lucide-react";

const cell=(v:string)=>{const t=/^[=+\-@\t\r]/.test(v)?"'"+v:v;return '"'+t.replace(/"/g,'""')+'"';};
const ACTIONS=[
 {id:"published",label:"Publish",confirm:true,Icon:Rocket},
 {id:"draft",label:"Move to draft",confirm:true,Icon:FilePen},
 {id:"archived",label:"Archive",confirm:true,Icon:Archive},
 {id:"open-applications",label:"Open applications",confirm:true,Icon:DoorOpen},
 {id:"close-applications",label:"Close applications",confirm:true,Icon:DoorClosed},
 {id:"deleted",label:"Delete",confirm:true,Icon:Trash2},
] as const;
const MAX=60;

/** Select-all + bulk actions for the "All courses" table. */
export function CourseBulkTools(){
 const group="courses";
 const [count,setCount]=useState(0);
 const [scope,setScope]=useState<string[]>([]);
 const [note,setNote]=useState("");
 const [pending,setPending]=useState("");
 const form=useRef<HTMLFormElement>(null);
 const rows=useCallback(()=>Array.from(document.querySelectorAll<HTMLInputElement>('input[data-bulk-row="'+group+'"]')),[]);
 const sync=useCallback(()=>{
  const all=rows(),on=all.filter(x=>x.checked);setCount(on.length);
  setScope(on.map(x=>(x.dataset.title||x.dataset.slug||"")+(x.dataset.courseId?" ("+x.dataset.courseId+")":"")));
  const head=document.querySelector<HTMLInputElement>('input[data-bulk-all="'+group+'"]');
  if(head){head.checked=all.length>0&&on.length===all.length;head.indeterminate=on.length>0&&on.length<all.length;}
 },[rows]);
 useEffect(()=>{
  const onChange=(e:Event)=>{
   const t=e.target as HTMLInputElement|null;
   if(!t||t.type!=="checkbox")return;
   if(t.dataset.bulkAll===group)rows().forEach(x=>{x.checked=t.checked;});
   else if(t.dataset.bulkRow!==group)return;
   setNote("");setPending("");sync();
  };
  document.addEventListener("change",onChange);
  const raf=requestAnimationFrame(sync);
  return()=>{document.removeEventListener("change",onChange);cancelAnimationFrame(raf);};
 },[rows,sync]);
 const picked=()=>rows().filter(x=>x.checked);
 const copy=async()=>{
  const ids=picked().map(x=>x.dataset.courseId||x.dataset.slug||"");
  try{await navigator.clipboard.writeText(ids.join("\n"));setNote("Copied "+ids.length+" course ID"+(ids.length===1?"":"s")+".");}
  catch{setNote("Could not copy. Your browser blocked clipboard access.");}
 };
 const csv=()=>{
  const lines=[["Course","Course ID","Slug","Catalogue","Applications","Batch ID","Batch","Starts"].map(cell).join(","),
   ...picked().map(x=>{let f:string[]=[];try{f=JSON.parse(x.dataset.fields??"[]");}catch{}return f.map(v=>cell(String(v??""))).join(",");})];
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob(["\ufeff"+lines.join("\r\n")],{type:"text/csv;charset=utf-8"}));
  a.download="courses-"+new Date().toISOString().slice(0,10)+".csv";
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  setNote("Downloaded "+picked().length+" course"+(picked().length===1?"":"s")+".");
 };
 const run=(id:string,needsConfirm:boolean)=>{
  if(picked().length>MAX){setNote("Select "+MAX+" or fewer courses at once.");return;}
  if(needsConfirm&&pending!==id){setPending(id);return;}
  const f=form.current;if(!f)return;
  f.querySelectorAll("input[name=slug]").forEach(n=>n.remove());
  picked().forEach(x=>{const i=document.createElement("input");i.type="hidden";i.name="slug";i.value=x.dataset.slug??"";f.appendChild(i);});
  (f.elements.namedItem("action") as HTMLInputElement).value=id;
  f.requestSubmit();
 };
 const pendingLabel=ACTIONS.find(a=>a.id===pending)?.label;
 return <div className="bulk-bar" role="group" aria-label="Course bulk actions">
  <form ref={form} method="post" action="/admin/courses/bulk" hidden><input type="hidden" name="action" defaultValue=""/></form>
  <strong className="bulk-count" aria-live="polite">{count?count+" selected":"None selected"}</strong>
  {ACTIONS.map(a=>pending===a.id
   ?<button key={a.id} type="button" className="btn secondary bulk-danger" onClick={()=>run(a.id,true)}>Confirm: {a.label} {count}</button>
   :<button key={a.id} type="button" className={"btn secondary bulk-icon"+(a.id==="deleted"?" bulk-danger":"")} data-tip={a.label} aria-label={a.label} onClick={()=>run(a.id,a.confirm)} disabled={!count||(!!pending&&pending!==a.id)}><a.Icon size={18} aria-hidden="true"/></button>)}
  <button type="button" className="btn secondary bulk-icon" data-tip="Copy course IDs" aria-label="Copy course IDs" onClick={copy} disabled={!count}><Copy size={18} aria-hidden="true"/></button>
  <button type="button" className="btn secondary bulk-icon" data-tip="Download CSV" aria-label="Download CSV" onClick={csv} disabled={!count}><Download size={18} aria-hidden="true"/></button>
  {(count>0||pending)&&<button type="button" className="textlink" onClick={()=>{if(pending){setPending("");}else{rows().forEach(x=>{x.checked=false;});sync();setNote("");}}}>{pending?"Cancel":<><X size={14} aria-hidden="true"/> Clear selection</>}</button>}
  {pending&&<span className="admin-field-hint" role="status">Scope ({count} course{count===1?"":"s"}): {scope.join(", ")}. {pending==="deleted"?"Delete hides these courses from the website, search and applications. Applications, students and payments are kept, and you can restore any course from Deleted courses below.":pending==="published"?"Publish makes these courses visible in the public catalogue (applications stay closed until opened).":pendingLabel+" updates these "+count+" selected course"+(count===1?"":"s")+". Hiding a course also closes its open applications; existing records are kept."}</span>}
  {note&&!pending&&<span className="admin-field-hint" role="status">{note}</span>}
 </div>;
}
