import {getSiteContent} from "@/lib/admin-controls";
import {BackButton} from "./back-button";
import {portalLoginPath,getSiteUser} from "./site-auth";
import {ProfileAvatar} from "./profile-avatar";
import {Bell,Heart,UserRound} from "lucide-react";
import {ProfileBanner} from "./profile-banner";
import {ThemeToggle} from "./theme-toggle";
import {MenuToggle} from "./menu-toggle";
import {profileGaps,studentAccountId} from "@/lib/onboarding";
import {unreadCount} from "@/lib/student-notifications";
import {feeText} from "@/lib/courses";
import {applicationsStatus} from "@/lib/enrollment";
import {CAREER_DEPARTMENT_URL,DEPARTMENT,DEPARTMENT_URL,INSTITUTE,POWERED_BY,SITE_NAME} from "@/lib/programme";
export type PortalRole="Student"|"Faculty"|"Admin"|"Staff";
type PortalHeader={role:PortalRole;path:string;signedIn?:boolean};
export async function Header({portal,homeNavigation=false,headerSearch}:{portal?:PortalHeader;homeNavigation?:boolean;headerSearch?:React.ReactNode}={}){
 const [content,homeUser]=await Promise.all([getSiteContent(),getSiteUser()]);
 const studentId=studentAccountId(homeUser?.userId??"");
 const [gaps,unread]=studentId&&(!portal||portal.signedIn||portal.role==="Student")?await Promise.all([profileGaps(studentId).catch(()=>[]),unreadCount(studentId).catch(()=>0)]):[[],0];
 const login=homeNavigation?{role:"Student",path:"/student"}:portal&&!portal.signedIn?portal:undefined;
 const privatePortal=login?.role==="Faculty"||login?.role==="Admin";
 return <header className="top">
  {gaps.length>0&&<ProfileBanner missing={gaps.map(g=>g.label).join(", ")} href={gaps[0].href}/>}
  <div className="nav-sticky"><div className={"wrap nav"+(headerSearch?" nav-with-search":"")}>
   <a className="brand" href="/">
    <span className="logo3d"><img className="brand-logo" src={content.studioLogo||"/favicon.svg"} alt="" aria-hidden="true" width={40} height={40}/><span className="logo-scs" aria-hidden="true">SCS</span></span>
    <span><strong>{SITE_NAME}<i className="wordmark-dot" aria-hidden="true"/></strong><small>{content.tagline||"From classroom to career-ready skills"}</small></span>
   </a>
   {portal?.signedIn&&portal.role!=="Student"&&<span className="k-header-role-chip">{portal.role}</span>}
   <MenuToggle/>
   {headerSearch&&<div className="header-course-search">{headerSearch}</div>}
   <nav aria-label="Main"><a href="/">Home</a><a href="/courses">Courses</a>{!portal?.signedIn&&<a href="/certificate">Verify a certificate</a>}{studentId&&(!portal||portal.signedIn)&&<a href="/student">Student Dashboard</a>}{portal?.role==="Student"&&portal.signedIn&&<a className="wishlist-nav-link" href="/student?view=wishlist"><Heart size={15} aria-hidden="true"/> Wishlist</a>}<a href="/help">Help</a>
    <ThemeToggle/>{studentId&&(!portal||portal.signedIn)&&<a className="notify-nav" href="/student/notifications" aria-label={unread?"Notifications, "+unread+" unread":"Notifications"} title="Notifications"><Bell size={19} aria-hidden="true"/>{unread>0&&<span className="notify-badge">{unread>9?"9+":unread}</span>}</a>}
    {homeUser&&(!portal||portal.signedIn)?<a className="profile-nav" href="/profile" aria-label="Open my profile" title="My profile"><ProfileAvatar/></a>:homeNavigation?<a className="navbutton portal-auth-link" href={portalLoginPath("/student")} target="_top"><UserRound size={16} aria-hidden="true"/> Student sign in / Sign up</a>:portal?.signedIn?(portal.role==="Faculty"?null:<a className="navbutton portal-auth-link" href="/#site-portals">Portals</a>):<a className="navbutton portal-auth-link" href={login?.role==="Admin"&&login.path!=="/admin/login"?"/admin/login":privatePortal?"#portal-sign-in":portalLoginPath(login?.path??"/student")} target={privatePortal?undefined:"_top"}><UserRound size={16} aria-hidden="true"/>{privatePortal?" "+login?.role+" sign in":" Sign in / Sign up"}</a>}
   {homeNavigation&&homeUser&&<form className="header-signout" action="/session/logout" method="post"><button className="navbutton" type="submit" aria-label="Sign out of your student account">Sign out</button></form>}
   </nav>
  </div></div>
  <div className="institution-strip"><div className="wrap institution-inner">
   <a className="institution-mark" href="https://www.glbitm.org/" target="_blank" rel="noopener noreferrer" aria-label={POWERED_BY+" (opens the GL Bajaj website)"} title="Visit the GL Bajaj website">
    {content.instituteLogo
     ?<span className="crest3d custom"><img className="institution-logo" src={content.instituteLogo} alt="" aria-hidden="true" width={74} height={62}/></span>
     :<span className="crest3d"><img className="crest-emblem" src="/gl-bajaj-emblem.png" alt="" aria-hidden="true" width={420} height={423}/><img className="crest-ribbon" src="/gl-bajaj-ribbon.png" alt="" aria-hidden="true" width={420} height={108}/></span>}
    <div><span>Powered by</span><strong>GL Bajaj</strong></div>
   </a>
   <ul className="institution-departments" aria-label="Departments"><li>{DEPARTMENT}</li><li>Career Development Centre</li></ul>
  </div></div>
 </header>;
}
export async function Footer(){
 const content=await getSiteContent();
 const groups=[
  {title:"Explore",links:[["About us","/about"],["Course catalogue","/courses"],["Programme brochure",content.brochure||"/brochure.pdf"],["Department website",DEPARTMENT_URL],["CDC overview",CAREER_DEPARTMENT_URL]]},
  {title:"Support",links:[["Student guidelines","/guidelines/students"],["FAQ","/faq"],["Help & support","/help"],["Contact us","/contact"],["Verify a certificate","/certificate"]]},
  {title:"Policies",links:[["Terms & conditions","/terms"],["Cancellation & refunds","/refund-policy"],["Privacy notice","/privacy"]]},
  {title:"Portals",links:[["Student Portal","/student"],["Faculty Portal","/faculty"],["Staff Portal","/staff"],["Admin Portal","/admin"]]},
 ];
 return <footer className="site-footer"><div className="wrap footer-directory">
  <section className="footer-identity"><strong>{SITE_NAME}</strong><p>{POWERED_BY}</p><p>{INSTITUTE} · Greater Noida</p><p>{DEPARTMENT}</p><p>Career Development Centre</p></section>
  {groups.map(({title,links})=><nav aria-label={title} id={title==="Portals"?"site-portals":undefined} className="footer-links" key={title}><strong>{title}</strong>{links.map(([label,href])=><a key={label} href={href}>{label}</a>)}</nav>)}
  <small className="footer-status">Independently organised · Private review draft</small>
 </div></footer>;
}
export function Frame({children,portalHeader,homeNavigation,headerSearch,hideBack}:{children:React.ReactNode;portalHeader?:PortalHeader;homeNavigation?:boolean;headerSearch?:React.ReactNode;hideBack?:boolean}){return <><a href="#main" className="skip">Skip to content</a><Header portal={portalHeader} homeNavigation={homeNavigation} headerSearch={headerSearch}/>{!hideBack&&<BackButton/>}<main id="main">{children}</main><Footer/></>}
export function Badge({status}:{status:string}){return <span className={"badge "+status}><i/>{applicationsStatus(status)}</span>}
export function Facts({fee=feeText}:{fee?:string}={}){return <dl className="facts"><div><dt>Duration</dt><dd>5 days</dd></div><div><dt>Daily schedule</dt><dd>3 hours/day</dd></div><div><dt>Fee per course</dt><dd>{fee}</dd></div></dl>}
