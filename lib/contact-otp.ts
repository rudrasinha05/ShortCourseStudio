import {cfg,db,secureEqual} from "./enrollment";
import {checkRateLimit} from "./rate-limit";

export type Channel="email"|"phone";
const ttl=10*60e3,cooldown=45e3,maxAttempts=5,maxSendsPerWindow=5,maxVerifiesPerWindow=15;
const settings=cfg as unknown as Record<string,string|undefined>;
const fromAddress=()=>settings.OTP_EMAIL_FROM||settings.TRANSACTIONAL_EMAIL_FROM||settings.REMINDER_EMAIL_FROM||settings.FACULTY_EMAIL_FROM||"";
export const otpChannels=()=>({
 email:!!(settings.RESEND_API_KEY&&fromAddress()),
 phone:whatsappReady()||!!(settings.TWILIO_ACCOUNT_SID&&settings.TWILIO_AUTH_TOKEN&&settings.TWILIO_FROM),
});
// Fast2SMS WhatsApp OTP (Indian numbers only; needs an approved authentication template, no DLT).
function whatsappReady(){return !!(settings.FAST2SMS_API_KEY&&settings.FAST2SMS_WA_MESSAGE_ID&&settings.FAST2SMS_WA_PHONE_NUMBER_ID);}
const twilioReady=()=>!!(settings.TWILIO_ACCOUNT_SID&&settings.TWILIO_AUTH_TOKEN&&settings.TWILIO_FROM);
async function sendWhatsapp(target:string,code:string){
 const q=new URLSearchParams({message_id:settings.FAST2SMS_WA_MESSAGE_ID??"",phone_number_id:settings.FAST2SMS_WA_PHONE_NUMBER_ID??"",numbers:target.slice(3),variables_values:code});
 const r=await fetch("https://www.fast2sms.com/dev/whatsapp?"+q.toString().replace(/%7C/g,"|"),{method:"GET",redirect:"manual",signal:AbortSignal.timeout(20000),headers:{authorization:settings.FAST2SMS_API_KEY??""}});
 if(!r.ok)return false;
 const j=await r.json().catch(()=>null) as {status?:unknown;return?:unknown}|null;
 return !!j&&(j.status===true||j.status==="true"||j.return===true||j.return==="true");
}
// Indian 10-digit numbers get +91; others must carry their country code. Returns "" when invalid.
export function normalizePhone(raw:string){
 const s=raw.trim().replace(/[ ()-]/g,"");
 if(/^[6-9]\d{9}$/.test(s))return "+91"+s;
 if(/^91[6-9]\d{9}$/.test(s))return "+"+s;
 if(/^\+[1-9]\d{6,14}$/.test(s))return s;
 return "";
}
async function digest(text:string){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text)))).map(b=>b.toString(16).padStart(2,"0")).join("");}
const newCode=()=>String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,"0");
async function deliver(channel:Channel,target:string,code:string){
 const text="Your Short Course Studio verification code is "+code+". It expires in 10 minutes. Do not share it with anyone.";
 try{
  if(channel==="email"){
   const r=await fetch("https://api.resend.com/emails",{method:"POST",redirect:"manual",signal:AbortSignal.timeout(8000),headers:{authorization:"Bearer "+settings.RESEND_API_KEY,"content-type":"application/json"},
    body:JSON.stringify({from:fromAddress(),to:[target],subject:"Your Short Course Studio verification code",text})});
   return r.ok;
  }
  if(whatsappReady()&&/^\+91[6-9]\d{9}$/.test(target)){
   if(await sendWhatsapp(target,code))return true;
   if(!twilioReady())return false;
  }
  const auth=btoa(settings.TWILIO_ACCOUNT_SID+":"+settings.TWILIO_AUTH_TOKEN);
  const r=await fetch("https://api.twilio.com/2010-04-01/Accounts/"+encodeURIComponent(settings.TWILIO_ACCOUNT_SID??"")+"/Messages.json",{method:"POST",redirect:"manual",signal:AbortSignal.timeout(8000),
   headers:{authorization:"Basic "+auth,"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({To:target,From:settings.TWILIO_FROM??"",Body:text})});
  return r.ok;
 }catch{return false;}
}
export type SendResult="sent"|"unavailable"|"too-soon"|"failed"|"invalid";
export async function sendOtp(studentId:string,channel:Channel,rawTarget:string,now=Date.now()):Promise<SendResult>{
 const target=channel==="phone"?normalizePhone(rawTarget):rawTarget.trim().toLowerCase();
 if(!target)return "invalid";
 if(!otpChannels()[channel])return "unavailable";
 const d=db(),prior=await d.prepare("SELECT sent_at FROM contact_otps WHERE student_id=? AND channel=?").bind(studentId,channel).first<{sent_at:number}>();
 if(prior&&now-prior.sent_at<cooldown)return "too-soon";
 if(!await checkRateLimit(null,{action:"otp-send",subject:studentId+":"+channel,limit:maxSendsPerWindow,now}))return "too-soon";
 const code=newCode();
 await d.prepare("INSERT INTO contact_otps(student_id,channel,target,code_hash,expires_at,attempts,sent_at) VALUES(?,?,?,?,?,0,?) ON CONFLICT(student_id,channel) DO UPDATE SET target=excluded.target,code_hash=excluded.code_hash,expires_at=excluded.expires_at,attempts=0,sent_at=excluded.sent_at")
  .bind(studentId,channel,target,await digest(studentId+":"+channel+":"+target+":"+code),now+ttl,now).run();
 if(await deliver(channel,target,code))return "sent";
 await d.prepare("DELETE FROM contact_otps WHERE student_id=? AND channel=?").bind(studentId,channel).run();
 return "failed";
}
export type VerifyResult="verified"|"wrong"|"expired"|"locked"|"none";
export async function verifyOtp(studentId:string,channel:Channel,code:string,now=Date.now()):Promise<VerifyResult>{
 if(!await checkRateLimit(null,{action:"otp-verify",subject:studentId+":"+channel,limit:maxVerifiesPerWindow,now}))return "locked";
 const d=db(),row=await d.prepare("SELECT target,code_hash,expires_at,attempts FROM contact_otps WHERE student_id=? AND channel=?").bind(studentId,channel).first<{target:string;code_hash:string;expires_at:number;attempts:number}>();
 if(!row)return "none";
 if(row.expires_at<now){await d.prepare("DELETE FROM contact_otps WHERE student_id=? AND channel=?").bind(studentId,channel).run();return "expired";}
 if(row.attempts>=maxAttempts)return "locked";
 if(!/^\d{6}$/.test(code)||!secureEqual(await digest(studentId+":"+channel+":"+row.target+":"+code),row.code_hash)){
  await d.prepare("UPDATE contact_otps SET attempts=attempts+1 WHERE student_id=? AND channel=?").bind(studentId,channel).run();
  return "wrong";
 }
 const stamp=new Date(now).toISOString();
 await d.batch([
  channel==="email"?d.prepare("UPDATE student_onboarding SET email_verified_at=? WHERE student_id=?").bind(stamp,studentId)
   :d.prepare("UPDATE student_onboarding SET verified_phone=? WHERE student_id=?").bind(row.target,studentId),
  d.prepare("DELETE FROM contact_otps WHERE student_id=? AND channel=?").bind(studentId,channel),
 ]);
 return "verified";
}
