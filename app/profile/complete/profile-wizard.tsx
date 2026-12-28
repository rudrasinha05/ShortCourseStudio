"use client";
import {PhoneField} from "./phone-field";
import {CodechefField} from "./codechef-field";
import {useRef,useState} from "react";
import {StudentPrivacyConsent} from "@/app/student-privacy-choices";
import {LearningPreferenceFields} from "@/app/learning-preference-fields";
import type {LearningPreferences} from "@/lib/learning-preferences";
import {PROGRAMMES,STATUSES,SYSTEMS,SCALES,branchChoices,academicSession,semesterChoices,expectedGraduation,scoreMaximum,legacyDegree,profileDetails} from "@/lib/student-profile-v2";
import {WizardPhoto} from "./wizard-photo";
import {UsernameField} from "@/app/username-field";
import type {StudentOnboarding} from "@/lib/onboarding";
import {INDIAN_STATES,MOBILE_PATTERN,GENDERS,CAREER_GOALS,HEARD_FROM} from "@/lib/profile-rules";
import {GLBAJAJ,GREATER_NOIDA_COLLEGES,INDIA_COLLEGES,OTHER_COLLEGE,isListedCollege,collegeAddressFor,BAJAJ_ADDRESS} from "@/lib/colleges";


import {statesForPin} from "@/lib/pin-state";
import "./profile-wizard.css";

const STEPS=[["Personal","About you"],["Contact","How we reach you"],["Academic","Where you study"],["Address","Where you live"],["Technical","Your skills and profiles"],["Preferences","Your learning preferences"],["Declaration","Consent and save"]] as const;
const institutions=[...new Set([...INDIA_COLLEGES.map(c=>c[0]),...GREATER_NOIDA_COLLEGES])].sort((a,b)=>a.localeCompare(b));

