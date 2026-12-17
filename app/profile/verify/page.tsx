import "@/app/s3-student.css";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {CheckCircle2,Mail,Smartphone} from "lucide-react";
import {Frame} from "@/app/ui";
import {getSiteUser} from "@/app/site-auth";
import {portalRoleHeader,safePortalTarget} from "@/lib/portal-session";
import {studentAccountId,studentProfile,studentProfilePath} from "@/lib/onboarding";
import {normalizePhone,otpChannels} from "@/lib/contact-otp";
import {db} from "@/lib/enrollment";
export const dynamic="force-dynamic";
export const metadata={title:"Verify your contact details",robots:{index:false,follow:false}};
const notes:Record<string,[string,boolean]>={
 sent:["Code sent. It is valid for 10 minutes.",true],verified:["Verified.",true],wrong:["That code is not correct.",false],expired:["That code expired. Request a new one.",false],
 locked:["Too many wrong attempts. Request a new code.",false],none:["Request a code first.",false],"too-soon":["Please wait a minute before requesting another code.",false],
 failed:["We could not send the code. Try again shortly.",false],unavailable:["Sending codes is not set up on this site yet.",false],invalid:["Check the number or email and try again.",false],
};
export default async function Verify({searchParams}:{searchParams:Promise<{next?:string;channel?:string;result?:string}>}){
 const p=await searchParams,h=await headers(),user=await getSiteUser(),id=studentAccountId(user?.userId??"");
 if(h.get(portalRoleHeader)!=="student"||!id)redirect("/login?return_to=%2Fprofile%2Fverify");
 const next=safePortalTarget(p.next??"/student"),profile=await studentProfile(id);
 if(!profile)redirect(studentProfilePath(next));
 const google=!!await db().prepare("SELECT 1 AS ok FROM student_google_identities WHERE student_id=?").bind(id).first();
 const channels=otpChannels(),phone=normalizePhone(profile.phone);
 const emailDone=google||!!profile.email_verified_at,phoneDone=!!phone&&profile.verified_phone===phone;
 const verifiedCount=Number(emailDone)+Number(phoneDone);
 const note=p.result?notes[p.result]:undefined;
 const mask=(v:string,channel:"email"|"phone")=>{
  if(!v)return "—";
  if(channel==="email"){const [u,d]=v.split("@");return d?u.slice(0,2)+"•".repeat(Math.max(u.length-3,2))+u.slice(-1)+"@"+d:v;}
  return v.slice(0,v.length>10?3:0)+"•".repeat(Math.max(v.length-(v.length>10?6:4),3))+v.slice(-3);
 };
 const row=(channel:"email"|"phone",title:string,target:string,done:boolean,available:boolean,step:number)=>{
  const Icon=channel==="email"?Mail:Smartphone,here=p.channel===channel,stage=here&&(p.result==="sent"||p.result==="wrong");
  return <section className={"vf-row"+(done?" vf-done":"")} aria-label={title}>
   <div className="vf-head">
    <span className="vf-badge" aria-hidden="true">{done?<CheckCircle2 size={20}/>:<Icon size={18}/>}</span>
    <div className="vf-title"><h2>{title}</h2><span className="vf-target">{mask(target,channel)}</span></div>
    <span className={done?"k-pill":"k-pill warn"}>{done?"Verified":"Step "+step}</span>
   </div>
   {done?<p className="vf-msg ok" role="status">{channel==="email"&&google?"Verified with your Google account.":"Verified. Thank you."}</p>:!available?<p className="vf-msg">{channel==="phone"?"Mobile OTP is not switched on yet. You can continue now and we will ask you to verify once it is.":"Email codes are not switched on yet. You can continue now."}</p>:<>
    {note&&here&&<p role={note[1]?"status":"alert"} className={"vf-msg "+(note[1]?"ok":"bad")}>{note[0]}</p>}
    {stage?<form method="post" action="/profile/otp/verify" className="vf-code"><input type="hidden" name="channel" value={channel}/><input type="hidden" name="next" value={next}/>
     <label>Enter the 6-digit code sent to {mask(target,channel)}<input className="s3-otp-input" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="000000" required autoFocus/></label>
     <button className="btn primary">Verify</button></form>:null}
    <form method="post" action="/profile/otp/send" className="vf-send"><input type="hidden" name="channel" value={channel}/><input type="hidden" name="next" value={next}/>
     <button className={stage?"vf-link":"btn primary"}>{stage?"Did not get it? Resend code":"Send code"}</button>
     {!stage&&<small>We will send a 6-digit code. It stays valid for 10 minutes.</small>}</form>
    <a className="vf-link" href={studentProfilePath(next)}>{channel==="phone"?"Wrong number? Change it":"Wrong email? Edit details"}</a>
   </>}
  </section>;
 };
 return <Frame portalHeader={{role:"Student",path:"/student",signedIn:true}}><section className="wrap onboarding-page s3-verify-page vf-page">
  <header className="vf-intro">
   <p className="eyebrow">SHORT COURSE STUDIO</p>
   <h1>Verify your email and mobile</h1>
   <p>One quick step so class links, test alerts and certificate updates always reach you.</p>
   <div className="vf-progress" aria-label={verifiedCount+" of 2 verified"}><span className={emailDone?"on":""}/><span className={phoneDone?"on":""}/><strong>{verifiedCount} of 2 verified</strong></div>
  </header>
  <div className="vf-card">{row("email","Email address",user?.email??"",emailDone,channels.email,1)}{row("phone","Mobile number",phone||profile.phone,phoneDone,channels.phone,2)}</div>
  <div className="actions vf-actions"><a className={verifiedCount===2?"btn primary":"btn secondary"} href={next}>{verifiedCount===2?"Continue":"Skip for now"}</a>{next.startsWith("/apply")&&verifiedCount<2?<a className="btn secondary" href="/student">Finish later</a>:null}</div>
 </section></Frame>;
}
