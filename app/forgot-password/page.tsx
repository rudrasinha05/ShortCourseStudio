import "@/app/public-restyle.css";
import {ArrowRight,KeyRound,Mail,ShieldCheck} from "lucide-react";
import {notFound} from "next/navigation";
import {PortalLoginShell} from "@/app/portal-login-shell";
import {forgotPasswordAvailable,loginPathForRole,parseForgotRole,roleDisplayName} from "@/lib/password-reset";

export const dynamic="force-dynamic";
export const metadata={title:"Forgot password",robots:{index:false,follow:false},referrer:"same-origin" as const};

const intro={
 heading:"Password recovery",
 description:"Request a one-time link to set a new password for your Short Course Studio account.",
 icon:ShieldCheck,
 tasks:[
  [Mail,"One-time email link","Reset links are sent to your registered email address and expire in 30 minutes."],
  [KeyRound,"Choose a strong password","Use at least 12 characters. Existing sessions are signed out after a reset."],
 ],
} as const;

const notices:Record<string,{tone:"success"|"error";text:string}>={
 sent:{tone:"success",text:"If an account with that email has a password, we have sent a reset link to your inbox. Check your spam folder too. The link expires in 30 minutes. Accounts that sign in with Google do not have a password — use Sign in with Google on the sign-in page."},
 invalid:{tone:"error",text:"Enter a valid email address and try again."},
 rate:{tone:"error",text:"Too many requests. Wait a few minutes before trying again."},
 unavailable:{tone:"error",text:"Could not process your request right now. Please try again."},
};

export default async function ForgotPasswordPage({searchParams}:{searchParams:Promise<{role?:string;status?:string}>}){
 if(!await forgotPasswordAvailable())notFound();
 const p=await searchParams;
 const role=parseForgotRole(p.role);
 const backHref=loginPathForRole(role);
 const notice=p.status&&Object.hasOwn(notices,p.status)?notices[p.status]:null;
 const portalRole=role==="admin"?"Admin":role==="faculty"?"Faculty":role==="staff"?"Staff":"Student";
 return <PortalLoginShell role={portalRole} path="/forgot-password" backHref={backHref} label={roleDisplayName(role)+" password reset"} intro={intro}>
  <h1>Forgot password?</h1>
  <p>Enter the email address for your {roleDisplayName(role).toLowerCase()} account. If it uses a password, we’ll email you a one-time reset link.</p>
  {notice&&<p className={notice.tone} role={notice.tone==="success"?"status":"alert"}>{notice.text}</p>}
  <form className="admin-credentials" method="post" action="/forgot-password/request" target="_top">
   <input type="hidden" name="role" value={role}/>
   <label>Email<span><Mail size={17} aria-hidden="true"/><input name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={254} required/></span></label>
   <button className="btn primary">Send reset link <ArrowRight size={17} aria-hidden="true"/></button>
  </form>
  <p className="portal-login-help">Sign in with Google instead? Google-only accounts do not have a password.</p>
  <a className="textlink portal-login-help" href={backHref}>Back to sign in</a>
 </PortalLoginShell>;
}
