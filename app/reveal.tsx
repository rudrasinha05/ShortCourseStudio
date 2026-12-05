"use client";
import {useEffect} from "react";

// Sections below the first screen fade and slide in as they are scrolled to. Without JS or with reduced motion they simply stay visible.
export function RevealOnScroll(){
 useEffect(()=>{
  if(window.matchMedia("(prefers-reduced-motion: reduce)").matches||!("IntersectionObserver" in window))return;
  const items=[...document.querySelectorAll<HTMLElement>("[data-reveal]")].filter(el=>el.getBoundingClientRect().top>window.innerHeight*.9);
  items.forEach(el=>el.classList.add("reveal-pending"));
  const io=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){(e.target as HTMLElement).classList.remove("reveal-pending");(e.target as HTMLElement).classList.add("reveal-in");io.unobserve(e.target);}},{threshold:.12});
  items.forEach(el=>io.observe(el));
  return()=>io.disconnect();
 },[]);
 return null;
}
