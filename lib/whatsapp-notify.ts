import {cfg,db} from "./enrollment";

// Fast2SMS WhatsApp notices (Indian numbers only). One approved template per event; every
// template needs its own Message ID in the matching FAST2SMS_WA_ID_<NAME> setting. A notice
// is skipped silently when the API key, sender id, template id or the student's opt-in is
// missing, and a provider failure never blocks the main action (apply, review, payment).
export type WaTemplate="APPLICATION_RECEIVED"|"PAYMENT_RECEIVED"|"APPLICATION_ACCEPTED"|"APPLICATION_STATUS"|"CERTIFICATE_READY"|"CLASS_REMINDER";
const settings=()=>cfg as unknown as Record<string,string|undefined>;
export const whatsappNoticeReady=(t:WaTemplate)=>{const s=settings();return !!(s.FAST2SMS_API_KEY&&s.FAST2SMS_WA_PHONE_NUMBER_ID&&/^\d{1,12}$/.test(s["FAST2SMS_WA_ID_"+t]??""));};
// Template variables are joined with "|", so a value must not contain it or a line break.
const clean=(v:string)=>v.replace(/[|\r\n]+/g," ").replace(/\s+/g," ").trim().slice(0,120)||"-";
export const classDateAndTime=(start:string)=>{const d=new Date(start+"+05:30");const f=(o:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat("en-IN",{...o,timeZone:"Asia/Kolkata"}).format(d);return {date:f({day:"numeric",month:"long"}),time:f({hour:"numeric",minute:"2-digit",hour12:true}).toUpperCase()};};
export function indianNumber(raw:string){
 const s=raw.trim().replace(/[ ()-]/g,"");
 if(/^[6-9]\d{9}$/.test(s))return s;
 if(/^(?:\+?91)([6-9]\d{9})$/.test(s))return s.slice(-10);
 return "";
}
export async function sendWhatsappNotice(t:WaTemplate,rawPhone:string,values:string[]){
 if(!whatsappNoticeReady(t))return false;
 const number=indianNumber(rawPhone);
 if(!number)return false;
 const s=settings();
 try{
  const q=new URLSearchParams({message_id:s["FAST2SMS_WA_ID_"+t]??"",phone_number_id:s.FAST2SMS_WA_PHONE_NUMBER_ID??"",numbers:number,variables_values:values.map(clean).join("|")});
  const r=await fetch("https://www.fast2sms.com/dev/whatsapp?"+q.toString().replace(/%7C/g,"|"),{method:"GET",redirect:"manual",signal:AbortSignal.timeout(20000),headers:{authorization:s.FAST2SMS_API_KEY??""}});
  if(!r.ok)return false;
  const j=await r.json().catch(()=>null) as {status?:unknown;return?:unknown}|null;
  return !!j&&(j.status===true||j.status==="true"||j.return===true||j.return==="true");
 }catch{return false;}
}
// Sends only when the student ticked the WhatsApp opt-in on the application form.
export async function whatsappNoticeForApplication(id:string,t:WaTemplate,values:(name:string)=>string[]){
 if(!whatsappNoticeReady(t))return false;
 try{
  const a=await db().prepare("SELECT name,json_extract(form_answers,'$.details.phone') AS phone FROM applications WHERE id=? AND json_valid(form_answers) AND json_extract(form_answers,'$.details.whatsappReminders')=1").bind(id).first<{name:string;phone:string|null}>();
  if(!a?.phone)return false;
  return await sendWhatsappNotice(t,a.phone,values(a.name.split(/\s+/)[0]||a.name));
 }catch{return false;}
}
