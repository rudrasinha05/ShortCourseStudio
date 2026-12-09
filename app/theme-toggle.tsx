"use client";
import {Moon,Sun} from "lucide-react";
import {useSyncExternalStore} from "react";

const subscribeTheme=(cb:()=>void)=>{
 const obs=new MutationObserver(cb);
 obs.observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
 return()=>{obs.disconnect();};
};

// Light and dark themes. The saved choice (or the device setting) is applied before first paint by a small script in the layout.
export function ThemeToggle(){
 const dark=useSyncExternalStore(subscribeTheme,()=>document.documentElement.dataset.theme==="dark",()=>false);
 const flip=()=>{
  const next=dark?"light":"dark";
  document.documentElement.dataset.theme=next;
  try{localStorage.setItem("scs-theme",next);}catch{}
 };
 return <button type="button" className="theme-toggle" onClick={flip} aria-label={dark?"Switch to light mode":"Switch to dark mode"} title={dark?"Light mode":"Dark mode"}>{dark?<Sun size={18} aria-hidden="true"/>:<Moon size={18} aria-hidden="true"/>}</button>;
}
