"use client";
import {useEffect,useRef,useState} from "react";
import {StudentPrivacyConsent} from "@/app/student-privacy-consent";
import {ProgrammeField} from "./programme-field";
import {UsernameField} from "@/app/username-field";
import type {StudentOnboarding,FacultyOnboarding} from "@/lib/onboarding";
import {INDIAN_STATES,MOBILE_PATTERN,GENDERS,CAREER_GOALS,HEARD_FROM} from "@/lib/profile-rules";
import {LearningPreferenceFields} from "@/app/learning-preference-fields";
import {GLBAJAJ,GREATER_NOIDA_COLLEGES,OTHER_COLLEGE,isListedCollege} from "@/lib/colleges";
export function CompleteProfileModal({role,next,name,email,student,faculty,username="",needsUsername=false,problem=""}:{role:"student"|"faculty";username?:string;needsUsername?:boolean;next:string;name:string;email:string;problem?:string;student?:StudentOnboarding|null;faculty?:FacultyOnboarding|null}){
 const [college,setCollege]=useState<"glbajaj"|"other">(student?.college_type==="glbajaj"?"glbajaj":"other");
 const saved=student?.college_type==="other"?student.college_name:"";
 const [pick,setPick]=useState(student?.college_type==="glbajaj"?GLBAJAJ:!saved?"":isListedCollege(saved)?saved:OTHER_COLLEGE);
 const [dobRange]=useState(()=>[new Date(Date.now()-60*365.25*864e5).toISOString().slice(0,10),new Date(Date.now()-15*365.25*864e5).toISOString().slice(0,10)]);
 const modal=useRef<HTMLDialogElement>(null);
 useEffect(()=>{if(!modal.current?.open)modal.current?.showModal();},[]);
 return <section className="wrap onboarding-page"><p className="eyebrow">SHORT COURSE STUDIO</p><h1>Set up your {role} profile</h1>
 <p>{role==="student"?"Answer a few quick questions to complete your profile.":"Tell us about your teaching background. This is private and used only to review faculty access."}</p>
 <dialog className="onboarding-dialog" ref={modal} aria-labelledby="onboarding-title" onCancel={e=>{e.preventDefault();window.location.assign(next);}}>
  <div className="onboarding-head"><span className="eyebrow">ACCOUNT SETUP</span><h2 id="onboarding-title">Complete your {role==="student"?"student":"faculty"} profile</h2></div>
  <form method="post" action="/profile/complete/save" encType="multipart/form-data" className="formpanel">
   {problem&&<p className="error" role="alert">{problem}</p>}
   <input type="hidden" name="role" value={role}/><input type="hidden" name="next" value={next}/>
   <div className="portal-fields"><label>Account name<input readOnly tabIndex={-1} value={name}/></label><label>Sign-in email<input readOnly tabIndex={-1} value={email}/></label></div>
   {role==="student"&&(needsUsername?<UsernameField hint="Lowercase letters, numbers, dot, dash or underscore. You can sign in with this username or your email."/>:<label>Username<input readOnly tabIndex={-1} value={username}/><small>You can sign in with this username or your email.</small></label>)}
   <label>Mobile number {role==="student"?"*":"(optional)"}<input name="phone" type="tel" inputMode="tel" required={role==="student"} maxLength={16} pattern={role==="student"?MOBILE_PATTERN:undefined} title="Enter a 10-digit Indian mobile number starting with 6, 7, 8 or 9." defaultValue={role==="student"?student?.phone:faculty?.phone} placeholder="98765 43210"/>{role==="student"&&<small>10-digit Indian mobile number. We verify it with a one-time code.</small>}</label>
   {role==="student"?<>
    <label>College or university *<select name="college_pick" required value={pick} onChange={e=>{const nextPick=e.target.value;setPick(nextPick);setCollege(nextPick===GLBAJAJ?"glbajaj":"other");}}><option value="" disabled>Select your college</option>
     <option value={GLBAJAJ}>GL Bajaj Institute of Technology and Management</option>
     <optgroup label="Other Greater Noida colleges">{GREATER_NOIDA_COLLEGES.filter(n=>!n.startsWith("GL Bajaj")).map(name=><option key={name} value={name}>{name}</option>)}</optgroup>
     <option value={OTHER_COLLEGE}>Other — my college is not listed</option></select></label>
    <input type="hidden" name="college_type" value={college}/>
    {college==="glbajaj"?<section className="panel onboarding-id"><h3>GL Bajaj college ID verification</h3>
     <p>Optional. Upload your college ID privately if you want free enrollment. An administrator must verify it first; uploading alone does not waive the fee. You can also add it later.</p>
     <label>College ID (optional){student?.college_id_key&&student.college_type==="glbajaj"?" — upload again only to replace":""}<input name="college_id" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"/></label>
     <small>JPG, PNG, WebP or PDF · max 4 MB. Only authorised administrators can view your ID.</small>
     {student?.college_type==="glbajaj"&&<p role="status">Verification: {student.id_status==="verified"?"Verified — eligible for fee waiver":student.id_status==="pending"?"Pending administrator review":student.id_status==="rejected"?"Not approved — replace your ID":"No ID uploaded"}</p>}
    </section>:pick===OTHER_COLLEGE&&<label>College or university name *<input name="college_name" required minLength={3} maxLength={140} defaultValue={saved&&!isListedCollege(saved)?saved:""}/></label>}
    <div className="portal-fields"><ProgrammeField saved={student?.programme??""}/>
    <label>Academic year *<select name="academic_year" defaultValue={student?.academic_year??""} required><option value="" disabled>Select year</option>{[["1","1st year"],["2","2nd year"],["3","3rd year"],["4","4th year"],["5+","5th year or above"],["graduate","Graduate"],["other","Other"]].map(([val,title])=><option key={val} value={val}>{title}</option>)}</select></label></div>

    <fieldset className="apply-fieldset"><legend>Personal and family details</legend>
     <div className="portal-fields">
      <label>Father’s name *<input name="father_name" required minLength={2} maxLength={100} autoComplete="off" pattern="[\p{L}][\p{L}\p{M} .'\-]*" title="Letters only. Spaces, dot, apostrophe and dash are allowed." defaultValue={student?.father_name??""}/></label>
      <label>Mother’s name *<input name="mother_name" required minLength={2} maxLength={100} autoComplete="off" pattern="[\p{L}][\p{L}\p{M} .'\-]*" title="Letters only. Spaces, dot, apostrophe and dash are allowed." defaultValue={student?.mother_name??""}/></label>
     </div>
     <label>Alternate mobile number *<input name="alt_phone" type="tel" inputMode="tel" required maxLength={16} pattern={MOBILE_PATTERN} title="A different 10-digit Indian mobile number, starting with 6, 7, 8 or 9." defaultValue={student?.alt_phone??""} placeholder="98765 43210"/><small>A parent’s or friend’s number we can reach if yours is off. It must be different from your mobile.</small></label>
     <label>Home address *<textarea name="address" required minLength={10} maxLength={250} rows={3} autoComplete="street-address" defaultValue={student?.address??""} placeholder="House / flat no., street, area, landmark"/></label>
     <div className="portal-fields">
      <label>City *<input name="city" required minLength={2} maxLength={60} autoComplete="address-level2" pattern="[A-Za-z][A-Za-z .'\-]{1,59}" title="Letters, spaces, dot, apostrophe and dash only." defaultValue={student?.city??""}/></label>
      <label>State *<select name="state" required defaultValue={student?.state??""} autoComplete="address-level1"><option value="" disabled>Select state</option>{INDIAN_STATES.map(st=><option key={st} value={st}>{st}</option>)}</select></label>
      <label>PIN code *<input name="pincode" required inputMode="numeric" maxLength={6} minLength={6} pattern="[1-9][0-9]{5}" title="A 6-digit PIN code that does not start with 0." autoComplete="postal-code" defaultValue={student?.pincode??""}/></label>
     </div>
    </fieldset>
    <fieldset className="apply-fieldset"><legend>College and coding profiles</legend>
     <label>College roll number *<input name="roll_no" required minLength={3} maxLength={20} pattern="[A-Za-z0-9][A-Za-z0-9\/_\-]{2,19}" title="3 to 20 letters, numbers, slash, dash or underscore. No spaces." defaultValue={student?.roll_no??""}/></label>
     <div className="portal-fields">
      <label>LeetCode username *<input name="leetcode_id" required minLength={2} maxLength={25} pattern="[A-Za-z0-9_\-]{2,25}" title="2 to 25 letters, numbers, underscore or dash." autoCapitalize="none" spellCheck={false} defaultValue={student?.leetcode_id??""}/></label>
      <label>CodeChef username *<input name="codechef_id" required minLength={3} maxLength={14} pattern="[A-Za-z][A-Za-z0-9_]{2,13}" title="3 to 14 characters. Start with a letter, then letters, numbers or underscore." autoCapitalize="none" spellCheck={false} defaultValue={student?.codechef_id??""}/></label>
     </div>
     <label>LinkedIn profile link <span className="apply-optional">Optional</span><input name="linkedin_url" type="url" maxLength={200} pattern="https://([a-z]{2,3}\.)?linkedin\.com/(in|pub)/[A-Za-z0-9_%\-]{3,100}/?" title="Example: https://www.linkedin.com/in/your-name" defaultValue={student?.linkedin_url??""} placeholder="https://www.linkedin.com/in/your-name"/></label>
    </fieldset>
    <fieldset className="apply-fieldset"><legend>About you</legend>
     <div className="portal-fields">
      <label>Date of birth *<input name="dob" type="date" required min={dobRange[0]} max={dobRange[1]} autoComplete="bday" defaultValue={student?.dob??""}/><small>You must be between 15 and 60 years old.</small></label>
      <label>Gender *<select name="gender" required defaultValue={student?.gender??""}><option value="" disabled>Select</option>{GENDERS.map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>
     </div>
     <div className="portal-fields">
      <label>Expected graduation year *<input name="graduation_year" required inputMode="numeric" maxLength={4} minLength={4} pattern="20[0-9]{2}" title="A 4-digit year, for example 2028." defaultValue={student?.graduation_year??""} placeholder="2028"/></label>
      <label>CGPA or percentage <span className="apply-optional">Optional</span><input name="cgpa" inputMode="decimal" maxLength={6} pattern="[0-9]{1,3}(\.[0-9]{1,2})?" title="A number such as 8.2 (CGPA) or 76.5 (percentage)." defaultValue={student?.cgpa??""}/></label>
     </div>
     <div className="portal-fields">
      <label>Career goal *<select name="career_goal" required defaultValue={student?.career_goal??""}><option value="" disabled>Select</option>{CAREER_GOALS.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
      <label>How did you hear about us? *<select name="heard_from" required defaultValue={student?.heard_from??""}><option value="" disabled>Select</option>{HEARD_FROM.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
     </div>
     <label>GitHub profile link <span className="apply-optional">Optional</span><input name="github_url" type="url" maxLength={100} pattern="https://(www\.)?github\.com/[A-Za-z0-9][A-Za-z0-9\-]{0,38}/?" title="Example: https://github.com/your-name" defaultValue={student?.github_url??""} placeholder="https://github.com/your-name"/></label>
    </fieldset>
    <fieldset className="apply-fieldset"><legend>Interests and skills</legend><LearningPreferenceFields/></fieldset>
    <label className="check"><input type="checkbox" name="whatsapp_reminders" value="yes" defaultChecked={!!student?.whatsapp_reminders}/><span>Send me class reminders on WhatsApp at my mobile number.</span></label>
   </>:<>
    <div className="portal-fields"><label>Department *<input name="department" required minLength={2} maxLength={120} defaultValue={faculty?.department??""} placeholder="CSE — Artificial Intelligence"/></label>
    <label>Designation *<input name="designation" required minLength={2} maxLength={100} defaultValue={faculty?.designation??""} placeholder="Assistant Professor"/></label></div>
    <label>Highest qualification *<input name="qualification" required minLength={2} maxLength={160} defaultValue={faculty?.qualification??""} placeholder="M.Tech / Ph.D."/></label>
    <label>Brief teaching/research bio (optional)<textarea name="bio" maxLength={300} rows={3} defaultValue={faculty?.bio??""}/></label>
    <p className="mutedbox">Completing this profile does not automatically grant Faculty Portal access. Email verification and an active Admin Faculty Directory entry are still required.</p>
   </>}
   {role==="student"&&<StudentPrivacyConsent>I consent to Short Course Studio using my account and profile details to manage my student account and, if I upload a college ID, review my fee-waiver eligibility.</StudentPrivacyConsent>}
   <div className="actions"><button className="btn primary" type="submit">Save &amp; continue</button><a className="btn secondary" href={next.startsWith("/apply")?"/student":next}>Finish later</a></div>
  </form>
 </dialog></section>;
}
