"use client";
import {useEffect,useState} from "react";
// Mobile input that checks, while typing, whether another account already uses the number.
export function PhoneField({defaultValue="",pattern,title,label="Mobile number *"}:{defaultValue?:string;pattern:string;title:string;label?:string}){
 const [value,setValue]=useState(defaultValue);
 const [res,setRes]=useState<{v:string;taken:boolean}|null>(null);
 let d=value.replace(/[\s()-]/g,"");if(d.startsWith("+91"))d=d.slice(3);else if(/^91\d{10}$/.test(d))d=d.slice(2);else if(/^0\d{10}$/.test(d))d=d.slice(1);
 const ok=/^[6-9]\d{9}$/.test(d);
 useEffect(()=>{
  if(!ok)return;
  const ctl=new AbortController(),t=setTimeout(()=>{
   fetch("/profile/phone?p="+encodeURIComponent(d),{signal:ctl.signal}).then(r=>r.json() as Promise<{taken:boolean}>).then(j=>setRes({v:d,taken:!!j.taken})).catch(()=>{});
  },400);
  return ()=>{clearTimeout(t);ctl.abort();};
 },[d,ok]);
 const taken=ok&&res?.v===d&&res.taken;
 const msg=!ok?"":taken?"✗ This mobile number is already registered with another account.":res?.v===d?"✓ Number is available":"Checking…";
 return <label>{label}<input name="phone" type="tel" inputMode="tel" required maxLength={16} pattern={pattern} title={title} autoComplete="tel-national" value={value} onChange={e=>setValue(e.target.value)} placeholder="98765 43210" aria-invalid={taken||undefined} aria-describedby="phone-status"/>
  <small id="phone-status" role={taken?"alert":"status"} aria-live="polite" style={{color:taken?"var(--danger-ink)":res?.v===d?"var(--accent-dark)":undefined}}>{msg}</small></label>;
}
