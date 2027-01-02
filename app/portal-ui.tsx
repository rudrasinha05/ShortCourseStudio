import type {ReactNode} from "react";
import {Frame,type PortalRole} from "./ui";
import {LogOut} from "lucide-react";

export function PortalAccount({email,facultyUsername,actions}:{email:string;path:string;facultyUsername?:string;actions?:ReactNode}){
 const signOut=<form action="/session/logout" method="post" target="_top"><button className="admin-site-link" type="submit"><LogOut size={16} aria-hidden="true"/> Sign out</button></form>;
 const identity=<span>Signed in as <strong>{facultyUsername??email}</strong>{facultyUsername&&<> · {email}</>}</span>;
 return <div className="portal-account">{identity}{actions?<div className="admin-account-actions">{actions}{signOut}</div>:signOut}</div>;
}
export function PortalFrame({role,heading,description,links,children,account}:{role:string;heading:string;description:string;links?:[string,string][];children:ReactNode;account?:{email:string;path:string}}){
 const roleLabel=role==="Faculty"?"Instructor":role;
 const portalRole:PortalRole|undefined=role==="Student"||role==="Faculty"||role==="Admin"||role==="Staff"?role:undefined;
 return <Frame portalHeader={portalRole&&account?{role:portalRole,path:account.path,signedIn:true}:undefined}><div className="wrap portal">
  <section className="portal-hero">
   <span className="eyebrow">{roleLabel} portal</span><h1>{heading}</h1><p>{description}</p>
   {account&&<PortalAccount {...account}/>}
   {links&&<nav aria-label={roleLabel+" dashboard sections"} className="portal-nav">{links.map(([id,label])=><a href={"#"+id} key={id}>{label}</a>)}</nav>}
  </section>{children}
 </div></Frame>;
}
export function PortalAccessDenied({role,path,email,children}:{role:string;path:string;email:string;children:ReactNode}){
 return <PortalFrame role={role} heading={(role==="Faculty"?"Instructor":role)+" Portal"} description="This account does not have access to this portal." account={{email,path}}>
   <div className="panel formpanel portal-auth-panel"><h2>Check your account</h2>{children}<p>To use a different account, sign out above, then choose another account from the sign-in page.</p><a className="textlink" href="/help#sign-in">Get sign-in help</a></div>
 </PortalFrame>;
}
export function PortalNotice({message,ok}:{message?:string;ok:boolean}){
 return message?<p role={ok?"status":"alert"} className={ok?"success":"error"}>{message}</p>:null;
}
export function Stats({items}:{items:[string,string|number][]}){
 return <dl className="portal-stats">{items.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
