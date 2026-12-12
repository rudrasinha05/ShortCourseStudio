import "../faculty-restyle.css";
import "@/app/s3-faculty-staff.css";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {ArrowRight,BookOpen,CalendarDays,ClipboardCheck,GraduationCap,KeyRound,Mail,Phone,UserRound} from "lucide-react";
import {GoogleSignInMark} from "@/app/google-sign-in";
import {PortalLoginShell} from "@/app/portal-login-shell";
import {facultyAccess,facultyPath,facultyView,providerAvailable,verificationEmailAvailable} from "@/lib/faculty-auth";

export const dynamic="force-dynamic";
export const metadata={title:"Faculty Sign in and Sign up",robots:{index:false,follow:false},referrer:"same-origin" as const};
const messages:Record<string,string>={
 "invalid-login":"The username or password is incorrect.",
 "invalid-signup":"Check each field and try again. Use a valid email and phone number.",
 "username-taken":"That username is already taken. Try a different one.",
 "account-unavailable":"Could not create this account. If you already registered, use your original sign-in method.",
 "rate":"Too many attempts. Please wait a few minutes and try again.",
 "provider-unconfigured":"That sign-in option is not yet configured.",
 "oauth-expired":"Your sign-in request expired. Start again from this page.",
 "oauth-cancelled":"Sign-in was cancelled. Try again when you’re ready.",
 "oauth-email":"The provider did not return a verified email address.",
 "oauth-account":"Could not use this provider for this account. Try your original sign-in method or contact support.",
 "verify-signin":"Sign in to the faculty account that requested this link, then open the link again.",
 "verify-invalid":"This verification link is invalid or has expired. Sign in and request a new one.",
 "unavailable":"Could not complete the request. Try again in a moment.",
};
const intro={heading:"Faculty workspace",description:"Plan your short courses, manage teaching assignments and follow each batch’s progress.",icon:GraduationCap,tasks:[[BookOpen,"Course proposals","Submit course plans and supporting material."],[CalendarDays,"Teaching assignments","See assigned batches and sessions."],[ClipboardCheck,"Class progress","Keep track of sessions and delivery."]]} as const;
export default async function FacultyLogin({searchParams}:{searchParams:Promise<{mode?:string;message?:string;token?:string;view?:string}>}){
 const [p,h]=await Promise.all([searchParams,headers()]);
 const signup=p.mode==="signup",verify=p.mode==="verify",view=facultyView(p.view);
 const google=providerAvailable("google"),github=providerAvailable("github");
 const query=view?"&view="+view:"";
 const token=typeof p.token==="string"&&/^[a-f0-9]{64}$/.test(p.token)?p.token:"";
 const {account,identity}=await facultyAccess(h);
 if(!verify&&(account||identity))redirect(facultyPath(view));
 return <PortalLoginShell role="Faculty" path="/faculty/login" backHref="/#site-portals" label="Faculty access" intro={intro}><div className="faculty-auth-scope">
   <span className="k-fs-chip k-fs-auth-kicker">{verify?"Email verification":signup?"Step 1 · Account setup":"Faculty workspace"}</span>
   <h1>{verify?"Verify your email":signup?"Create faculty account":"Faculty sign in"}</h1>
   <p>{verify?"Confirm the email on your faculty account.":signup?"Use the email registered with your administrator. A new account does not grant teaching access.":"Access your teaching workspace with your faculty account."}</p>
   {p.message&&Object.hasOwn(messages,p.message)&&<p className="error" role="alert">{messages[p.message]}</p>}
   {verify?account&&account.verified_at?<>
    <p className="success" role="status">Your faculty email is already verified.</p>
    <a className="btn primary" href="/faculty">Open Faculty Portal</a>
   </>:account&&token?<form method="post" action="/faculty/auth/verify" target="_top">
    <input type="hidden" name="token" value={token}/><button className="btn primary">Confirm email</button>
   </form>:<>
    <p className={account?"error":"mutedbox"} role={account?"alert":"status"}>{account?"This verification link is invalid or incomplete. Request a new verification link from the Faculty Portal.":"Sign in with your faculty account first, then open your verification link again."}</p>
    <a className="btn primary" href={account?"/faculty":"/faculty/login"}>{account?"Return to Faculty Portal":"Sign in to continue"}</a>
   </>:<>
   <nav className="faculty-auth-tabs" aria-label="Faculty account options">
    <a href={"/faculty/login?mode=signin"+query} aria-current={!signup?"page":undefined}>Sign in</a>
    <a href={"/faculty/login?mode=signup"+query} aria-current={signup?"page":undefined}>Create account</a>
   </nav>
   <form method="post" action={"/faculty/auth/"+(signup?"signup":"signin")} target="_top" className="admin-credentials faculty-credentials">
    <input type="hidden" name="view" value={view}/>
    {signup&&<div className="faculty-login-names">
     <label>First name<span><UserRound size={17} aria-hidden="true"/><input name="first_name" autoComplete="given-name" required maxLength={80}/></span></label>
     <label>Last name<span><UserRound size={17} aria-hidden="true"/><input name="last_name" autoComplete="family-name" required maxLength={80}/></span></label>
    </div>}
    <label>Username<span><UserRound size={17} aria-hidden="true"/><input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required minLength={3} maxLength={32} pattern={"[A-Za-z0-9][A-Za-z0-9._\\-]{2,31}"} aria-describedby={signup?"faculty-username-help":undefined}/></span></label>
    {signup&&<><small id="faculty-username-help">Use 3–32 characters. Start with a letter or number. Periods, underscores and hyphens are allowed.</small>
     <div className="k-fs-field-row">
      <label>Phone<span><Phone size={17} aria-hidden="true"/><input name="phone" type="tel" autoComplete="tel" required maxLength={28} placeholder="+91 …"/></span></label>
      <label>Email<span><Mail size={17} aria-hidden="true"/><input name="email" type="email" autoComplete="email" required maxLength={254}/></span></label>
     </div>
    </>}
    <label>Password<span><KeyRound size={17} aria-hidden="true"/><input name="password" type="password" autoComplete={signup?"new-password":"current-password"} required minLength={signup?12:undefined} maxLength={128} aria-describedby={signup?"faculty-password-help":undefined}/></span></label>
    {signup&&<small id="faculty-password-help">Use at least 12 characters.</small>}
    <button className="btn primary">{signup?"Create account":"Sign in"} <ArrowRight size={16} aria-hidden="true"/></button>
   </form>
   {signup&&!verificationEmailAvailable()&&<p className="mutedbox">Verification emails are not available yet. You can create an account, but teaching access stays locked until your email is verified.</p>}
   {(google||github)&&<div className="portal-auth-alternative">
    <p className="portal-auth-divider"><span>or</span></p>
    <div className="actions">
     {google&&<a className="btn secondary google-auth-button" target="_top" href={"/faculty/auth/google/start?view="+view}><GoogleSignInMark/> Sign in with Google</a>}
     {github&&<a className="btn secondary" target="_top" href={"/faculty/auth/github/start?view="+view}>Sign in with GitHub</a>}
    </div>
   </div>}
   <p className="faculty-access-note">{signup?"Teaching access requires a verified email and an active faculty profile.":"Use your registered faculty account. If you don’t have one yet, choose Create account."}</p>
   {signup&&<aside className="k-fs-next-card" aria-label="What happens next">
    <h2>What happens next</h2>
    <ol className="k-fs-timeline">
     <li data-step="active"><div className="k-fs-timeline-rail"><span className="k-fs-timeline-dot">1</span><span className="k-fs-timeline-line"/></div><div className="k-fs-timeline-body"><strong>Create your faculty account</strong><span>Register with the email shared with your organiser.</span></div></li>
     <li data-step="todo"><div className="k-fs-timeline-rail"><span className="k-fs-timeline-dot">2</span><span className="k-fs-timeline-line"/></div><div className="k-fs-timeline-body"><strong>Verify your email</strong><span>Confirm ownership of your faculty sign-in address.</span></div></li>
     <li data-step="todo"><div className="k-fs-timeline-rail"><span className="k-fs-timeline-dot">3</span><span className="k-fs-timeline-line"/></div><div className="k-fs-timeline-body"><strong>Complete your academic profile</strong><span>Share your department, designation and qualification.</span></div></li>
     <li data-step="todo"><div className="k-fs-timeline-rail"><span className="k-fs-timeline-dot">4</span><span className="k-fs-timeline-line"/></div><div className="k-fs-timeline-body"><strong>Workspace activation &amp; payout setup</strong><span>Assigned batches and encrypted bank details unlock once enabled.</span></div></li>
    </ol>
   </aside>}
   <a className="textlink" href="/help#sign-in">Need sign-in help?</a>
   </>}
   </div></PortalLoginShell>;
}
