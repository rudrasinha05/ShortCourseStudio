"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import type {StudentOnboarding,FacultyOnboarding} from "@/lib/onboarding";
export function CompleteProfileModal({role,next,name,email,student,faculty,problem=""}:{role:"student"|"faculty";next:string;name:string;email:string;problem?:string;student?:StudentOnboarding|null;faculty?:FacultyOnboarding|null}){
 const [college,setCollege]=useState(student?.college_type??"other");
 const modal=useRef<HTMLDialogElement>(null);
 useEffect(()=>{if(!modal.current?.open)modal.current?.showModal();},[]);
 return <section className="wrap onboarding-page"><p className="eyebrow">SHORT COURSE STUDIO</p><h1>Set up your {role} profile</h1>
 <p>{role==="student"?"Complete your private profile to make future applications easier.":"Tell us about your teaching background. This is private and used only to review faculty access."}</p>
 <dialog className="onboarding-dialog" ref={modal} aria-labelledby="onboarding-title" onCancel={e=>{e.preventDefault();window.location.assign(next);}}>
  <div className="onboarding-head"><span className="eyebrow">ACCOUNT SETUP</span><h2 id="onboarding-title">Complete your {role==="student"?"student":"faculty"} profile</h2>
  <p>{role==="student"?"These details help prefill course applications. GL Bajaj students can request fee-free enrollment after their college ID is verified.":"Add your department and qualifications for internal teaching access review."}</p></div>
  <form method="post" action="/profile/complete/save" encType="multipart/form-data" className="formpanel">
   {problem&&<p className="error" role="alert">{problem}</p>}
   <input type="hidden" name="role" value={role}/><input type="hidden" name="next" value={next}/>
   <div className="portal-fields"><label>Account name<input readOnly tabIndex={-1} value={name}/></label><label>Sign-in email<input readOnly tabIndex={-1} value={email}/></label></div>
   <label>Mobile number (optional)<input name="phone" type="tel" maxLength={24} defaultValue={role==="student"?student?.phone:faculty?.phone} placeholder="+91 9876543210"/></label>
   {role==="student"?<>
    <label>College category<select name="college_type" value={college} onChange={e=>setCollege(e.target.value)}><option value="other">Other college or university</option><option value="glbajaj">GL Bajaj student</option></select></label>
    {college==="glbajaj"?<section className="panel onboarding-id"><h3>GL Bajaj college ID verification</h3>
     <p>Upload your current college ID privately. An administrator must verify it before your course fee is waived. Uploading alone does not provide free enrollment.</p>
     <label>College ID {student?.college_id_key&&student.college_type==="glbajaj"?"(upload again only to replace)": "*" }<input name="college_id" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf" required={!student?.college_id_key||student.college_type!=="glbajaj"}/></label>
     <small>JPG, PNG, WebP or PDF · max 4 MB. Only authorised administrators can view your ID.</small>
     {student?.college_type==="glbajaj"&&<p role="status">Verification: {student.id_status==="verified"?"Verified — eligible for fee waiver":student.id_status==="pending"?"Pending administrator review":student.id_status==="rejected"?"Not approved — replace your ID":"Not submitted"}</p>}
    </section>:<label>College or university name *<input name="college_name" required minLength={3} maxLength={140} defaultValue={student?.college_type==="other"?student.college_name:""}/></label>}
    <div className="portal-fields"><label>Programme and branch *<input name="programme" required minLength={2} maxLength={100} defaultValue={student?.programme??""} placeholder="B.Tech — CSE (AI)"/></label>
    <label>Academic year *<select name="academic_year" defaultValue={student?.academic_year??""} required><option value="" disabled>Select year</option>{[["1","1st year"],["2","2nd year"],["3","3rd year"],["4","4th year"],["5+","5th year or above"],["graduate","Graduate"],["other","Other"]].map(([val,title])=><option key={val} value={val}>{title}</option>)}</select></label></div>
   </>:<>
    <div className="portal-fields"><label>Department *<input name="department" required minLength={2} maxLength={120} defaultValue={faculty?.department??""} placeholder="CSE — Artificial Intelligence"/></label>
    <label>Designation *<input name="designation" required minLength={2} maxLength={100} defaultValue={faculty?.designation??""} placeholder="Assistant Professor"/></label></div>
    <label>Highest qualification *<input name="qualification" required minLength={2} maxLength={160} defaultValue={faculty?.qualification??""} placeholder="M.Tech / Ph.D."/></label>
    <label>Brief teaching/research bio (optional)<textarea name="bio" maxLength={300} rows={3} defaultValue={faculty?.bio??""}/></label>
    <p className="mutedbox">Completing this profile does not automatically grant Faculty Portal access. Email verification and an active Admin Faculty Directory entry are still required.</p>
   </>}
   <div className="actions"><button className="btn primary" type="submit">Save &amp; continue</button><Link className="btn secondary" href={next}>Finish later</Link></div>
  </form>
 </dialog></section>;
}
