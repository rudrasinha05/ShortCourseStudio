"use client";
import {useEffect,useId,useRef,useState} from "react";

const MOBILE="(max-width:767px)";

/** Measure the actual paragraph width, including the inline disclosure itself. */
export function CourseDescription({text,always=false,moreLabel="more...",cue=false}:{text:string;always?:boolean;moreLabel?:string;cue?:boolean}){
 const id=useId(),ref=useRef<HTMLParagraphElement>(null);
 const [expanded,setExpanded]=useState(false);
 const [preview,setPreview]=useState<string|null>(null);
 useEffect(()=>{
  const node=ref.current;
  if(!node)return;
  const media=window.matchMedia(MOBILE);
  let cancelled=false,lastWidth=0;
  function measure(){
   if(cancelled||!node)return;
   if(!always&&!media.matches){lastWidth=0;setPreview(null);return;}
   const width=node.clientWidth;
   if(!width)return;
   lastWidth=width;
   // A temporary invisible paragraph inherits the real typography for each
   // course card and tests exactly how much text fits with the inline button.
   const probe=node.cloneNode(false) as HTMLParagraphElement;
   probe.removeAttribute("id");
   probe.setAttribute("aria-hidden","true");
   probe.dataset.measure="true";
   Object.assign(probe.style,{position:"absolute",visibility:"hidden",pointerEvents:"none",display:"block",width:width+"px",height:"auto",minHeight:"0",maxHeight:"none",overflow:"visible",margin:"0",textAlignLast:"auto",webkitLineClamp:"unset"});
   node.parentElement?.appendChild(probe);
   try{
    probe.textContent="M";
    const lineHeight=probe.getBoundingClientRect().height;
    if(!lineHeight)return;
    const fits=()=>probe.getBoundingClientRect().height<=lineHeight*3+1;
    probe.textContent=text;
    if(fits()){setPreview(null);return;}
    const toggle=document.createElement(cue?"span":"button");
    if(!cue)(toggle as HTMLButtonElement).type="button";toggle.className="scs-course-description-toggle";toggle.textContent=moreLabel;
    const gap=!moreLabel.startsWith("...");
    const words=text.trim().split(/\s+/);
    const findPrefix=(tokens:string[],separator:string)=>{
     let low=0,high=tokens.length,best="";
     while(low<=high){
      const mid=Math.floor((low+high)/2),candidate=tokens.slice(0,mid).join(separator);
      probe.replaceChildren(document.createTextNode(candidate+(candidate&&gap?" ":"")),toggle);
      if(fits()){best=candidate;low=mid+1;}else high=mid-1;
     }
     return best;
    };
    setPreview(findPrefix(words," ")||findPrefix(Array.from(text.trim()),""));
   }finally{probe.remove();}
  }
  const observe=()=>{if(node.clientWidth!==lastWidth)measure();};
  const observer=new ResizeObserver(observe);
  observer.observe(node);media.addEventListener("change",measure);
  measure();document.fonts?.ready.then(measure);
  return ()=>{cancelled=true;observer.disconnect();media.removeEventListener("change",measure);};
 },[text,always,moreLabel,cue]);
 const truncated=preview!==null&&!expanded;
 return <p id={id} ref={ref} className="scs-course-description-text" data-truncated={truncated} data-expanded={expanded}>
  <span className="scs-description-desktop">{text}</span>
  <span className="scs-description-mobile">{truncated?preview:text}{preview!==null&&<>{moreLabel.startsWith("...")&&!expanded?"":" "}{cue?<span className="scs-course-description-toggle" aria-hidden="true">{moreLabel}</span>:<button type="button" className="scs-course-description-toggle" aria-expanded={expanded} aria-controls={id} onClick={()=>setExpanded(v=>!v)}>{expanded?"less":moreLabel}</button>}</>}</span>
 </p>;
}