export function StudentProfileWizard({next,name,email,student,username="",needsUsername=false,problem="",preferences}:{next:string;name:string;email:string;student?:StudentOnboarding;username?:string;needsUsername?:boolean;problem?:string;preferences?:LearningPreferences}){
 const [step,setStep]=useState(0);
 const [college,setCollege]=useState<"glbajaj"|"other">(student?.college_type==="glbajaj"?"glbajaj":"other");
 const saved=student?.college_type==="other"?student.college_name:"";
 const [pick,setPick]=useState(student?.college_type==="glbajaj"?GLBAJAJ:!saved?"":isListedCollege(saved)?saved:OTHER_COLLEGE);
 const [dobRange]=useState(()=>[new Date(Date.now()-60*365.25*864e5).toISOString().slice(0,10),new Date(Date.now()-15*365.25*864e5).toISOString().slice(0,10)]);
 const [collegeAddr,setCollegeAddr]=useState(student?.college_address||(student?.college_type==="glbajaj"?BAJAJ_ADDRESS:""));
 const old=profileDetails(student?.profile_details);
 const [studentStatus,setStudentStatus]=useState(old.status|| (student?.academic_year==="graduate"?"Graduate":"Student"));
 const initialDegree=old.degree?(Object.hasOwn(PROGRAMMES,old.degree)?old.degree:"Other"):legacyDegree(student?.programme||"");
 const [degree,setDegree]=useState(initialDegree);
 const [duration,setDuration]=useState(old.duration||String(PROGRAMMES[initialDegree]?.[0]||""));
 const [year,setYear]=useState(student?.academic_year==="5+"?"5":/^[1-8]$/.test(student?.academic_year||"")?student!.academic_year:"");
 const [system,setSystem]=useState(old.system||(initialDegree==="Ph.D."?"Research":"Semester"));
 const [semester,setSemester]=useState(old.semester||"");
 const priorBranch=old.branch||student?.programme?.replace(initialDegree,"").replace(/^[\s—-]+/,"")||"";
 const [branch,setBranch]=useState(priorBranch?(branchChoices(initialDegree).includes(priorBranch)?priorBranch:"Other"):"");
 const [country,setCountry]=useState(old.country&& !["India","Nepal","Bhutan","Bangladesh","Sri Lanka","United States","United Kingdom"].includes(old.country)?"Other":old.country||"India");
 const [stateSel,setStateSel]=useState(student?.state||"");
 const [pin,setPin]=useState(student?.pincode||"");
 const pinStates=country==="India"?statesForPin(pin):[];
 const [completionDelay,setCompletionDelay]=useState(old.completionDelay||"0");
 const [scale,setScale]=useState(old.gradingScale||(Number(student?.cgpa)>10?"Percentage":"CGPA / 10"));
 const [score,setScore]=useState(student?.cgpa||"");
 const session=academicSession(),isStudent=studentStatus==="Student";
 const grad=year&&duration?String(expectedGraduation(Number(duration),Number(year),session)+Number(completionDelay)):"";
 const branches=branchChoices(degree);
 const durations=PROGRAMMES[degree]||[];
 const [collegeQuery,setCollegeQuery]=useState("");
 const [removeResume,setRemoveResume]=useState(false);
 const [busy,setBusy]=useState(false);
 const [msg,setMsg]=useState(problem);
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
 const submit=async(e:React.FormEvent<HTMLFormElement>)=>{
  e.preventDefault();if(busy)return;
  const invalid=Array.from(e.currentTarget.querySelectorAll<HTMLInputElement>("input,select,textarea")).find(el=>!el.checkValidity());
  if(invalid){const panel=invalid.closest<HTMLElement>("[data-step]");if(panel)setStep(Number(panel.dataset.step));setTimeout(()=>invalid.reportValidity(),80);return;}
  setBusy(true);setMsg("");
  try{
   const r=await fetch("/profile/complete/save",{method:"POST",body:new FormData(e.currentTarget),headers:{"x-requested-with":"fetch"}});
   const j=await r.json().catch(()=>null) as {ok?:boolean;to?:string;field?:string;message?:string}|null;
   if(r.ok&&j?.ok&&j.to){window.location.assign(j.to);return;}
   const el=j?.field?form.current?.elements.namedItem(j.field) as HTMLInputElement|null:null;
   setMsg(j?.message||"Could not save your profile. Please try again.");
   const panel=el&&"closest" in el?el.closest<HTMLElement>("[data-step]"):null;
   if(el&&panel){setStep(Number(panel.dataset.step));setTimeout(()=>{el.setCustomValidity(j?.message||"Check this field.");el.reportValidity();el.addEventListener("input",()=>el.setCustomValidity(""),{once:true});},80);}
  }catch{setMsg("Could not reach the server. Check your connection and try again.");}
  finally{setBusy(false);}
 };
 const p=(n:number)=>({"data-step":n,hidden:step!==n,className:"pw-panel"});
 const changeDegree=(v:string)=>{setDegree(v);setDuration(String(PROGRAMMES[v]?.[0]||""));setBranch("");setYear("");setSemester("");setSystem(v==="Ph.D."?"Research":"Semester");setCompletionDelay("0");};
 const choose=(name:string,label:string,options:readonly string[],saved="",required=false)=><label>{label}{required?" *":" (optional)"}<select name={name} defaultValue={saved} required={required}><option value="">Select</option>{options.map(v=><option key={v} value={v}>{v}</option>)}</select></label>;
 return <section className="wrap onboarding-page pw-page">
  <p className="eyebrow">SHORT COURSE STUDIO</p><h1 id="onboarding-title">Complete your student profile</h1>
  <p className="pw-lead">Save your details once to fill future course applications automatically.</p>
  <ol className="pw-steps" aria-label="Profile steps">{STEPS.map(([t],i)=><li key={t} data-state={i===step?"current":i<step?"done":"todo"}><button type="button" disabled={i>step} onClick={()=>go(i)} aria-current={i===step?"step":undefined}><span className="pw-num">{i<step?"✓":i+1}</span><span className="pw-name">{t}</span></button></li>)}</ol>
  <form ref={form} noValidate onSubmit={submit} method="post" action="/profile/complete/save" encType="multipart/form-data" className="formpanel pw-form" onInvalidCapture={e=>{const el=(e.target as HTMLElement).closest("[data-step]");if(el)setStep(Number((el as HTMLElement).dataset.step));}}>
   {msg&&<p className="error" role="alert">{msg}</p>}
   <input type="hidden" name="role" value="student"/><input type="hidden" name="next" value={next}/>
   <p className="pw-sub">Step {step+1} of {STEPS.length} · {STEPS[step][1]}</p>
   <div {...p(0)}>
    <WizardPhoto/>
    <label>Full name (as per academic records) *<input name="full_name" autoComplete="name" required minLength={2} maxLength={100} defaultValue={name}/></label>
    <div className="portal-fields">
     <label>Date of birth *<input name="dob" type="date" required min={dobRange[0]} max={dobRange[1]} autoComplete="bday" defaultValue={student?.dob||""}/></label>
     <label>Gender (optional)<select name="gender" defaultValue={student?.gender||""}><option value="">Select</option>{GENDERS.map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>
    </div>
    <label>Nationality (optional)<input name="nationality" maxLength={80} defaultValue={old.nationality||""} placeholder="e.g. Indian"/></label>
   </div>
   <div {...p(1)}>
    <label>Sign-in email<input readOnly value={email}/></label>
    {needsUsername?<UsernameField suggestFrom={{name,email}} hint="Lowercase letters, numbers, dot, dash or underscore."/>:<p className="pw-who"><span>Username</span><strong>{username}</strong></p>}
    <label>College email (optional)<input name="college_email" type="email" maxLength={160} defaultValue={old.collegeEmail||""}/></label>
    <div className="portal-fields">
     <PhoneField defaultValue={student?.phone||""} pattern={MOBILE_PATTERN} title="Enter a 10-digit Indian mobile number starting with 6, 7, 8 or 9."/>
     <label>Alternate mobile (optional)<input name="alt_phone" type="tel" inputMode="tel" maxLength={16} pattern={MOBILE_PATTERN} defaultValue={student?.alt_phone||""}/></label>
    </div>
    <small>Indian mobile numbers; OTP verification where available.</small>
    <label className="check"><input type="checkbox" name="whatsapp_reminders" value="yes" defaultChecked={!!student?.whatsapp_reminders}/>Send class reminders on WhatsApp.</label>
   </div>
   <div {...p(2)}>
    <label>Current status *<select name="student_status" value={studentStatus} onChange={e=>setStudentStatus(e.target.value)} required>{STATUSES.map(v=><option key={v}>{v}</option>)}</select></label>
    <label>Search institutions<input value={collegeQuery} onChange={e=>setCollegeQuery(e.target.value)} placeholder="Search by college name"/></label>
    <label>College or university {isStudent?"*":"(optional)"}<select name="college_pick" required={isStudent} value={pick} onChange={e=>{const v=e.target.value;setPick(v);setCollege(v===GLBAJAJ?"glbajaj":"other");setCollegeAddr(collegeAddressFor(v));}}><option value="">Select your institution</option><option value={GLBAJAJ}>GL Bajaj Institute of Technology and Management</option>{institutions.filter(n=>n===pick||n.toLowerCase().includes(collegeQuery.toLowerCase())).map(n=><option key={n} value={n}>{n}</option>)}<option value={OTHER_COLLEGE}>Other — institution not listed</option></select></label>
    <input type="hidden" name="college_type" value={college}/>
    {pick===OTHER_COLLEGE&&<label>Institution name *<input name="college_name" required minLength={3} maxLength={140} defaultValue={saved&&!isListedCollege(saved)?saved:""}/></label>}
    {pick&&<><label>Affiliated university (if applicable)<input name="affiliated_university" maxLength={140} defaultValue={old.affiliatedUniversity||""}/></label><label>College address {isStudent?"*":"(optional)"}<textarea name="college_address" required={isStudent} minLength={10} maxLength={250} rows={2} value={collegeAddr} onChange={e=>setCollegeAddr(e.target.value)}/><small>Filled from the institution directory where available; you can correct it.</small></label></>}
    <label>{isStudent?"Degree / Programme":"Highest educational qualification"} *<select name="degree" required value={degree} onChange={e=>changeDegree(e.target.value)}><option value="">Select programme</option>{Object.keys(PROGRAMMES).map(v=><option key={v}>{v}</option>)}</select></label>
    {degree==="Other"&&<label>Programme name *<input name="custom_degree" required maxLength={60} defaultValue={initialDegree==="Other"?old.degree||student?.programme||"":""}/></label>}
    {isStudent&&degree&&<label>Programme duration *<select name="duration" value={duration} required onChange={e=>{setDuration(e.target.value);setYear("");setSemester("");setCompletionDelay("0");}}>{durations.map(v=><option key={v} value={v}>{v} years</option>)}</select></label>}
    <label>Department / Branch {isStudent?"*":"(optional)"}<select name="branch" value={branch} required={isStudent} onChange={e=>setBranch(e.target.value)}><option value="">Select branch</option>{branches.map(v=><option key={v}>{v}</option>)}</select></label>
    {branch==="Other"&&<label>Enter branch *<input name="custom_branch" required maxLength={70} defaultValue={priorBranch==="Other"?"":priorBranch}/></label>}
    <label>Specialisation (if applicable)<input name="specialisation" maxLength={100} defaultValue={old.specialisation||""}/></label>
    {isStudent&&<><label>Academic system *<select name="academic_system" value={system} onChange={e=>{setSystem(e.target.value);setSemester("");}}>{SYSTEMS.map(v=><option key={v}>{v}</option>)}</select></label>
     <p className="pw-who"><span>Current academic session (July–June)</span><strong>{session}–{session+1}</strong></p>
     <div className="portal-fields"><label>Academic year *<select name="academic_year" value={year} required onChange={e=>{setYear(e.target.value);setSemester("");setCompletionDelay("0");}}><option value="">Select year</option>{Array.from({length:Number(duration)||0},(_,i)=><option key={i+1} value={i+1}>Year {i+1}</option>)}</select></label>
     {system==="Semester"&&<label>Current semester *<select name="semester" required value={semester} onChange={e=>setSemester(e.target.value)}><option value="">Select semester</option>{semesterChoices(Number(year)).map(v=><option key={v} value={v}>Semester {v}</option>)}</select></label>}</div>
     <label>Expected graduation year<input readOnly value={grad}/><small>Estimated from programme duration and current academic year.</small></label><label>Expected additional time (optional)<select name="completion_delay" value={completionDelay} onChange={e=>setCompletionDelay(e.target.value)}><option value="0">Standard completion</option>{[1,2,3].map(v=><option key={v} value={v}>{v} additional {v===1?"year":"years"}</option>)}</select><small>Use for academic breaks, backlogs or extended research.</small></label>{old.session&&old.session!==String(session)&&<p className="mutedbox">A new academic session has begun. Please confirm your current year and semester.</p>}</>}
    <div className="portal-fields"><label>Grading scale (optional)<select name="grading_scale" value={scale} onChange={e=>{setScale(e.target.value);setScore("");}}>{SCALES.map(v=><option key={v}>{v}</option>)}</select></label><label>CGPA / Percentage (optional)<input name="cgpa" type="number" min="0" max={scoreMaximum(scale)} step="0.01" value={score} onChange={e=>setScore(e.target.value)}/></label></div>
   </div>
   <div {...p(3)}>
    <label>Country *<select name="country" required value={country} onChange={e=>{setCountry(e.target.value);setStateSel("");setPin("");}}><option>India</option>{["Nepal","Bhutan","Bangladesh","Sri Lanka","United States","United Kingdom","Other"].map(v=><option key={v}>{v}</option>)}</select></label>
    {country==="Other"&&<label>Country name *<input name="custom_country" maxLength={80} required defaultValue={old.country&&old.country!=="India"?old.country:""}/></label>}
    <div className="portal-fields"><label>City *<input name="city" required minLength={2} maxLength={60} defaultValue={student?.city||""}/></label>
     <label>State / Province *{country==="India"?<select name="state" required value={stateSel} onChange={e=>setStateSel(e.target.value)}><option value="">Select state</option>{INDIAN_STATES.map(v=><option key={v}>{v}</option>)}</select>:<input name="state" required maxLength={80} value={stateSel} onChange={e=>setStateSel(e.target.value)}/>}</label></div>
    <label>PIN / Postal code (optional)<input name="pincode" inputMode={country==="India"?"numeric":"text"} maxLength={country==="India"?6:20} pattern={country==="India"?"[1-9][0-9]{5}":undefined} value={pin} onChange={e=>{const v=country==="India"?e.target.value.replace(/\D/g,""):e.target.value;setPin(v);if(country==="India"){const st=statesForPin(v);if(st.length===1)setStateSel(st[0]);}}}/>{pinStates.length>0&&stateSel&&!pinStates.includes(stateSel)&&<small>Check the state against the PIN code: {pinStates.join(" / ")}.</small>}</label>
    <label>Residential address (optional)<textarea name="address" minLength={10} maxLength={250} rows={3} defaultValue={student?.address||""}/></label>
   </div>
   <div {...p(4)}>
    <label>CodeChef registered email ID *<input name="codechef_email" type="email" required maxLength={160} defaultValue={old.codechefEmail||""}/><small>Enter the email registered with CodeChef. Email ownership is not independently verified.</small></label>
    <CodechefField defaultValue={student?.codechef_id||""}/>
    <label>LeetCode username (optional)<input name="leetcode_id" minLength={2} maxLength={25} pattern="[A-Za-z0-9_\-]{2,25}" defaultValue={student?.leetcode_id||""}/></label>
    <label>GitHub profile link (optional)<input name="github_url" type="url" maxLength={100} defaultValue={student?.github_url||""}/></label>
    <label>LinkedIn profile link (optional)<input name="linkedin_url" type="url" maxLength={160} defaultValue={student?.linkedin_url||""}/></label>
    <label>Technical skills (optional)<textarea name="skills" maxLength={400} rows={3} defaultValue={preferences?.skills||""}/></label>
    {choose("programming_experience","Programming experience",["No experience","Less than 1 year","1–2 years","2–3 years","More than 3 years"],old.programmingExperience)}
    <label>Internship experience (optional)<textarea name="internship" maxLength={500} rows={2} defaultValue={old.internship||""}/></label>
    <label>Work experience (optional)<textarea name="work_experience" maxLength={500} rows={2} defaultValue={old.workExperience||""}/></label>
    <label>Resume / CV (optional, PDF up to 1 MB)<input name="resume" type="file" accept="application/pdf,.pdf"/></label>
    {old.resumeName&&<><a className="textlink" href="/profile/resume">Download saved resume</a><label className="check"><input name="remove_resume" type="checkbox" value="yes" checked={removeResume} onChange={e=>setRemoveResume(e.target.checked)}/>Remove saved resume</label></>}
   </div>
   <div {...p(5)}>
    <LearningPreferenceFields value={preferences} includeSkills={false}/>
    {choose("career_goal","Career objective",CAREER_GOALS,student?.career_goal)}
    <label>Reason for joining (optional)<textarea name="reason" maxLength={500} rows={3} defaultValue={old.reason||""}/></label>
    {choose("learning_mode","Preferred learning mode",["Online","Offline","Hybrid"],old.mode)}
    {choose("preferred_timing","Preferred class timing",["Morning","Afternoon","Evening","Weekends","Flexible"],old.timing)}
    {choose("heard_from","How did you hear about SCS?",HEARD_FROM,student?.heard_from)}
    <label>Referral code (optional)<input name="referral" maxLength={40} defaultValue={old.referral||""}/><small>Saving a referral code does not automatically apply a discount.</small></label>
   </div>
   <div {...p(6)}>
    <label className="check"><input type="checkbox" name="accuracy" value="yes" required/>I declare that the information provided is accurate and complete.</label>
    <label className="check"><input type="checkbox" name="terms" value="yes" required/><span>I agree to the <a href="/terms" target="_blank" rel="noopener noreferrer">Terms and Conditions</a>.</span></label>
    <StudentPrivacyConsent>I consent to Short Course Studio using my account and profile details to manage my student account and course applications.</StudentPrivacyConsent>
    <label className="check"><input type="checkbox" name="marketing" value="yes" defaultChecked={!!old.marketing}/>Send promotional updates and offers (optional).</label>
   </div>
   <div className="actions pw-actions">
    {step>0&&<button className="btn secondary" type="button" onClick={()=>go(step-1)}>Back</button>}
    {step<last?<button className="btn primary" type="button" onClick={forward}>Save &amp; next</button>:<button className="btn primary" type="submit" disabled={busy}>{busy?"Saving…":"Save & continue"}</button>}
    <a className="pw-later" href={next.startsWith("/apply")?"/student":next}>Finish later</a>
   </div>
  </form>
 </section>;
}
