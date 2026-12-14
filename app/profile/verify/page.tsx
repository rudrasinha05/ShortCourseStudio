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
 const card=(channel:"email"|"phone",title:string,target:string,done:boolean,available:boolean)=>{
  const Icon=channel==="email"?Mail:Smartphone;
  return <section className="panel formpanel s3-verify-card" aria-label={title} style={{marginTop:0}}>
   <div className="s3-card-head-row" style={{marginBottom:0}}>
    <h3 style={{display:"flex",alignItems:"center",gap:8,margin:0}}><Icon size={18} aria-hidden="true" style={{color:"var(--k-accent)"}}/> {title} {done?"✓ Verified":""}</h3>
    <span className={done?"k-pill":"k-pill warn"}>{done?<><CheckCircle2 size={14} aria-hidden="true"/> Verified</>:"Pending"}</span>
   </div>
   <div className="s3-verify-target">{target||"—"}</div>
   {done?<p className="success" role="status">This is verified.</p>:!available?<p className="mutedbox">Code delivery is not set up on this site yet. You will be asked to verify as soon as it is.</p>:<>
    {note&&p.channel===channel&&<p role={note[1]?"status":"alert"} className={note[1]?"success":"error"}>{note[0]}</p>}
    <form method="post" action="/profile/otp/send"><input type="hidden" name="channel" value={channel}/><input type="hidden" name="next" value={next}/><button className="btn secondary">Send code</button></form>
    <form method="post" action="/profile/otp/verify" className="portal-fields"><input type="hidden" name="channel" value={channel}/><input type="hidden" name="next" value={next}/>
     <label>6-digit code<input className="s3-otp-input" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="000000" required/></label><button className="btn primary" style={{alignSelf:"end"}}>Verify</button></form>
   </>}
  </section>;
 };
 return <Frame portalHeader={{role:"Student",path:"/student",signedIn:true}}><section className="wrap onboarding-page s3-verify-page">
  <header className="s3-page-head">
   <div className="s3-page-head-copy">
    <p className="eyebrow">SHORT COURSE STUDIO</p>
    <h1>Verify your email and mobile</h1>
    <p>Confirm your contact details with a 6-digit one-time code so you never miss class links, test alerts or certificate updates.</p>
   </div>
   <span className={verifiedCount===2?"k-pill":"k-pill warn"}>{verifiedCount} of 2 verified</span>
  </header>
  <div className="s3-progress-wrap">
   <div className="s3-progress-head"><span>Verification progress</span><strong className="s3-mono">{Math.round((verifiedCount/2)*100)}%</strong></div>
   <div className="s3-progress-track" aria-hidden="true"><div className="s3-progress-fill" style={{width:`${(verifiedCount/2)*100}%`}}/></div>
  </div>
  <div className="grid s3-verify-grid">{card("email","Email",user?.email??"",emailDone,channels.email)}{card("phone","Mobile number",phone||profile.phone,phoneDone,channels.phone)}</div>
  <div className="actions"><a className="btn primary" href={next}>Continue</a><a className="btn secondary" href={studentProfilePath(next)}>Edit profile details</a>{next.startsWith("/apply")&&verifiedCount<2?<a className="btn secondary" href="/student">Finish later</a>:null}</div>
 </section></Frame>;
}
