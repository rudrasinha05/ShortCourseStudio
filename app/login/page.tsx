import "@/app/public-restyle.css";
import {UsernameField} from "@/app/username-field";
import {ArrowRight,Bookmark,BookOpen,ClipboardList,GraduationCap,KeyRound,LifeBuoy,Mail,ShieldCheck,UserRound} from "lucide-react";
import {redirect} from "next/navigation";
import {PortalLoginShell} from "../portal-login-shell";
import {portalRoleOf,safePortalTarget} from "@/lib/portal-session";
import {GoogleSignInMark} from "@/app/google-sign-in";
import {studentGoogleConfigured} from "@/lib/student-google";
import {facultyView} from "@/lib/faculty-auth";
import {forgotPasswordAvailable} from "@/lib/password-reset";

export const dynamic="force-dynamic";
export const metadata={title:"Sign in / Sign up",robots:{index:false,follow:false},referrer:"same-origin" as const};
const studentIntro={heading:"Student workspace",description:"Find practical short courses and manage your learning in one place.",icon:GraduationCap,tasks:[[BookOpen,"Explore courses","Find the right course for your next goal."],[Bookmark,"Save your shortlist","Keep interesting courses in your wishlist."],[ClipboardList,"Track your applications","See your application status and class details."]]} as const;
const staffIntro={heading:"Staff workspace",description:"Use the access granted by your administrator to support the short-course programme.",icon:ShieldCheck,tasks:[[ClipboardList,"Programme operations","Review assigned tasks for the role you hold."],[LifeBuoy,"Student support","Help participants with their applications."]]} as const;
const errors:Record<string,string>={"weak-password":"Choose a stronger password: at least 12 characters with a capital letter, a small letter, a number and a symbol. Do not use your name, username or email in it.","bad-name":"Enter your real full name using letters only (spaces, . ' and - are fine).","bad-email":"Enter a valid email address, for example name@example.com.",invalid:"Check the details and try again.","invalid-login":"The username/email or password is incorrect.","email-taken":"An account with this email already exists. Sign in instead.","username-taken":"That username is already taken.","staff-denied":"Sign-in could not be completed. Use a verified faculty account with active staff access.",rate:"Too many attempts. Wait a few minutes before trying again.",unavailable:"The request could not be completed. Please try again.", "google-unavailable":"Google sign-in is not available yet. You can sign in with your username.", "google-expired":"The Google sign-in request expired. Please start again.", "google-cancelled":"Google sign-in was cancelled.", "google-denied":"Google could not verify the account. Try again or use your username.", "google-failed":"Could not complete Google sign-in. Please try again."};
export default async function LoginPage({searchParams}:{searchParams:Promise<{return_to?:string;mode?:string;error?:string}>}){
 const p=await searchParams, path=safePortalTarget(typeof p.return_to==="string"?p.return_to:"/student"),url=new URL(path,"https://portal.invalid");
 const role=portalRoleOf(url.pathname);
 if(role==="admin")redirect("/admin/login");
 if(role==="faculty"){const view=facultyView(url.searchParams.get("view"));redirect("/faculty/login"+(view?"?view="+encodeURIComponent(view):""));}
 const staff=role==="staff",signup=!staff&&p.mode==="signup",google=!staff&&studentGoogleConfigured(),forgotPassword=!signup&&await forgotPasswordAvailable();
 const modePath=(mode:string)=>"/login?"+new URLSearchParams({return_to:path,mode});
 return <PortalLoginShell role={staff?"Staff":"Student"} path={path} backHref={staff?"/#site-portals":"/"} label={staff?"Staff access":"Student access"} intro={staff?staffIntro:studentIntro}>
  <h1>{staff?"Staff sign in":signup?"Create student account":"Student sign in"}</h1>
  <p>{staff?"Use the verified faculty account your administrator approved for staff access.":signup?"Choose a username and add the contact email you’ll use on course applications.":"Sign in to your Short Course Studio account."}</p>
  {p.error&&Object.hasOwn(errors,p.error)&&<p className="error" role="alert">{errors[p.error]}</p>}
  {!staff&&<nav className="faculty-auth-tabs" aria-label="Student account options"><a href={modePath("signin")} aria-current={!signup?"page":undefined}>Sign in</a><a href={modePath("signup")} aria-current={signup?"page":undefined}>Create account</a></nav>}
  <form className="admin-credentials" method="post" action={"/student/auth/"+(staff?"staff":signup?"signup":"signin")} target="_top">
   <input type="hidden" name="return_to" value={path}/>
   {signup&&<label>Full name<span><UserRound size={17} aria-hidden="true"/><input name="full_name" autoComplete="name" minLength={2} maxLength={100} pattern="[\p{L}][\p{L}\p{M} .'\-]*" title="Letters only. Spaces, dot, apostrophe and dash are allowed." required/></span></label>}
   {signup?<UsernameField placeholder="e.g. riya.sharma_24" hint="Choose a unique username, such as your name or initials with a number. Use 3–32 lowercase letters, numbers, dots (.), hyphens (-) or underscores (_). Start with a letter or number."/>:<label>{signup||staff?"Username":"Username or email"}<span><UserRound size={17} aria-hidden="true"/><input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} minLength={3} maxLength={signup||staff?32:160} required/></span></label>}
   {signup&&<label>Contact email<span><Mail size={17} aria-hidden="true"/><input name="email" type="email" autoComplete="email" maxLength={160} required/></span></label>}
   <label>Password<span><KeyRound size={17} aria-hidden="true"/><input name="password" type="password" autoComplete={signup?"new-password":"current-password"} minLength={signup?12:undefined} maxLength={128} pattern={signup?"(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9\\s]).{12,128}":undefined} title={signup?"At least 12 characters with a capital letter, a small letter, a number and a symbol.":undefined} required/></span></label>
   {signup&&<small>Use at least 12 characters with a capital letter, a small letter, a number and a symbol. Save your username and password in a password manager.</small>}
   {forgotPassword&&<p className="forgot-password-row"><a className="textlink" href={"/forgot-password?role="+(staff?"staff":"student")}>Forgot password?</a></p>}
   <button className="btn primary">{signup?"Create account":"Sign in"} <ArrowRight size={17} aria-hidden="true"/></button>
  </form>
  {!staff&&<div className="portal-auth-alternative">
   <p className="portal-auth-divider"><span>or</span></p>
   <form action="/student/auth/google/start" method="post" target="_top">
    <input type="hidden" name="return_to" value={path}/>
    <button className="btn secondary google-auth-button" type="submit" disabled={!google} aria-describedby={!google?"student-google-status":undefined}><GoogleSignInMark/> Sign in with Google</button>
   </form>
   {!google&&<small id="student-google-status">Google sign-in isn’t available yet. You can still use your username and password.</small>}
  </div>}
  {!staff&&<p className="portal-login-help">Read how Short Course Studio uses your account details in the <a className="textlink" href="/privacy">Student Privacy Notice</a>.</p>}
  {!staff&&!signup&&<p className="portal-login-help">Already applied before? After creating an account, use your application reference and private tracking code to link it.</p>}
  <a className="textlink portal-login-help" href="/help#sign-in">Need sign-in help?</a>
 </PortalLoginShell>;
}
