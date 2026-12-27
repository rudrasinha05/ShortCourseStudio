import {env} from "cloudflare:workers";
import {flagEnabled} from "./feature-flags";

// Student-facing status emails (payment receipt, application received/decision, certificate ready).
// Off unless the `transactional_emails` flag is ON and RESEND_API_KEY plus a sender address are set.
// Never throws and never blocks the caller for long: a failed email must not fail a payment or a review.
const cfgEnv=env as unknown as Record<string,unknown>&{DB?:D1Database};
const str=(k:string)=>typeof cfgEnv[k]==="string"?(cfgEnv[k] as string).trim():"";
export const SITE_FALLBACK="https://www.shortcoursestudio.in";
const site=()=>{try{return new URL(str("SITE_URL")).origin;}catch{return SITE_FALLBACK;}};
export const transactionalFrom=()=>str("TRANSACTIONAL_EMAIL_FROM")||str("OTP_EMAIL_FROM")||str("REMINDER_EMAIL_FROM");
export const transactionalEmailReady=()=>Boolean(str("RESEND_API_KEY")&&transactionalFrom());
const clean=(s:string,n=160)=>s.replace(/[\r\n]+/g," ").slice(0,n);

export type MailAttachment={filename:string;content:string;contentType:string};
export async function sendTransactional(to:string|null|undefined,subject:string,text:string,attachments?:MailAttachment[]):Promise<boolean>{
 try{
  const email=(to??"").trim();
  if(!email||!email.includes("@")||!transactionalEmailReady())return false;
  if(!await flagEnabled(cfgEnv.DB??null,"transactional_emails"))return false;
  const response=await fetch("https://api.resend.com/emails",{
   method:"POST",redirect:"manual",signal:AbortSignal.timeout(4000),
   headers:{authorization:"Bearer "+str("RESEND_API_KEY"),"content-type":"application/json"},
   body:JSON.stringify({from:transactionalFrom(),to:[email],subject:clean(subject,200),text,...(attachments?.length?{attachments:attachments.map(a=>({filename:a.filename,content:btoa(unescape(encodeURIComponent(a.content))),content_type:a.contentType}))}:{})}),
  });
  return response.ok;
 }catch{return false;}
}

const footer="\n\nShort Course Studio\n"+SITE_FALLBACK;
const hello=(name:string)=>"Hello "+(clean(name||"",80).trim()||"student")+",\n\n";

export const paymentReceiptEmail=(i:{name:string;course:string;ref:string;paymentId:string;amountPaise:number})=>({
 subject:"Payment received: "+clean(i.course,100),
 text:hello(i.name)+"We have received your payment for "+clean(i.course,120)+".\n\nApplication reference: "+i.ref+"\nPayment ID: "+clean(i.paymentId,60)+"\nAmount: Rs "+(i.amountPaise/100).toFixed(2)+"\n\nYour class access appears in your Dashboard: "+site()+"/student?view=courses\nKeep this email as your receipt."+footer,
});
export const applicationReceivedEmail=(i:{name:string;course:string;ref:string;paymentDue?:boolean})=>({
 subject:"We received your application: "+clean(i.course,100),
 text:hello(i.name)+"We have received your application for "+clean(i.course,120)+".\n\nApplication reference: "+i.ref+(i.paymentDue?"\n\nYour seat is NOT confirmed yet. It is confirmed only after your course fee is paid. If a payment failed or was interrupted, no seat is held for it: open "+site()+"/application-status and try the payment again.":"\nYou can follow its status at "+site()+"/application-status or in your Dashboard.")+footer,
});
export const applicationDecisionEmail=(i:{name:string;course:string;ref:string;accepted:boolean})=>({
 subject:(i.accepted?"Application accepted: ":"Application update: ")+clean(i.course,100),
 text:hello(i.name)+(i.accepted?"Your application for "+clean(i.course,120)+" has been accepted. Open your Dashboard for payment and class access: "+site()+"/student?view=applications":"Your application for "+clean(i.course,120)+" was not accepted this time. You can read more in your Dashboard: "+site()+"/student?view=applications")+"\n\nApplication reference: "+i.ref+footer,
});
export const certificateReadyEmail=(i:{name:string;course:string;certificateId:string})=>({
 subject:"Your certificate is ready: "+clean(i.course,100),
 text:hello(i.name)+"Your certificate for "+clean(i.course,120)+" has been issued.\n\nCertificate ID: "+clean(i.certificateId,60)+"\nAnyone can verify it at "+site()+"/certificate?id="+encodeURIComponent(i.certificateId)+footer,
});

export const classCalendarEmail=(i:{name:string;course:string;batch:string})=>({
 subject:"Your class calendar: "+clean(i.course,100),
 text:hello(i.name)+"The full class schedule for "+clean(i.course,120)+" (batch "+clean(i.batch,40)+") is now confirmed.\n\nThe attached calendar file (.ics) has every class. Open it and tap Add to calendar so you get a reminder before each class. You can also add it later from My courses in your Dashboard: "+site()+"/student?view=courses"+footer,
});
