"use client";
import type {ReactNode} from "react";
// A back link that really goes back to the page the visitor came from.
// With no earlier page on this site (new tab, direct link, other site) it opens `href` instead.
export function BackLink({href,className,children}:{href:string;className?:string;children:ReactNode}){
 return <a className={className} href={href} onClick={e=>{
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.button!==0)return;
  try{
   const ref=document.referrer?new URL(document.referrer):null;
   if(ref&&ref.origin===location.origin&&ref.href!==location.href&&history.length>1){e.preventDefault();history.back();}
  }catch{}
 }}>{children}</a>;
}
