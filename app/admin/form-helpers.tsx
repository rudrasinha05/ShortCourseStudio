"use client";
import {useEffect} from "react";

/**
 * Progressive enhancement for long admin forms: live character counters on limited text areas
 * and an "Unsaved changes" flag that clears on save. Works on the form with the given id.
 */
export function FormHelpers({formId}:{formId:string}){
 useEffect(()=>{
  const form=document.getElementById(formId) as HTMLFormElement|null;
  if(!form)return;
  const cleanups:(()=>void)[]=[];
  form.querySelectorAll<HTMLTextAreaElement>("textarea[maxlength]").forEach(el=>{
   const max=Number(el.getAttribute("maxlength"));
   if(!max)return;
   const out=document.createElement("small");out.className="admin-count";out.setAttribute("aria-live","off");
   el.insertAdjacentElement("afterend",out);
   const upd=()=>{const n=el.value.length;out.textContent=n+" / "+max;out.dataset.near=n>max*.9?"yes":"no"};
   upd();el.addEventListener("input",upd);cleanups.push(()=>{el.removeEventListener("input",upd);out.remove()});
  });
  let dirty=false;
  const flag=document.querySelector<HTMLElement>("[data-dirty-flag='"+formId+"']");
  const mark=()=>{if(!dirty){dirty=true;form.dataset.dirty="yes";if(flag)flag.hidden=false}};
  const clear=()=>{dirty=false};
  const warn=(e:BeforeUnloadEvent)=>{if(dirty){e.preventDefault();e.returnValue=""}};
  form.addEventListener("input",mark);form.addEventListener("change",mark);form.addEventListener("submit",clear);
  window.addEventListener("beforeunload",warn);
  cleanups.push(()=>{form.removeEventListener("input",mark);form.removeEventListener("change",mark);form.removeEventListener("submit",clear);window.removeEventListener("beforeunload",warn)});
  return()=>cleanups.forEach(f=>f());
 },[formId]);
 return null;
}

/** Sticky save bar shown at the bottom of a long form. */
export function SaveBar({formId,label}:{formId:string;label:string}){
 return <div className="admin-savebar"><span data-dirty-flag={formId} hidden>● Unsaved changes</span><button className="btn primary">{label}</button></div>;
}
