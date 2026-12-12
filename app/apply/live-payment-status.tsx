"use client";
import {useEffect,useState} from "react";

type Live={state:"paid"|"pending"|"hold_expired"|"late"|"open"};
const copy:Record<string,string>={
 open:"Waiting for your payment. This page refreshes automatically.",
 pending:"Your seat is held while we wait for your payment. This page refreshes automatically.",
 hold_expired:"Your seat hold has expired. Refresh this page to hold a seat again, or contact support if you already paid.",
 late:"We received your payment after your seat hold ended. Our team will move you to another batch or refund you. Please do not pay again.",
 paid:"Payment received. Taking you to your receipt.",
};

export function LivePaymentStatus({id,receipt}:{id:string;receipt:string}){
 const [state,setState]=useState<Live["state"]>("open"),[failed,setFailed]=useState(false);
 useEffect(()=>{
  let stop=false,delay=5000,timer:ReturnType<typeof setTimeout>|undefined;
  async function tick(){
   if(stop)return;
   if(document.visibilityState==="hidden"){timer=setTimeout(tick,delay);return;}
   try{
    const r=await fetch("/apply/payment/live?ref="+encodeURIComponent(id),{cache:"no-store"});
    if(!r.ok)throw new Error("status");
    const data=await r.json() as Live;
    if(stop)return;
    setFailed(false);setState(data.state);delay=5000;
    if(data.state==="paid"){location.assign(receipt);return;}
    if(data.state==="late")return;
   }catch{if(!stop){setFailed(true);delay=Math.min(delay*2,60000);}}
   timer=setTimeout(tick,delay);
  }
  timer=setTimeout(tick,1500);
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&!stop){if(timer)clearTimeout(timer);tick();}});
  return()=>{stop=true;if(timer)clearTimeout(timer);};
 },[id,receipt]);
 const alert=state==="late"||state==="hold_expired";
 return <div className="live-payment-status" role={alert?"alert":"status"} aria-live="polite" data-state={state}>
  <p className={alert?"error":"mutedbox"}>{failed?"We could not refresh your status. Retrying…":copy[state]}</p>
  <div className="actions">
   <a className="btn secondary" href={"/apply/payment?ref="+encodeURIComponent(id)}>Refresh now</a>
   <a className="textlink" href="/contact">Contact support</a>
  </div>
 </div>;
}
