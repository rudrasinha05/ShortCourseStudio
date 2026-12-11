"use client";
import {useState} from "react";
import {RefreshCw} from "lucide-react";

export function PaymentStatusCheck({id,token,buttonLabel="Check payment status",receipt,onReceipt}:{id:string;token?:string;buttonLabel?:string;receipt:string;onReceipt?:boolean}){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[failed,setFailed]=useState(false);
 async function check(){
  setBusy(true);setMessage("");setFailed(false);
  try{
   const response=await fetch("/api/payments/reconcile",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,token})});
   const data=await response.json() as {error?:string;paymentState?:string};
   if(!response.ok){setFailed(true);throw new Error(data.error||"Payment status could not be checked.");}
   if(data.paymentState==="paid"||data.paymentState==="test_paid"){
    if(onReceipt)location.reload();else location.assign(receipt);
    return;
   }
   setMessage(data.paymentState==="late"?"We received your payment after your seat hold ended. Our team will move you to another batch or refund you. Please do not pay again.":data.paymentState==="pending"?"Razorpay shows the payment is awaiting capture. Please do not pay again.":"No captured payment was found. If your bank shows a debit, contact support before retrying.");
  }catch(e){setFailed(true);setMessage(e instanceof Error?e.message:"Payment status could not be checked.");}
  finally{setBusy(false);}
 }
 return <div className="payment-status-check">
  <button className="btn secondary" type="button" disabled={busy} onClick={check}><RefreshCw size={15} aria-hidden="true"/> {busy?"Checking Razorpay…":buttonLabel}</button>
  {message&&<div role={failed?"alert":"status"} className={failed?"error":"mutedbox"}>
   <p>{message}</p>
   <div className="actions">
    <button className="btn secondary" type="button" disabled={busy} onClick={check}>Retry status check</button>
    {onReceipt&&<a className="textlink" href={"/apply/payment?ref="+encodeURIComponent(id)}>Return to payment checkout</a>}
    <a className="textlink" href="/contact">Contact support</a>
    <a className="textlink" href="/help">Help &amp; support</a>
   </div>
  </div>}
 </div>;
}
