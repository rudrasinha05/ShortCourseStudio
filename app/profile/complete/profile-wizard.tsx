"use client";
import {useRef,useState} from "react";
import {StudentPrivacyConsent} from "@/app/student-privacy-consent";
import {ProgrammeField} from "./programme-field";
import {WizardPhoto} from "./wizard-photo";
import {UsernameField} from "@/app/username-field";
import type {StudentOnboarding} from "@/lib/onboarding";
import {INDIAN_STATES,MOBILE_PATTERN,GENDERS,CAREER_GOALS} from "@/lib/profile-rules";
import {GLBAJAJ,GREATER_NOIDA_COLLEGES,OTHER_COLLEGE,isListedCollege} from "@/lib/colleges";
import "./profile-wizard.css";

const STEPS=[["Contact","How we reach you"],["College","Where you study"],["Personal","About you and your family"],["Address","Where you live"],["Coding & career","Your profiles and goal"],["Confirm","Consent and save"]] as const;
const NAME_PATTERN="[\\p{L}][\\p{L}\\p{M} .'\\-]*";

export function StudentProfileWizard({next,name,email,student,username="",needsUsername=false,problem=""}:{next:string;name:string;email:string;student?:StudentOnboarding;username?:string;needsUsername?:boolean;problem?:string}){
 const [step,setStep]=useState(0);
 const [college,setCollege]=useState<"glbajaj"|"other">(student?.college_type==="glbajaj"?"glbajaj":"other");
 const saved=student?.college_type==="other"?student.college_name:"";
 const [pick,setPick]=useState(student?.college_type==="glbajaj"?GLBAJAJ:!saved?"":isListedCollege(saved)?saved:OTHER_COLLEGE);
 const [dobRange]=useState(()=>[new Date(Date.now()-60*365.25*864e5).toISOString().slice(0,10),new Date(Date.now()-15*365.25*864e5).toISOString().slice(0,10)]);
 const BAJAJ_ADDRESS="GL Bajaj Institute of Technology & Management, Plot No. 2, Knowledge Park III, Greater Noida, Uttar Pradesh 201306";
 const [collegeAddr,setCollegeAddr]=useState(student?.college_address||(student?.college_type==="glbajaj"?BAJAJ_ADDRESS:""));
 const form=useRef<HTMLFormElement>(null);
 const last=STEPS.length-1;
 const go=(n:number)=>{setStep(n);form.current?.scrollIntoView({block:"start",behavior:"smooth"});};
 const valid=(n:number)=>{
  const panel=form.current?.querySelector<HTMLElement>('[data-step="'+n+'"]');
  if(!panel)return true;
  for(const el of Array.from(panel.querySelectorAll<HTMLInputElement>("input,select,textarea"))){if(!el.checkValidity()){el.reportValidity();return false;}}
  return true;
 };
 const forward=()=>{if(valid(step))go(Math.min(step+1,last));};
 const p=(n:number)=>({"data-step":n,hidden:step!==n,className:"pw-panel"});
 return <section className="wrap onboarding-page pw-page">
  <p className="eyebrow">SHORT COURSE STUDIO</p><h1 id="onboarding-title">Complete your student profile</h1>
  <p className="pw-lead">Fill each tab and press Next. Your details are used to fill every application for you, so you type them only once.</p>
  <ol className="pw-steps" aria-label="Profile steps">{STEPS.map(([t],i)=><li key={t} data-state={i===step?"current":i<step?"done":"todo"}><button type="button" disabled={i>step} onClick={()=>go(i)} aria-current={i===step?"step":undefined}><span className="pw-num">{i<step?"✓":i+1}</span><span className="pw-name">{t}</span></button></li>)}</ol>
  <form ref={form} method="post" action="/profile/complete/save" encType="multipart/form-data" className="formpanel pw-form" onInvalidCapture={e=>{const el=(e.target as HTMLElement).closest("[data-step]");if(el)setStep(Number((el as HTMLElement).dataset.step));}}>
   {problem&&<p className="error" role="alert">{problem}</p>}
   <input type="hidden" name="role" value="student"/><input type="hidden" name="next" value={next}/>
   <p className="pw-sub">Step {step+1} of {STEPS.length} · {STEPS[step][1]}</p>

   <div {...p(0)}>
    <WizardPhoto/>
    <div className="portal-fields"><label>Account name<input readOnly tabIndex={-1} value={name}/></label><label>Sign-in email<input readOnly tabIndex={-1} value={email}/></label></div>
    {needsUsername?<UsernameField hint="Lowercase letters, numbers, dot, dash or underscore."/>:<p className="pw-who"><span>Username</span><strong>{username}</strong></p>}
    <div className="portal-fields">
     <label>Mobile number *<input name="phone" type="tel" inputMode="tel" required maxLength={16} pattern={MOBILE_PATTERN} title="Enter a 10-digit Indian mobile number starting with 6, 7, 8 or 9." autoComplete="tel-national" defaultValue={student?.phone??""} placeholder="98765 43210"/></label>
     <label>
      <span>Alternate mobile <span className="apply-optional">Optional</span></span>
      <input name="alt_phone" type="tel" inputMode="tel" maxLength={16} pattern={MOBILE_PATTERN} title="A different 10-digit Indian mobile number, starting with 6, 7, 8 or 9." defaultValue={student?.alt_phone??""} placeholder="98765 43210"/>
     </label>
    </div>
    <small>10-digit Indian numbers only. We verify your mobile with a one-time code.</small>
    <label className="check"><input type="checkbox" name="whatsapp_reminders" value="yes" defaultChecked={!!student?.whatsapp_reminders}/><span>Send class reminders on WhatsApp.</span></label>
   </div>

   <div {...p(1)}>
    <label>College or university *<select name="college_pick" required value={pick} onChange={e=>{const v=e.target.value;setPick(v);setCollege(v===GLBAJAJ?"glbajaj":"other");setCollegeAddr(a=>v===GLBAJAJ?(!a.trim()?BAJAJ_ADDRESS:a):a===BAJAJ_ADDRESS?"":a);}}><option value="" disabled>Select your college</option>
     <option value={GLBAJAJ}>GL Bajaj Institute of Technology and Management</option>
     <optgroup label="Other Greater Noida colleges">{GREATER_NOIDA_COLLEGES.filter(n=>!n.startsWith("GL Bajaj")).map(n=><option key={n} value={n}>{n}</option>)}</optgroup>
     <option value={OTHER_COLLEGE}>Other — my college is not listed</option></select></label>
    <input type="hidden" name="college_type" value={college}/>
    {pick===OTHER_COLLEGE&&<label>College name *<input name="college_name" required minLength={3} maxLength={140} defaultValue={saved&&!isListedCollege(saved)?saved:""}/></label>}
    <label>College address *<textarea name="college_address" required minLength={10} maxLength={250} rows={2} value={collegeAddr} onChange={e=>setCollegeAddr(e.target.value)} placeholder="College name, area, city, state, PIN code"/></label>
    <div className="portal-fields"><ProgrammeField saved={student?.programme??""}/>
     <label>Academic year *<select name="academic_year" defaultValue={student?.academic_year??""} required><option value="" disabled>Select year</option>{[["1","1st year"],["2","2nd year"],["3","3rd year"],["4","4th year"],["5+","5th year or above"],["graduate","Graduate"]].map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label></div>
    <div className="portal-fields">
     <label>College roll number *<input name="roll_no" required minLength={3} maxLength={20} pattern="[A-Za-z0-9][A-Za-z0-9\/_\-]{2,19}" title="3 to 20 letters, numbers, slash, dash or underscore. No spaces." defaultValue={student?.roll_no??""}/></label>
     <label>Graduation year *<input name="graduation_year" required inputMode="numeric" maxLength={4} minLength={4} pattern="20[0-9]{2}" title="A 4-digit year, for example 2028." defaultValue={student?.graduation_year??""} placeholder="2028"/></label>
    </div>
    {college==="glbajaj"&&<section className="panel onboarding-id"><h3>GL Bajaj college ID verification</h3><label>College ID <span className="apply-optional">Optional</span>{student?.college_id_key&&student.college_type==="glbajaj"?" — upload again only to replace":""}<input name="college_id" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"/><small>For free enrollment. JPG, PNG, WebP or PDF, max 4 MB. Only an administrator can view it, and the fee is waived only after it is verified.</small>{student?.college_type==="glbajaj"&&student.id_status!=="none"&&<p role="status">Verification: {student.id_status==="verified"?"Verified — eligible for fee waiver":student.id_status==="pending"?"Pending administrator review":"Not approved — replace your ID"}</p>}</label></section>}
   </div>

   <div {...p(2)}>
    <div className="portal-fields">
     <label>Date of birth *<input name="dob" type="date" required min={dobRange[0]} max={dobRange[1]} autoComplete="bday" defaultValue={student?.dob??""}/></label>
     <label>Gender *<select name="gender" required defaultValue={student?.gender??""}><option value="" disabled>Select</option>{GENDERS.map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>
    </div>
    <div className="portal-fields">
     <label>Father’s name *<input name="father_name" required minLength={2} maxLength={100} autoComplete="off" pattern={NAME_PATTERN} title="Letters only. Spaces, dot, apostrophe and dash are allowed." defaultValue={student?.father_name??""}/></label>
     <label>Mother’s name *<input name="mother_name" required minLength={2} maxLength={100} autoComplete="off" pattern={NAME_PATTERN} title="Letters only. Spaces, dot, apostrophe and dash are allowed." defaultValue={student?.mother_name??""}/></label>
    </div>
   </div>

   <div {...p(3)}>
    <label>Home address (student) *<textarea name="address" required minLength={10} maxLength={250} rows={3} autoComplete="street-address" defaultValue={student?.address??""} placeholder="House / flat no., street, area, landmark"/></label>
    <div className="portal-fields">
     <label>City *<input name="city" required minLength={2} maxLength={60} autoComplete="address-level2" pattern="[A-Za-z][A-Za-z .'\-]{1,59}" title="Letters, spaces, dot, apostrophe and dash only." defaultValue={student?.city??""}/></label>
     <label>State *<select name="state" required defaultValue={student?.state??""} autoComplete="address-level1"><option value="" disabled>Select state</option>{INDIAN_STATES.map(s=><option key={s} value={s}>{s}</option>)}</select></label>
     <label>PIN code *<input name="pincode" required inputMode="numeric" maxLength={6} minLength={6} pattern="[1-9][0-9]{5}" title="A 6-digit PIN code that does not start with 0." autoComplete="postal-code" defaultValue={student?.pincode??""}/></label>
    </div>
   </div>

   <div {...p(4)}>
    <div className="portal-fields">
     <label>LeetCode username *<input name="leetcode_id" required minLength={2} maxLength={25} pattern="[A-Za-z0-9_\-]{2,25}" title="2 to 25 letters, numbers, underscore or dash." autoCapitalize="none" spellCheck={false} defaultValue={student?.leetcode_id??""}/></label>
     <label>CodeChef username *<input name="codechef_id" required minLength={3} maxLength={14} pattern="[A-Za-z][A-Za-z0-9_]{2,13}" title="3 to 14 characters. Start with a letter, then letters, numbers or underscore." autoCapitalize="none" spellCheck={false} defaultValue={student?.codechef_id??""}/></label>
    </div>
    <label>GitHub profile link <span className="apply-optional">Optional</span><input name="github_url" type="url" maxLength={100} pattern="https://(www\.)?github\.com/[A-Za-z0-9][A-Za-z0-9\-]{0,38}/?" title="Example: https://github.com/your-name" defaultValue={student?.github_url??""} placeholder="https://github.com/your-name"/></label>
    <label>Career goal *<select name="career_goal" required defaultValue={student?.career_goal??""}><option value="" disabled>Select</option>{CAREER_GOALS.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
   </div>

   <div {...p(5)}>
    <StudentPrivacyConsent>I consent to Short Course Studio using my account and profile details to manage my student account and, if I upload a college ID, review my fee-waiver eligibility.</StudentPrivacyConsent>
   </div>

   <div className="actions pw-actions">
    {step>0&&<button className="btn secondary" type="button" onClick={()=>go(step-1)}>Back</button>}
    {step<last?<button className="btn primary" type="button" onClick={forward}>Next</button>:<button className="btn primary" type="submit">Save &amp; continue</button>}
    <a className="pw-later" href={next.startsWith("/apply")?"/student":next}>Finish later</a>
   </div>
  </form>
 </section>;
}
