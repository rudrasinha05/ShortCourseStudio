"use client";
import {useEffect,useRef,useState} from "react";
import {StudentPrivacyConsent} from "@/app/student-privacy-consent";
import {ProgrammeField} from "./programme-field";
import {UsernameField} from "@/app/username-field";
import type {StudentOnboarding,FacultyOnboarding} from "@/lib/onboarding";
import {GLBAJAJ,GREATER_NOIDA_COLLEGES,OTHER_COLLEGE,isListedCollege} from "@/lib/colleges";
export function CompleteProfileModal({role,next,name,email,student,faculty,username="",needsUsername=false,problem=""}:{role:"student"|"faculty";username?:string;needsUsername?:boolean;next:string;name:string;email:string;problem?:string;student?:StudentOnboarding|null;faculty?:FacultyOnboarding|null}){
 const [college,setCollege]=useState(student?.college_type??"other");
 const saved=student?.college_type==="other"?student.college_name:"";
 const [pick,setPick]=useState(student?.college_type==="glbajaj"?GLBAJAJ:!saved?"":isListedCollege(saved)?saved:OTHER_COLLEGE);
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
   <label>Mobile number {role==="student"?"*":"(optional)"}<input name="phone" type="tel" required={role==="student"} maxLength={24} defaultValue={role==="student"?student?.phone:faculty?.phone} placeholder="+91 9876543210"/>{role==="student"&&<small>We verify it with a one-time code.</small>}</label>
   {role==="student"?<>
    <label>College or university *<select name="college_pick" required value={pick} onChange={e=>{setPick(e.target.value);setCollege(e.target.value===GLBAJAJ?"glbajaj":"other");}}><option value="" disabled>Select your college</option>
     <option value={GLBAJAJ}>GL Bajaj Institute of Technology and Management</option>
     <optgroup label="Other Greater Noida colleges">{GREATER_NOIDA_COLLEGES.filter(n=>!n.startsWith("GL Bajaj")).map(name=><option key={name} value={name}>{name}</option>)}</optgroup>
     <option value={OTHER_COLLEGE}>Other — my college is not listed</option></select></label>
    <input type="hidden" name="college_type" value={college}/>
    {college==="glbajaj"?<section className="panel onboarding-id"><h3>GL Bajaj college ID verification</h3>
     <p>Optional. Upload your college ID privately if you want free enrollment. An administrator must verify it first; uploading alone does not waive the fee. You can also add it later.</p>
     <label>College ID (optional){student?.college_id_key&&student.college_type==="glbajaj"?" — upload again only to replace":""}<input name="college_id" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"/></label>
     <small>JPG, PNG, WebP or PDF · max 4 MB. Only authorised administrators can view your ID.</small>
     {student?.college_type==="glbajaj"&&<p role="status">Verification: {student.id_status==="verified"?"Verified — eligible for fee waiver":student.id_status==="pending"?"Pending administrator review":student.id_status==="rejected"?"Not approved — replace your ID":"No ID uploaded"}</p>}
    </section>:<>
     <label>College or university *<select name="college_pick" required value={pick} onChange={e=>setPick(e.target.value)}><option value="" disabled>Select your college</option>
      <optgroup label="Greater Noida">{GREATER_NOIDA_COLLEGES.map(name=><option key={name} value={name}>{name}</option>)}</optgroup>
      <option value={OTHER_COLLEGE}>Other — my college is not listed</option></select></label>
     {pick===OTHER_COLLEGE&&<label>College or university name *<input name="college_name" required minLength={3} maxLength={140} defaultValue={saved&&!isListedCollege(saved)?saved:""}/></label>}
    </>}
    <div className="portal-fields"><ProgrammeField saved={student?.programme??""}/>
    <label>Academic year *<select name="academic_year" defaultValue={student?.academic_year??""} required><option value="" disabled>Select year</option>{[["1","1st year"],["2","2nd year"],["3","3rd year"],["4","4th year"],["5+","5th year or above"],["graduate","Graduate"],["other","Other"]].map(([val,title])=><option key={val} value={val}>{title}</option>)}</select></label></div>
   </>:<>
    <div className="portal-fields"><label>Department *<input name="department" required minLength={2} maxLength={120} defaultValue={faculty?.department??""} placeholder="CSE — Artificial Intelligence"/></label>
    <label>Designation *<input name="designation" required minLength={2} maxLength={100} defaultValue={faculty?.designation??""} placeholder="Assistant Professor"/></label></div>
    <label>Highest qualification *<input name="qualification" required minLength={2} maxLength={160} defaultValue={faculty?.qualification??""} placeholder="M.Tech / Ph.D."/></label>
    <label>Brief teaching/research bio (optional)<textarea name="bio" maxLength={300} rows={3} defaultValue={faculty?.bio??""}/></label>
    <p className="mutedbox">Completing this profile does not automatically grant Faculty Portal access. Email verification and an active Admin Faculty Directory entry are still required.</p>
   </>}
   {role==="student"&&<StudentPrivacyConsent>I consent to Short Course Studio using my account and profile details to manage my student account and, if I upload a college ID, review my fee-waiver eligibility.</StudentPrivacyConsent>}
   <div className="actions"><button className="btn primary" type="submit">Save &amp; continue</button><a className="btn secondary" href={next}>Finish later</a></div>
  </form>
 </dialog></section>;
}
