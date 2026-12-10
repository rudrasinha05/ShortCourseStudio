"use client";

import {useEffect} from "react";
import {installCardEffects} from "./card-effects";

/** Progressive enhancement: forms still submit natively and work without JavaScript. */
export function InteractionEnhancements(){
 useEffect(()=>{
  const cleanupCards=installCardEffects();
  const dirty=new Set<HTMLFormElement>();
  const prefix="scs:form-draft:";
  const page=new URL(window.location.href);
  const draftKey=(form:HTMLFormElement)=>prefix+page.pathname+":"+(page.searchParams.get("ref")??page.searchParams.get("course")??"")+":"+form.getAttribute("action");
  const editable=(element:unknown):element is HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement=>element instanceof HTMLInputElement||element instanceof HTMLTextAreaElement||element instanceof HTMLSelectElement;
  const safe=(field:HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement)=>!!field.name&&!/token|code|password|consent|signature|secret|reference|^ref$|^id$|^slug$|^batch$/i.test(field.name)&&!(field instanceof HTMLInputElement&&["hidden","file","password","submit","button","checkbox","radio"].includes(field.type));
  const setDraft=(form:HTMLFormElement)=>{
   if(!form.hasAttribute("data-local-draft"))return;
   const values:Record<string,string|boolean>={};
   for(const field of Array.from(form.elements))if(editable(field)&&safe(field))values[field.name]=field instanceof HTMLInputElement&&["checkbox","radio"].includes(field.type)?field.checked:field.value;
   try{sessionStorage.setItem(draftKey(form),JSON.stringify({time:Date.now(),values}));}catch{/* Storage is optional. */}
  };
  const errorFor=(field:HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement)=>{
   if(!field.form)return;
   let message=field.parentElement?.querySelector<HTMLElement>(".field-error");
   if(field.validity.valid){field.removeAttribute("aria-invalid");if(message){const ids=field.getAttribute("aria-describedby")?.split(" ").filter(id=>id!==message?.id);if(ids?.length)field.setAttribute("aria-describedby",ids.join(" "));else field.removeAttribute("aria-describedby");message.remove();}return;}
   field.setAttribute("aria-invalid","true");
   if(!message){message=document.createElement("span");message.className="field-error";message.id="field-error-"+crypto.randomUUID();field.insertAdjacentElement("afterend",message);field.setAttribute("aria-describedby",[field.getAttribute("aria-describedby"),message.id].filter(Boolean).join(" "));}
   message.textContent=field.validationMessage;
  };
  const edit=(event:Event)=>{
   const field=event.target;if(!(field instanceof Element))return;
   const form=field.closest<HTMLFormElement>('form[method="post"]');
   if(!form)return;
   if(!form.hasAttribute("data-managed-form"))dirty.add(form);
   if(editable(field)&&field.hasAttribute("aria-invalid"))errorFor(field);
   setDraft(form);
  };
  const invalid=(event:Event)=>{if(event.target instanceof Element&&editable(event.target))errorFor(event.target);};
  const submit=(event:SubmitEvent)=>{
   const form=event.target;if(!(form instanceof HTMLFormElement)||form.method!=="post"||event.defaultPrevented)return;
   dirty.delete(form);
   if(form.hasAttribute("data-managed-form"))return;
   if(form.classList.contains("is-saving")){event.preventDefault();return;}
   form.classList.add("is-saving");form.setAttribute("aria-busy","true");
   const status=document.createElement("p");status.className="form-submit-status";status.setAttribute("role","status");status.textContent="Saving your details…";form.appendChild(status);
  };
  const warn=(event:BeforeUnloadEvent)=>{if(dirty.size){event.preventDefault();event.returnValue="";}};
  const reset=()=>{dirty.clear();document.querySelectorAll<HTMLFormElement>("form.is-saving").forEach(form=>{form.classList.remove("is-saving");form.removeAttribute("aria-busy");form.querySelector(".form-submit-status")?.remove();});};
  for(const form of document.querySelectorAll<HTMLFormElement>("form[data-local-draft]")){
   try{
    const value=sessionStorage.getItem(draftKey(form));
    if(value){const draft=JSON.parse(value) as {time:number;values:Record<string,string|boolean>};
     if(Date.now()-draft.time<3600000){for(const field of Array.from(form.elements))if(editable(field)&&safe(field)&&Object.hasOwn(draft.values,field.name)){
      const saved=draft.values[field.name];if(typeof saved==="boolean"&&field instanceof HTMLInputElement)field.checked=saved;else if(typeof saved==="string"&&!(field instanceof HTMLSelectElement&&field.multiple))field.value=saved;
     }}else sessionStorage.removeItem(draftKey(form));
    }
   }catch{/* Malformed or unavailable drafts must not prevent form use. */}
  }
  // Discard only this tab's application draft after a successful application redirect.
  if(page.pathname==="/apply/billing"&&page.searchParams.has("ref"))try{Object.keys(sessionStorage).filter(key=>key.startsWith(prefix+"/apply:")).forEach(key=>sessionStorage.removeItem(key));}catch{/* Optional storage. */}
  if(page.pathname==="/apply/payment"&&page.searchParams.has("ref"))try{Object.keys(sessionStorage).filter(key=>key.startsWith(prefix+"/apply/billing:")).forEach(key=>sessionStorage.removeItem(key));}catch{/* Optional storage. */}
  document.addEventListener("input",edit);document.addEventListener("change",edit);document.addEventListener("invalid",invalid,true);document.addEventListener("submit",submit);window.addEventListener("beforeunload",warn);window.addEventListener("pageshow",reset);
  return()=>{cleanupCards();document.removeEventListener("input",edit);document.removeEventListener("change",edit);document.removeEventListener("invalid",invalid,true);document.removeEventListener("submit",submit);window.removeEventListener("beforeunload",warn);window.removeEventListener("pageshow",reset);document.querySelectorAll(".field-error,.form-submit-status").forEach(item=>item.remove());};
 },[]);
 return null;
}
