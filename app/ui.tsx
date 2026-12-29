import {getSiteContent} from "@/lib/admin-controls";
import {BackButton} from "./back-button";
import {portalLoginPath,getSiteUser} from "./site-auth";
import {ProfileAvatar} from "./profile-avatar";
import {Bell,Heart,UserRound} from "lucide-react";
import {ProfileBanner} from "./profile-reminder";
import {ThemeToggle} from "./theme-toggle";
import {ProfileMenu} from "./profile-menu";
import {ProgramsMenu} from "./programs-menu";
import {visiblePrograms} from "@/lib/programs";
import {MenuToggle} from "./menu-toggle";
import {profileGaps,studentAccountId} from "@/lib/onboarding";
import {unreadCount} from "@/lib/student-notifications";
import {feeText} from "@/lib/courses";
import {applicationsStatus} from "@/lib/enrollment";
import {CAREER_DEPARTMENT_URL,DEPARTMENT,DEPARTMENT_URL,INSTITUTE,POWERED_BY,SITE_NAME} from "@/lib/programme";
export type PortalRole="Student"|"Faculty"|"Admin"|"Staff";
type PortalHeader={role:PortalRole;path:string;signedIn?:boolean};
export async function Header({portal,homeNavigation=false,headerSearch,hideInstitution=false}:{portal?:PortalHeader;homeNavigation?:boolean;headerSearch?:React.ReactNode;hideInstitution?:boolean}={}){
 const [content,homeUser]=await Promise.all([getSiteContent(),getSiteUser()]);
 const programs=(await visiblePrograms()).map(p=>({slug:p.slug,name:p.name}));
 const studentId=studentAccountId(homeUser?.userId??"");
 const [gaps,unread]=studentId&&(!portal||portal.signedIn||portal.role==="Student")?await Promise.all([profileGaps(studentId).catch(()=>[]),unreadCount(studentId).catch(()=>0)]):[[],0];
 const login=homeNavigation?{role:"Student",path:"/student"}:portal&&!portal.signedIn?portal:undefined;
 const privatePortal=login?.role==="Faculty"||login?.role==="Admin";
 return <header className="top">
  {gaps.length>0&&<ProfileBanner missing={gaps.map(g=>g.label).join(", ")} href={gaps[0].href}/>}
  <div className="nav-sticky"><div className={"wrap nav"+(headerSearch?" nav-with-search":"")}>
   <a className="brand" href="/">
    <span className="logo3d"><img className="brand-logo" src={content.studioLogo||"/favicon.svg"} alt="" aria-hidden="true" width={40} height={40}/><span className="logo-scs" aria-hidden="true">SCS</span></span>
    <span><strong>{SITE_NAME}</strong><small>{content.tagline||"Classroom to Career-Ready Skills"}</small></span>
   </a>
   <MenuToggle/>
   {headerSearch&&<div className="header-course-search">{headerSearch}</div>}
   <nav aria-label="Main"><a href="/">Home</a><a href="/courses">Courses</a><ProgramsMenu programs={programs}/>{programs.map(p=><a key={p.slug} className="programs-m" href={"/programs/"+p.slug}>{p.name}</a>)}{studentId&&(!portal||portal.signedIn)&&<a href="/student">Dashboard</a>}{portal?.role==="Student"&&portal.signedIn&&<a className="wishlist-nav-link" href="/student?view=wishlist"><Heart size={15} aria-hidden="true"/> Wishlist</a>}<a href="/help">Help</a>
    <ThemeToggle/>{studentId&&(!portal||portal.signedIn)&&<a className="notify-nav" href="/student/notifications" aria-label={unread?"Notifications, "+unread+" unread":"Notifications"} title="Notifications"><Bell size={19} aria-hidden="true"/>{unread>0&&<span className="notify-badge">{unread>9?"9+":unread}</span>}</a>}
    {homeUser&&(!portal||portal.signedIn)?<><a className="profile-nav" href="/profile" aria-label="Open my profile" title="My profile"><ProfileAvatar/></a><ProfileMenu avatar={<ProfileAvatar/>} dashboard={!!studentId}/></>:homeNavigation?<a className="navbutton portal-auth-link" href={portalLoginPath("/student")} target="_top"><UserRound size={16} aria-hidden="true"/> Sign in / Sign up</a>:portal?.signedIn?(portal.role==="Faculty"?null:<a className="navbutton portal-auth-link" href="/contact#site-portals">Portals</a>):<a className="navbutton portal-auth-link" href={login?.role==="Admin"&&login.path!=="/admin/login"?"/admin/login":privatePortal?"#portal-sign-in":portalLoginPath(login?.path??"/student")} target={privatePortal?undefined:"_top"}><UserRound size={16} aria-hidden="true"/>{privatePortal?" "+login?.role+" sign in":" Sign in / Sign up"}</a>}
   {homeUser&&(homeNavigation||(portal?.role==="Student"&&portal.signedIn))&&<form className="header-signout" action="/session/logout" method="post"><button className="navbutton" type="submit" aria-label="Sign out of your student account">Sign out</button></form>}
   </nav>
  </div></div>
  {!hideInstitution&&<div className="institution-strip"><div className="wrap institution-inner">
   <a className="institution-mark" href="https://www.glbitm.org/" target="_blank" rel="noopener noreferrer" aria-label={POWERED_BY+" (opens the GL Bajaj website)"} title="Visit the GL Bajaj website">
    {content.instituteLogo
     ?<span className="crest3d custom"><img className="institution-logo" src={content.instituteLogo} alt="" aria-hidden="true" width={74} height={62}/></span>
     :<span className="crest3d"><img className="crest-emblem" src="/gl-bajaj-emblem.png" alt="" aria-hidden="true" width={420} height={423}/><img className="crest-ribbon" src="/gl-bajaj-ribbon.png" alt="" aria-hidden="true" width={420} height={108}/></span>}
    <div><span>Powered by</span><strong>GL Bajaj</strong></div>
   </a>
   <ul className="institution-departments" aria-label="Departments"><li>{DEPARTMENT}</li><li>Career Development Cell</li></ul>
  </div></div>}
 </header>;
}
const footerSocialLinks = [
 {name:"Facebook",href:"https://www.facebook.com/share/1ALJj7njNp/",brand:"facebook"},
 {name:"Instagram",href:"https://www.instagram.com/shortcoursestudio.in?dmpr=N3Uxb3lvdHRkODds",brand:"instagram"},
 {name:"WhatsApp",href:"https://wa.me/message/IQ4RAPIFMHLIJ1?src=qr",brand:"whatsapp"},
 {name:"Threads",href:"https://www.threads.com/@shortcoursestudio.in",brand:"threads"},
 {name:"LinkedIn",href:"https://www.linkedin.com/company/shortcoursestudio/posts/?viewAsMember=true",brand:"linkedin"},
 {name:"Telegram",href:"https://t.me/+jukkC0ARLMhlZGZl",brand:"telegram"},
 {name:"YouTube",href:"https://www.youtube.com/@shortcoiursestudio/shorts",brand:"youtube"},
] as const;
function FooterSocialIcon({brand}:{brand:typeof footerSocialLinks[number]["brand"]}){
 return <svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor" aria-hidden="true" focusable="false">
  {brand==="facebook"?<path d="M14.06 24V13.05h3.68l.55-4.27h-4.23V6.05c0-1.24.34-2.08 2.12-2.08h2.27V.15C18.06.1 16.71 0 15.14 0c-3.28 0-5.53 2-5.53 5.67v3.11H5.9v4.27h3.71V24z"/>:
   brand==="instagram"?<><rect x="2.6" y="2.6" width="18.8" height="18.8" rx="5.3" fill="none" stroke="currentColor" strokeWidth="2"/><circle cx="12" cy="12" r="4.4" fill="none" stroke="currentColor" strokeWidth="2"/><circle cx="17.6" cy="6.4" r="1.25"/></>:
   brand==="whatsapp"?<path d="M12.04 2a9.93 9.93 0 0 0-8.61 14.87L2 22l5.25-1.38A9.95 9.95 0 1 0 12.04 2zm0 18.18a8.16 8.16 0 0 1-4.16-1.14l-.3-.18-3.12.82.83-3.04-.2-.31a8.17 8.17 0 1 1 6.95 3.85zm4.65-6.16c-.25-.12-1.48-.73-1.71-.81-.23-.08-.4-.12-.57.13-.17.25-.65.81-.8.98-.14.17-.29.19-.54.06-.25-.12-1.06-.39-2.01-1.24-.75-.66-1.25-1.49-1.4-1.74-.14-.25-.01-.39.11-.51.11-.11.25-.29.38-.44.12-.14.16-.25.25-.42.08-.16.04-.31-.02-.43-.07-.13-.57-1.36-.78-1.86-.2-.49-.41-.42-.56-.43h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.09s.9 2.43 1.02 2.6c.13.17 1.77 2.7 4.28 3.79.6.26 1.07.41 1.43.52.6.19 1.15.16 1.58.1.49-.07 1.48-.61 1.69-1.19.21-.59.21-1.09.15-1.19-.06-.11-.23-.17-.48-.3z"/>:
   brand==="linkedin"?<path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>:
   brand==="youtube"?<path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2C0 8.1 0 12 0 12s0 3.9.5 5.8a3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1c.5-1.9.5-5.8.5-5.8s0-3.9-.5-5.8zM9.6 15.6V8.4l6.2 3.6-6.2 3.6z"/>:
   brand==="telegram"?<path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>:
   <path d="M17.127 11.243c-.101-.048-.204-.095-.308-.14-.181-3.337-2.005-5.247-5.068-5.267h-.041c-1.831 0-3.354.782-4.291 2.204l1.685 1.156c.7-1.06 1.799-1.287 2.609-1.287h.027c1.009.006 1.771.3 2.265.872.36.417.6.993.719 1.72-.895-.152-1.863-.199-2.9-.14-2.92.168-4.797 1.872-4.67 4.242.064 1.202.663 2.235 1.686 2.908.865.57 1.982.848 3.143.785 1.534-.084 2.738-.669 3.578-1.74.639-.814 1.043-1.87 1.221-3.2.733.443 1.276 1.026 1.576 1.726.51 1.19.54 3.147-1.057 4.742-1.4 1.397-3.083 2.001-5.626 2.02-2.82-.021-4.953-.925-6.34-2.686-1.299-1.65-1.971-4.032-1.996-7.078.025-3.046.697-5.428 1.996-7.078C6.722 3.24 8.855 2.336 11.675 2.315c2.841.021 5.011.928 6.451 2.694.708.868 1.242 1.959 1.595 3.229l1.975-.527c-.428-1.577-1.102-2.937-2.018-4.061C17.858 1.419 15.168.279 11.682.255h-.014C8.19.279 5.53 1.423 3.763 3.657 2.19 5.647 1.379 8.438 1.35 11.997v.006c.029 3.559.84 6.35 2.413 8.34 1.767 2.234 4.427 3.378 7.905 3.402h.014c3.078-.021 5.238-.814 7.032-2.606 2.394-2.391 2.322-5.384 1.533-7.224-.567-1.322-1.647-2.397-3.12-3.102zm-5.254 4.983c-1.286.073-2.622-.508-2.688-1.736-.049-.91.647-1.925 2.756-2.046.242-.014.48-.02.714-.02.77 0 1.491.074 2.147.219-.244 3.018-1.661 3.514-2.929 3.583z"/>}
 </svg>;
}
function FooterSocialLinks(){
 return <nav className="footer-social-links" aria-label="Social media">{footerSocialLinks.map(({name,href,brand})=><a className={"footer-social-link "+brand} key={brand} href={href} target="_blank" rel="noopener noreferrer" aria-label={"Short Course Studio on "+name+" (opens in a new tab)"} title={name}><FooterSocialIcon brand={brand}/></a>)}</nav>;
}
export async function Footer(){
 const content=await getSiteContent();
 const groups=[
  {title:"Explore",links:[["About us","/about"],["Course catalogue","/courses"],["STEP programme","/programs/step"],["Programme brochure",content.brochure||"/brochure.pdf?v=network-builder-final-20261222"],["Department website",DEPARTMENT_URL],["CDC overview",CAREER_DEPARTMENT_URL]]},
  {title:"Support",links:[["Student guidelines","/guidelines/students"],["FAQ","/faq"],["Help & support","/help"],["Contact us","/contact"],["Verify a certificate","/certificate"]]},
  {title:"Policies",links:[["Terms & conditions","/terms"],["Fee policy","/fee-policy"],["Privacy notice","/privacy"]]},
 ];
 return <footer className="site-footer"><div className="wrap footer-directory">
  <section className="footer-identity"><strong>{SITE_NAME}</strong><p>{POWERED_BY}</p><p>{INSTITUTE} · Greater Noida</p><p>{DEPARTMENT}</p><p>Career Development Cell</p><FooterSocialLinks/></section>
  {groups.map(({title,links})=><nav aria-label={title} className="footer-links" key={title}><strong>{title}</strong>{links.map(([label,href])=><a key={label} href={href}>{label}</a>)}</nav>)}
  <small className="footer-status">Independently organised · Udyam Reg. No. UDYAM-UP-28-0259680</small>
 </div></footer>;
}
export function Frame({children,portalHeader,homeNavigation,headerSearch,hideBack,hideInstitution}:{children:React.ReactNode;portalHeader?:PortalHeader;homeNavigation?:boolean;headerSearch?:React.ReactNode;hideBack?:boolean;hideInstitution?:boolean}){return <><a href="#main" className="skip">Skip to content</a><Header portal={portalHeader} homeNavigation={homeNavigation} headerSearch={headerSearch} hideInstitution={hideInstitution}/>{!hideBack&&<BackButton/>}<main id="main">{children}</main><Footer/></>}
export function Badge({status}:{status:string}){return <span className={"badge "+status}><i/>{applicationsStatus(status)}</span>}
export function Facts({fee=feeText}:{fee?:string}={}){return <dl className="facts"><div><dt>Duration</dt><dd>Set by instructor</dd></div><div><dt>Daily schedule</dt><dd>As per course plan</dd></div><div><dt>Fee per course</dt><dd>{fee}</dd></div></dl>}
