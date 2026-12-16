"use client";
import {useEffect,useId,useState} from "react";
import {UserRound} from "lucide-react";
// Username input that checks availability as the student types.
export function UsernameField({name="username",defaultValue="",label="Username",required=true,autoComplete="username",hint,placeholder,suggestFrom}:{suggestFrom?:{name:string;email:string};name?:string;defaultValue?:string;label?:string;required?:boolean;autoComplete?:string;hint?:string;placeholder?:string}){
 const id=useId();
 const [value,setValue]=useState(defaultValue),[lookup,setLookup]=useState<{v:string;status:"idle"|"ok"|"taken"|"format"}|null>(null);
 const v=value.trim().toLowerCase();
 const [ideas,setIdeas]=useState<string[]>([]);
 const sf=suggestFrom?suggestFrom.name+"|"+suggestFrom.email:"";
 useEffect(()=>{
  if(!sf)return;
  const [nm,em]=sf.split("|");
  const clean=(x:string)=>x.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g,"");
  const parts=nm.split(/\s+/).map(clean).filter(Boolean),first=parts[0]??"",last=parts.length>1?parts[parts.length-1]:"",local=clean(em.split("@")[0]??"");
  const d=()=>String(Math.floor(10+Math.random()*90)),d3=()=>String(Math.floor(100+Math.random()*900));
  const raw=[first&&last?first+"."+last:"",first&&last?first+"_"+last+d():"",local?local+"."+d():"",first&&local&&local!==first?first+"."+local:"",last&&first?last+"-"+first[0]+d():"",first?first+d3():"",local?local+"_"+d3():"",first&&last?first[0]+last+d():""];
  const cands=[...new Set(raw.map(x=>x.slice(0,32)).filter(x=>/^[a-z0-9][a-z0-9._-]{2,31}$/.test(x)))].slice(0,8);
  const ctl=new AbortController();
  Promise.all(cands.map(c=>fetch("/profile/username?u="+encodeURIComponent(c),{signal:ctl.signal}).then(r=>r.json() as Promise<{available:boolean}>).then(j=>j.available?c:"").catch(()=>""))).then(r=>setIdeas(r.filter(Boolean).slice(0,3)));
  return ()=>ctl.abort();
 },[sf]);
 const valid=/^[a-z0-9][a-z0-9._-]{2,31}$/.test(v);
 useEffect(()=>{
  if(!v||!valid)return;
  const ctl=new AbortController(),t=setTimeout(()=>{
   fetch("/profile/username?u="+encodeURIComponent(v),{signal:ctl.signal})
    .then(r=>r.json() as Promise<{available:boolean;reason:string}>)
    .then(j=>setLookup({v,status:j.available?"ok":j.reason==="format"?"format":"taken"}))
    .catch(e=>{if((e as {name?:string})?.name!=="AbortError")setLookup({v,status:"idle"});});
  },350);
  return ()=>{clearTimeout(t);ctl.abort();};
 },[v,valid]);
 const state=!v?"idle":!valid?"format":lookup?.v===v?lookup.status:"checking";
 const msg={idle:"",checking:"Checking…",ok:"✓ Username is available",taken:"✗ Already taken — try another",format:"Use 3–32 lowercase letters, numbers, dot, dash or underscore"}[state];
 return <label>{label}<span className="username-input"><UserRound size={17} aria-hidden="true"/><input name={name} value={value} onChange={e=>setValue(e.target.value)} required={required} minLength={3} maxLength={32} pattern="[a-z0-9][a-z0-9._\-]{2,31}" autoComplete={autoComplete} autoCapitalize="none" spellCheck={false} placeholder={placeholder} aria-describedby={hint?id+"-hint "+id+"-status":id+"-status"}/></span>
  {hint&&<small id={id+"-hint"}>{hint}</small>}
  {ideas.length>0&&<span className="username-ideas" style={{display:"flex",flexWrap:"wrap",gap:8,alignItems:"center",marginTop:6}}><small>Suggestions:</small>{ideas.map(i=><button key={i} type="button" className="btn secondary" style={{padding:"4px 10px",minHeight:0}} onClick={()=>setValue(i)}>{i}</button>)}</span>}
  <small id={id+"-status"} role="status" aria-live="polite" style={{color:state==="ok"?"var(--accent-dark)":state==="taken"||state==="format"?"var(--danger-ink)":undefined}}>{msg}</small></label>;
}
