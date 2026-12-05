"use client";
import {usePathname} from "next/navigation";
import {ArrowLeft} from "lucide-react";

// Real browser "back": goes to the page the visitor was on before this one.
// Only when there is no earlier page at all (new tab, direct link) does it open the Home page.
export function BackButton(){
 const path=usePathname();
 if(path==="/")return null;
 return <div className="wrap back-bar"><button type="button" className="back-button" aria-label="Go back to the previous page" onClick={()=>{
  try{if(history.length>1){history.back();return;}}catch{}
  location.assign("/");
 }}><ArrowLeft size={16} aria-hidden="true"/> Back</button></div>;
}
