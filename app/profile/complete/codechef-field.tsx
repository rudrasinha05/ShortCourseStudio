"use client";
import {useEffect,useState} from "react";
// CodeChef username input that confirms the account exists while the student types.
export function CodechefField({defaultValue=""}:{defaultValue?:string}){
 const [value,setValue]=useState(defaultValue);
 const [res,setRes]=useState<{v:string;status:string}|null>(null);
 const v=value.trim(),valid=/^[A-Za-z][A-Za-z0-9_]{2,13}$/.test(v);
 useEffect(()=>{
  if(!valid)return;
  const ctl=new AbortController(),t=setTimeout(()=>{
   fetch("/profile/codechef?u="+encodeURIComponent(v),{signal:ctl.signal}).then(r=>r.json() as Promise<{status:string}>).then(j=>setRes({v,status:j.status})).catch(()=>{});
  },500);
  return ()=>{clearTimeout(t);ctl.abort();};
 },[v,valid]);
 const st=!v?"idle":!valid?"format":res?.v===v?res.status:"checking";
 const msg={idle:"",format:"3–14 characters, start with a letter, then letters, numbers or underscore",checking:"Checking CodeChef…",found:"✓ CodeChef account found",missing:"✗ This CodeChef username was not found. Check the spelling on codechef.com.",unknown:"Could not reach CodeChef just now. We will check again when you save.",auth:""}[st]??"";
 const bad=st==="missing"||st==="format";
 return <label>CodeChef username * <span className="apply-optional">We check it exists</span><input name="codechef_id" required minLength={3} maxLength={14} pattern="[A-Za-z][A-Za-z0-9_]{2,13}" title="3 to 14 characters. Start with a letter, then letters, numbers or underscore." autoCapitalize="none" spellCheck={false} value={value} onChange={e=>setValue(e.target.value)} aria-invalid={bad||undefined} aria-describedby="codechef-status"/>
  <small id="codechef-status" role={st==="missing"?"alert":"status"} aria-live="polite" style={{color:st==="found"?"var(--accent-dark)":bad?"var(--danger-ink)":undefined}}>{msg}</small></label>;
}
