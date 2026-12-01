"use client";
import {useEffect,useState} from "react";
// Username input that checks availability as the student types.
export function UsernameField({name="username",defaultValue="",label="Username",required=true,autoComplete="username",hint}:{name?:string;defaultValue?:string;label?:string;required?:boolean;autoComplete?:string;hint?:string}){
 const [value,setValue]=useState(defaultValue),[state,setState]=useState<"idle"|"checking"|"ok"|"taken"|"format">("idle");
 useEffect(()=>{
  const v=value.trim().toLowerCase();
  if(!v){setState("idle");return;}
  if(!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(v)){setState("format");return;}
  setState("checking");
  const ctl=new AbortController(),t=setTimeout(()=>{
   fetch("/profile/username?u="+encodeURIComponent(v),{signal:ctl.signal}).then(r=>r.json() as Promise<{available:boolean;reason:string}>).then(j=>setState(j.available?"ok":j.reason==="format"?"format":"taken")).catch(()=>setState("idle"));
  },350);
  return ()=>{clearTimeout(t);ctl.abort();};
 },[value]);
 const msg={idle:"",checking:"Checking…",ok:"✓ Username is available",taken:"✗ Already taken — try another",format:"Use 3–32 lowercase letters, numbers, dot, dash or underscore"}[state];
 return <label>{label}<input name={name} value={value} onChange={e=>setValue(e.target.value)} required={required} minLength={3} maxLength={32} pattern="[a-z0-9][a-z0-9._\-]{2,31}" autoComplete={autoComplete} autoCapitalize="none" spellCheck={false} aria-describedby={name+"-status"}/>
  <small id={name+"-status"} role="status" aria-live="polite" style={{color:state==="ok"?"#15803d":state==="taken"||state==="format"?"#b91c1c":undefined}}>{msg||hint||""}</small></label>;
}
