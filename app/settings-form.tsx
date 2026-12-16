"use client";

import {useEffect,useState,type ReactNode} from "react";
import {Check,LoaderCircle,Save} from "lucide-react";

export function SettingsForm({action,children,label="Save changes"}:{action:string;children:ReactNode;label?:string}){
 const [dirty,setDirty]=useState(false),[pending,setPending]=useState(false),[version,setVersion]=useState(0);
 useEffect(()=>{
  if(!dirty||pending)return;
  const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};
  window.addEventListener("beforeunload",warn);
  return()=>window.removeEventListener("beforeunload",warn);
 },[dirty,pending]);
 useEffect(()=>{
  const restore=()=>setPending(false);
  window.addEventListener("pageshow",restore);
  return()=>window.removeEventListener("pageshow",restore);
 },[]);
 return <form action={action} method="post" className="panel formpanel settings-form" data-managed-form onInput={()=>setDirty(true)} onChange={()=>setDirty(true)} onClick={event=>{if((event.target as HTMLElement).closest("[data-settings-change]"))setDirty(true);}} onSubmit={()=>setPending(true)} onReset={()=>{setDirty(false);setVersion(v=>v+1);}}>
  <div key={version} className="settings-content">{children}</div>
  <div className="sticky-savebar">
   <span className="savebar-state" role="status" aria-live="polite">{pending?<><LoaderCircle className="spin" size={16}/> Saving changes…</>:dirty?<><span className="dirty-dot"/> Unsaved changes</>:<><Check size={16}/> No unsaved changes</>}</span>
   <div className="actions"><button className="btn secondary" type="reset" disabled={!dirty||pending}>Discard</button><button className="btn primary" type="submit" disabled={pending} aria-busy={pending}><Save size={16} aria-hidden="true"/>{pending?"Saving…":label}</button></div>
  </div>
 </form>;
}
