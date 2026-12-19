"use client";

import {useEffect,useRef,useState,type CSSProperties,type ReactNode} from "react";
import {knownPosterColor,posterColors,sampledPosterColor,type PosterColor} from "@/lib/poster-colors";

// Bundled assets have pre-sampled colors; any future uploaded course artwork
// automatically gets its own palette from actual pixels when its slide is visible.
export function PosterTheme({artwork,hasFaculty,children,className="scs-featured-poster"}:{artwork:string;hasFaculty:boolean;children:ReactNode;className?:string}){
 const ref=useRef<HTMLElement>(null);
 const [sample,setSample]=useState<{artwork:string;color:PosterColor}|null>(null);
 const known=knownPosterColor(artwork);
 const color=known??(sample?.artwork===artwork?sample.color:undefined);
 const palette=posterColors(color);
 useEffect(()=>{
  if(knownPosterColor(artwork))return;
  const article=ref.current;if(!article)return;
  let cancelled=false,started=false;
  let image:HTMLImageElement|undefined,observer:IntersectionObserver|undefined;
  const load=()=>{
   if(started||cancelled)return;
   started=true;observer?.disconnect();
   image=new window.Image();
   image.onload=()=>{
    if(cancelled||!image)return;
    try{
     const canvas=document.createElement("canvas");
     canvas.width=40;canvas.height=40;
     const ctx=canvas.getContext("2d",{willReadFrequently:true});
     if(!ctx)return;
     ctx.drawImage(image,0,0,40,40);
     setSample({artwork,color:sampledPosterColor(ctx.getImageData(0,0,40,40).data)});
    }catch{/* Canvas unavailable: keep neutral palette, never block the poster. */}
   };
   image.src=artwork;
  };
  if(typeof IntersectionObserver==="undefined")load();
  else{
   observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting))load();});
   observer.observe(article);
  }
  return ()=>{cancelled=true;observer?.disconnect();if(image)image.onload=null;};
 },[artwork]);
 const style={"--poster-dark":palette.dark,"--poster-mid":palette.mid,"--poster-light":palette.light,"--poster-accent":palette.accent} as CSSProperties;
 return <article ref={ref} className={className} data-has-faculty={hasFaculty?"true":"false"} style={style}>{children}</article>;
}
