"use client";
import {Moon,Sun} from "lucide-react";
import {useEffect,useState} from "react";

// Light and dark themes. The saved choice (or the device setting) is applied before first paint by a small script in the layout.
export function ThemeToggle(){
 const [dark,setDark]=useState(false);
 useEffect(()=>{setDark(document.documentElement.dataset.theme==="dark");},[]);
 const flip=()=>{
  const next=dark?"light":"dark";
  document.documentElement.dataset.theme=next;
  try{localStorage.setItem("scs-theme",next);}catch{}
  setDark(!dark);
 };
 return <button type="button" className="theme-toggle" onClick={flip} aria-label={dark?"Switch to light mode":"Switch to dark mode"} title={dark?"Light mode":"Dark mode"}>{dark?<Sun size={18} aria-hidden="true"/>:<Moon size={18} aria-hidden="true"/>}</button>;
}
