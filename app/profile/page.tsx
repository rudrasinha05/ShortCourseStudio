import "@/app/s3-student.css";
import {hasStudentGoogle,studentGoogleConfigured} from "@/lib/student-google";
import {BackLink} from "@/app/back-link";
import {GoogleSignInMark} from "@/app/google-sign-in";
import {ownerAuthHeader,studentContactHeader} from "@/lib/portal-session";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {getSiteUser,portalLoginPath} from "../site-auth";
import {Frame} from "../ui";
import {ProfileAvatar} from "../profile-avatar";
import {PhotoEditor} from "./photo-editor";
import {facultyFor} from "@/lib/portals";
import {isAdminIdentity} from "@/lib/enrollment";
import {profileGaps,studentAccountId,studentProfile} from "@/lib/onboarding";
import {staffRole} from "@/lib/staff";
import {ArrowLeft,CheckCircle2,LogOut,ShieldCheck} from "lucide-react";
export const dynamic="force-dynamic";
export const metadata={title:"My profile",robots:{index:false,follow:false}};
const googleMessages:Record<string,string>={linked:"Google sign-in is linked to this student account.","google-login-required":"Sign in to your student account and start again.","google-cancelled":"Google linking was cancelled.","google-denied":"Google could not verify this account.","google-link-conflict":"Use the Google account that matches your contact email and is not already linked to another student account.","google-failed":"Could not link Google. Please try again.","google-unavailable":"Google sign-in is not available yet.",rate:"Too many attempts. Try again in a few minutes."};
const idStatusLabels:Record<string,string>={verified:"Verified — ₹0 fee waiver active",pending:"Pending administrator review",rejected:"Not approved — upload a replacement ID",none:"Not uploaded (optional)"};
const idStatusTone=(status:string)=>status==="verified"?"k-pill":status==="pending"?"k-pill warn":status==="rejected"?"k-pill danger":"k-pill muted";
export default async function Profile({searchParams}:{searchParams:Promise<{photo?:string;google?:string}>}){
 const user=await getSiteUser();if(!user)redirect(portalLoginPath("/profile"));
 const h=await headers(),contactOnly=h.has(studentContactHeader),studentId=contactOnly?studentAccountId(user.userId):"";
 const [faculty,staff,p,onboarding,gaps]=await Promise.all([
  contactOnly?null:facultyFor({id:user.userId,email:user.email.toLowerCase()}),
  contactOnly?null:staffRole(h),
  searchParams,
  studentId?studentProfile(studentId):null,
  studentId?profileGaps(studentId):[],
 ]);
 const google=contactOnly&&user.userId.startsWith("student:")&&studentGoogleConfigured();
 const googleLinked=google?await hasStudentGoogle(user.userId.slice(8)):false;
 const googleMessage=p.google&&Object.hasOwn(googleMessages,p.google)?googleMessages[p.google]:"";
 const needsOtp=gaps.some(g=>g.key==="email-otp"||g.key==="mobile-otp");
 return <Frame hideBack><section className="wrap profile-page s3-profile-page">
  <div className="s3-back-row"><BackLink className="back textlink profile-home-link" href="/"><ArrowLeft size={16} aria-hidden="true"/> Back</BackLink></div>
  <header className="s3-page-head">
   <div className="s3-page-head-copy">
    <div className="s3-chip-row"><span className="eyebrow">MY ACCOUNT</span></div>
    <h1>My profile</h1>
    <p>Your account, profile photo and learning workspaces.</p>
   </div>
  </header>
  <div className="profile-grid s3-profile-grid">
   <section className="panel profile-card s3-card s3-identity-card">
    <div className="s3-identity-head">
     <ProfileAvatar name={user.displayName}/>
     <div className="s3-identity-meta">
      <h2>{user.fullName??"Your account"}</h2>
      <p>{user.email}</p>
     </div>
    </div>
    <span className="badge k-pill">{h.get(ownerAuthHeader)?"Administrator account":"Short Course Studio account"}</span>
    <PhotoEditor/>
    {["saved","removed"].includes(p.photo??"")&&<p role="status" className="success" style={{width:"100%"}}>Profile photo {p.photo}.</p>}
   </section>
   <div className="s3-profile-stack">
    <section className="panel profile-card s3-card">
     <div className="s3-card-head-row">
      <h2>Account details</h2>
      <div className="actions">
       <a className="btn secondary" href={contactOnly?"/profile/complete?role=student":"/profile/complete?role=faculty"}>Edit your complete profile</a>
       {needsOtp&&<a className="btn primary" href="/profile/verify">Verify email &amp; mobile</a>}
      </div>
     </div>
     <dl className="receipt-details s3-detail-grid">
      <dt>Name</dt><dd>{user.fullName??"Not provided by your sign-in account"}</dd>
      <dt>Email</dt><dd>{user.email}</dd>
      {onboarding&&<><dt>College</dt><dd>{onboarding.college_name}</dd>{onboarding.college_address&&<><dt>College address</dt><dd>{onboarding.college_address}</dd></>}{onboarding.college_type==="glbajaj"&&<><dt>GL Bajaj ID status</dt><dd><span className={idStatusTone(onboarding.id_status)}>{idStatusLabels[onboarding.id_status]??onboarding.id_status}</span></dd></>}</>}
      {faculty&&<><dt>Department</dt><dd>{faculty.department}</dd><dt>Designation</dt><dd>{faculty.designation}</dd></>}
     </dl>
     <p className="s3-muted">{contactOnly?"The email shown here is your application contact address. Sign in with your username.":"Your name and email come from your sign-in account. Faculty details are managed by the administrator."}</p>
    </section>
    <section className="panel profile-card s3-card">
     <h2>Your workspaces</h2>
     <p className="s3-muted">Jump directly to your active Short Course Studio portals.</p>
     <div className="profile-links s3-workspace-links">
      <a href="/student">Student dashboard →</a>
      <a href="/student?view=applications">My applications & payments →</a>
      {faculty&&<a href="/faculty">Faculty teaching workspace →</a>}
      {staff&&<a href="/staff">Staff workspace →</a>}
      {!contactOnly&&isAdminIdentity(h)&&<a href="/admin">Admin portal →</a>}
     </div>
    </section>
    {google&&<section className="panel profile-card s3-card">
     <div className="s3-card-head-row">
      <h2>Google sign-in</h2>
      {googleLinked&&<span className="k-pill"><CheckCircle2 size={14} aria-hidden="true"/> Linked</span>}
     </div>
     {googleMessage&&<p role={p.google==="linked"?"status":"alert"} className={p.google==="linked"?"success":"error"} style={{marginBottom:12}}>{googleMessage}</p>}
     {googleLinked?<p>Google is linked to this student account.</p>:<><p>Link the Google account that matches your contact email to keep using this wishlist and application history.</p><form action="/student/auth/google/start" method="post" target="_top" style={{marginTop:12}}><input type="hidden" name="intent" value="link"/><input type="hidden" name="return_to" value="/profile"/><button className="btn secondary google-auth-button"><GoogleSignInMark/> Link Google account</button></form></>}
    </section>}
    <section className="panel profile-card s3-card s3-card-tinted">
     <div className="s3-card-head-row">
      <div>
       <h2 style={{display:"flex",alignItems:"center",gap:8}}><ShieldCheck size={19} aria-hidden="true" style={{color:"var(--k-accent)"}}/> Account session</h2>
       <p>Sign out to return to the sign-in page for your portal.</p>
      </div>
      <form action="/session/logout" method="post" target="_top"><button className="btn secondary"><LogOut size={16} aria-hidden="true"/> Sign out</button></form>
     </div>
    </section>
   </div>
  </div>
 </section></Frame>;
}
