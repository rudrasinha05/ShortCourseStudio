"use client";
import {useEffect,useState} from "react";
import {X} from "lucide-react";
// Thin reminder across the top of the site. Closing it hides it for this browser session only.
export function ProfileBanner({missing,href}:{missing:string;href:string}){
 const key="scs-profile-banner:"+missing;
 const [hidden,setHidden]=useState(false);
 useEffect(()=>{try{if(sessionStorage.getItem(key))setHidden(true);}catch{/* storage can be blocked */}},[key]);
 if(hidden)return null;
 return <div className="profile-banner" role="region" aria-label="Profile reminder">
  <p>Your profile is incomplete. Please finish: {missing}. <a href={href}>Complete your profile</a></p>
  <button type="button" aria-label="Close profile reminder" onClick={()=>{setHidden(true);try{sessionStorage.setItem(key,"1");}catch{/* ignore */}}}><X size={16} aria-hidden="true"/></button>
 </div>;
}
