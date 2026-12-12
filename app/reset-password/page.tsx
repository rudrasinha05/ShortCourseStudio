import "@/app/public-restyle.css";
import {ArrowRight,KeyRound,ShieldCheck} from "lucide-react";
import {notFound} from "next/navigation";
import {PortalLoginShell} from "@/app/portal-login-shell";
import {forgotPasswordAvailable,inspectResetToken,loginPathForRole,PASSWORD_MAX_LENGTH,PASSWORD_MIN_LENGTH,parseForgotRole} from "@/lib/password-reset";

export const dynamic="force-dynamic";
export const metadata={title:"Reset password",robots:{index:false,follow:false},referrer:"no-referrer" as const};

const intro={
 heading:"Choose a new password",
 description:"Set a new password for your Short Course Studio account. All previous sessions will be signed out.",
 icon:ShieldCheck,
 tasks:[
  [KeyRound,"At least 12 characters","Choose a strong password you do not reuse on other websites."],
  [ShieldCheck,"Sessions refreshed","After resetting your password, sign in again with your new password."],
 ],
} as const;

const errors:Record<string,string>={
 "password-short":`Use at least ${PASSWORD_MIN_LENGTH} characters (up to ${PASSWORD_MAX_LENGTH}).`,
 mismatch:"The two password fields do not match. Re-enter both and try again.",
 rate:"Too many attempts. Wait a few minutes before trying again.",
 "invalid-token":"This password reset link is invalid, expired, or has already been used.",
 unavailable:"Could not update your password right now. Please try again.",
};

export default async function ResetPasswordPage({searchParams}:{searchParams:Promise<{token?:string;status?:string;error?:string;role?:string}>}){
 if(!await forgotPasswordAvailable())notFound();
 const p=await searchParams;
 const done=p.status==="done";
 const doneRole=parseForgotRole(p.role);
 if(done){
  const signInHref=loginPathForRole(doneRole);
  const portalRole=doneRole==="admin"?"Admin":doneRole==="faculty"?"Faculty":doneRole==="staff"?"Staff":"Student";
  return <PortalLoginShell role={portalRole} path="/reset-password" backHref={signInHref} label="Password updated" intro={intro}>
   <h1>Password updated</h1>
   <p className="success" role="status">Your password has been reset and all previous sessions were signed out. Sign in with your new password.</p>
   <a className="btn primary" href={signInHref}>Sign in <ArrowRight size={17} aria-hidden="true"/></a>
  </PortalLoginShell>;
 }
 const rawToken=typeof p.token==="string"?p.token:"";
 const check=await inspectResetToken(rawToken);
 const role=check.valid?check.role:"student";
 const backHref=loginPathForRole(role);
 const portalRole=role==="admin"?"Admin":role==="faculty"?"Faculty":"Student";
 const invalidReason=!check.valid?(check.reason==="expired"?"This password reset link has expired. Request a new link to reset your password.":check.reason==="used"?"This password reset link has already been used. Request a new link if you still need to reset your password.":"This password reset link is invalid or incomplete. Request a new link to reset your password."):"";
 return <PortalLoginShell role={portalRole} path="/reset-password" backHref={backHref} label="Password reset" intro={intro}>
  <h1>Reset your password</h1>
  {p.error&&Object.hasOwn(errors,p.error)&&<p className="error" role="alert">{errors[p.error]}</p>}
  {!check.valid?<>
   {!(p.error==="invalid-token")&&<p className="error" role="alert">{invalidReason}</p>}
   <a className="btn primary" href="/forgot-password">Request a new reset link <ArrowRight size={17} aria-hidden="true"/></a>
   <a className="textlink portal-login-help" href={backHref}>Back to sign in</a>
  </>:<>
   <p>Enter a new password for your account. All existing sessions will be signed out after you save it.</p>
   <form className="admin-credentials" method="post" action="/reset-password/confirm" target="_top">
    <input type="hidden" name="token" value={rawToken}/>
    <label>New password<span><KeyRound size={17} aria-hidden="true"/><input name="password" type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} maxLength={PASSWORD_MAX_LENGTH} required/></span></label>
    <small>Use at least {PASSWORD_MIN_LENGTH} characters.</small>
    <label>Confirm new password<span><KeyRound size={17} aria-hidden="true"/><input name="confirm" type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} maxLength={PASSWORD_MAX_LENGTH} required/></span></label>
    <button className="btn primary">Update password <ArrowRight size={17} aria-hidden="true"/></button>
   </form>
   <a className="textlink portal-login-help" href={backHref}>Back to sign in</a>
  </>}
 </PortalLoginShell>;
}
