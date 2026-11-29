"use client";

import {useEffect,useRef,useState} from "react";
import type {PayoutBankDetails} from "@/lib/faculty-payout-bank";

export function PayoutBankReveal({facultyId}:{facultyId:string}){
 const [details,setDetails]=useState<PayoutBankDetails|null>(null);
 const [loading,setLoading]=useState(false),[error,setError]=useState("");
 const pending=useRef<AbortController|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>{
  const clear=()=>{
   pending.current?.abort();pending.current=null;
   if(timer.current!==null)clearTimeout(timer.current);timer.current=null;
  };
  const hide=()=>{clear();setDetails(null);setLoading(false);setError("");};
  const visibility=()=>{if(document.hidden)hide();};
  document.addEventListener("visibilitychange",visibility);
  window.addEventListener("pagehide",hide);
  return ()=>{clear();document.removeEventListener("visibilitychange",visibility);window.removeEventListener("pagehide",hide);};
 },[]);

 async function reveal(){
  if(pending.current)return;
  const current=new AbortController();
  pending.current=current;setLoading(true);setError("");
  try{
   const response=await fetch("/admin/payout-bank/reveal",{method:"POST",body:new URLSearchParams({faculty:facultyId}),credentials:"same-origin",cache:"no-store",redirect:"error",signal:current.signal});
   if(!response.ok){
    if(!current.signal.aborted)setError(response.status===404?"No bank details are saved. Refresh the list.":response.status===403?"Sign in as the Admin Owner to view bank details.":"Bank details could not be opened right now.");
    return;
   }
   const record=await response.json() as {details:PayoutBankDetails};
   if(current.signal.aborted)return;
   setDetails(record.details);
   timer.current=setTimeout(()=>{timer.current=null;setDetails(null);},60_000);
  }catch{if(!current.signal.aborted)setError("Bank details could not be opened right now.");}
  finally{if(pending.current===current){pending.current=null;setLoading(false);}}
 }
 function hide(){
  if(timer.current!==null)clearTimeout(timer.current);timer.current=null;
  setDetails(null);
 }
 return <div className="formpanel">
  {details?<><button type="button" className="btn secondary" onClick={hide}>Hide bank details</button>
   <p role="status">Details hide after one minute or when you switch tabs.</p>
   <dl className="faculty-profile-facts faculty-submission-facts">
    <div><dt>Account holder</dt><dd>{details.holder}</dd></div>
    <div><dt>Bank name</dt><dd>{details.bank}</dd></div>
    <div><dt>Account number</dt><dd>{details.account}</dd></div>
    <div><dt>IFSC code</dt><dd>{details.ifsc}</dd></div>
   </dl></>:<button type="button" className="btn secondary" onClick={reveal} disabled={loading}>{loading?"Opening bank details…":"Show bank details"}</button>}
  {error&&<p className="error" role="alert">{error}</p>}
 </div>;
}
