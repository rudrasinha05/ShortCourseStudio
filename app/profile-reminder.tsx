"use client";
import {useState,useSyncExternalStore} from "react";
import {X} from "lucide-react";
const listeners=new Set<()=>void>();
const subscribe=(cb:()=>void)=>{listeners.add(cb);return()=>{listeners.delete(cb);};};
const isHidden=(key:string)=>{try{return Boolean(sessionStorage.getItem(key));}catch{return false;}};
// Thin reminder across the top of the site. Closing it hides it for this browser session only.
export function ProfileBanner({missing,href}:{missing:string;href:string}){
 const key="scs-profile-banner:"+missing;
 const [dismissed,setDismissed]=useState(false);
 const storedHidden=useSyncExternalStore(subscribe,()=>isHidden(key),()=>false);
 if(dismissed||storedHidden)return null;
 return <div className="profile-banner" role="region" aria-label="Profile reminder">
  <p>Your profile is incomplete. Please finish: {missing}. <a href={href}>Complete your profile</a></p>
  <button type="button" className="profile-banner-close" aria-label="Close profile reminder" onClick={()=>{setDismissed(true);try{sessionStorage.setItem(key,"1");}catch{/* ignore */}listeners.forEach(cb=>cb());}}><X size={16} aria-hidden="true"/></button>
 </div>;
}
