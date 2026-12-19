"use client";
import {useEffect,useId,useRef,useState} from "react";

// An overview limited to 3 lines. When it is longer, a "More…" button appears.
// "overlay" (cards): the full text opens on top of the card, so every card keeps exactly the same size.
// "inline" (wide banners): the paragraph simply grows.
export function ClampText({text,lines=3,mode="overlay",className=""}:{text:string;lines?:number;mode?:"overlay"|"inline";className?:string}){
 const [open,setOpen]=useState(false),[long,setLong]=useState(false);
 const p=useRef<HTMLParagraphElement>(null),more=useRef<HTMLButtonElement>(null),less=useRef<HTMLButtonElement>(null);
 const id=useId();
 useEffect(()=>{
  const el=p.current;
  if(!el||typeof ResizeObserver==="undefined")return;
  const check=()=>{if(!(mode==="inline"&&open))setLong(el.scrollHeight>el.clientHeight+1);};
  const ro=new ResizeObserver(check);ro.observe(el);check();
  return()=>ro.disconnect();
 },[text,mode,open]);
 useEffect(()=>{if(open&&mode==="overlay")less.current?.focus();},[open,mode]);
 const close=()=>{setOpen(false);window.setTimeout(()=>more.current?.focus(),0);};
 const style={"--clamp-lines":lines} as React.CSSProperties;
 return <div className={"clamp "+className} data-open={open||undefined}>
  <p ref={p} id={id} className={"clamp-text"+(mode==="inline"&&open?" open":"")} style={style}>{text}</p>
  {long&&!(mode==="inline"&&open)&&<button ref={more} type="button" className="clamp-more" aria-expanded={open} aria-controls={id+"-full"} onClick={()=>setOpen(true)}>More…</button>}
  {mode==="inline"&&open&&<button type="button" className="clamp-more" aria-expanded="true" aria-controls={id} onClick={()=>setOpen(false)}>Less</button>}
  {mode==="overlay"&&open&&<div className="clamp-pop" id={id+"-full"} role="region" aria-label="Full overview" onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();close();}}}>
   <p>{text}</p>
   <button ref={less} type="button" className="clamp-more" onClick={close}>Less</button>
  </div>}
 </div>;
}
