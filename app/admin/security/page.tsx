import "../admin-money-restyle.css";
import "../s3-admin.css";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {PortalAccount} from "@/app/portal-ui";
import {isAdminIdentity} from "@/lib/enrollment";
import {adminPassword,adminGoogleConfigured,ownerEmail} from "@/lib/admin-login";
import {ownerAuthHeader,portalRoleHeader} from "@/lib/portal-session";
export const dynamic="force-dynamic";
export const metadata={title:"Admin security",robots:{index:false,follow:false},referrer:"same-origin" as const};
const messages:Record<string,string>={saved:"Admin password saved. Other direct admin sessions were signed out.",invalid:"Choose a password of 14 to 128 characters and repeat it exactly.",wrong:"The current password is incorrect.",rate:"Too many requests. Wait a few minutes and try again.",retry:"Could not save the password. Reopen this page and try again."};
export default async function AdminSecurity({searchParams}:{searchParams:Promise<{status?:string}>}){
 const h=await headers();
 if(h.get(portalRoleHeader)!=="admin"||!isAdminIdentity(h))redirect("/admin/login");
 const [stored,{status}]=await Promise.all([adminPassword(),searchParams]),current=!!stored&&h.get(ownerAuthHeader)==="password";
 const googleReady=adminGoogleConfigured();
 return <Frame portalHeader={{role:"Admin",path:"/admin/security",signedIn:true}}><div className="wrap portal faculty-login-shell am-security-shell s3a-page-shell">
  <a className="textlink faculty-login-back s3a-back-link" href="/admin">← Admin Portal</a>
  <div className="s3a-page-head">
   <div className="s3a-page-head-copy">
    <span className="s3a-badge">Owner security</span>
    <h1>Admin security</h1>
    <p>{stored?"Change the password for the registered administrator.":"Set the password you want to use on the Admin login page."}</p>
   </div>
   <span className={googleReady?"s3a-badge":"s3a-badge s3a-badge--muted"}>{googleReady?"Google OAuth active":"Password sign-in"}</span>
  </div>
  <div className="s3a-split">
   <section className="panel formpanel faculty-login-card am-security-card s3a-card">
    <PortalAccount email={ownerEmail()} path="/admin/security"/>
    {status&&Object.hasOwn(messages,status)&&<p role={status==="saved"?"status":"alert"} className={status==="saved"?"success":"error"}>{messages[status]}</p>}
    <form className="faculty-login-form am-security-form" method="post" action="/admin/auth/set-password" target="_top">
     {current&&<label>Current password<input type="password" name="current" autoComplete="current-password" required maxLength={128}/></label>}
     <label>New password<input type="password" name="password" autoComplete="new-password" minLength={14} maxLength={128} required/></label>
     <label>Confirm new password<input type="password" name="confirm" autoComplete="new-password" minLength={14} maxLength={128} required/></label>
     <button className="btn primary">Save password</button>
    </form>
   </section>
   <aside className="s3a-split-aside">
    <div className="s3a-card">
     <h2>Sign-in methods</h2>
     <dl className="s3a-kv">
      <dt>Password sign-in</dt><dd>{stored?"Configured":"Not set yet"}</dd>
      <dt>Google sign-in</dt><dd>{googleReady?"Configured":"Not configured"}</dd>
      <dt>Password length</dt><dd>14–128 characters</dd>
     </dl>
     <p className="am-security-meta">Google sign-in {googleReady?"is configured":"is not configured yet"}.</p>
    </div>
    <div className="s3a-callout s3a-callout--warn">
     <p>Saving a new password immediately signs out all other direct administrator sessions.</p>
    </div>
   </aside>
  </div>
 </div></Frame>;
}
