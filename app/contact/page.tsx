import {ArrowRight,BookOpen,FileText,LifeBuoy,Lock,Mail,MapPin,Phone,ScrollText,ShieldCheck,Users,Wallet} from "lucide-react";
import "@/app/public-restyle.css";
import "@/app/s3-public-apply.css";
import "@/app/contact-page.css";
import {Frame} from "@/app/ui";
import {getSiteContent} from "@/lib/admin-controls";
import {DEPARTMENT,INSTITUTE,SITE_NAME} from "@/lib/programme";
import {publicPageMetadata} from "@/lib/seo";

export const dynamic="force-dynamic";
export const metadata=publicPageMetadata({
 title:"Contact us",
 description:"Organiser email, phone, postal address and Student Support details for Short Course Studio at GL Bajaj.",
 path:"/contact",
});
const policies:[string,string,string,React.ReactNode][]=[
 ["Help & support","/help","Answers to common questions",<LifeBuoy key="i" size={18} aria-hidden="true"/>],
 ["Fee policy","/fee-policy","How course fees work",<Wallet key="i" size={18} aria-hidden="true"/>],
 ["Terms & conditions","/terms","Rules for applications and classes",<ScrollText key="i" size={18} aria-hidden="true"/>],
 ["Privacy notice","/privacy","How we handle your data",<Lock key="i" size={18} aria-hidden="true"/>],
];
const access:[string,string,string,React.ReactNode][]=[
 ["Faculty Portal","/faculty","For teaching faculty",<BookOpen key="i" size={18} aria-hidden="true"/>],
 ["Staff Portal","/staff","For coordinators and support staff",<Users key="i" size={18} aria-hidden="true"/>],
 ["Admin Portal","/admin","For registered administrators",<ShieldCheck key="i" size={18} aria-hidden="true"/>],
];
export default async function Contact(){
 const {contact,phone,address}=await getSiteContent();
 const place=address||INSTITUTE+", Greater Noida, Uttar Pradesh, India";
 return <Frame><section className="contact-page">
  <header className="contact-hero"><div className="wrap contact-hero-inner">
   <span className="eyebrow"><i/>CONTACT US</span>
   <h1>We are happy to help</h1>
   <p>{SITE_NAME} runs short courses at {INSTITUTE}, Greater Noida, with the {DEPARTMENT}. Reach the organiser, or open Student Support from your Dashboard for anything about an application or payment.</p>
   <div className="contact-hero-actions"><a className="btn primary" href="/student?view=support"><LifeBuoy size={17} aria-hidden="true"/> Open Student Support</a><a className="btn secondary" href="/application-status">Check an application</a></div>
  </div></header>
  <div className="wrap contact-body">
   <ul className="contact-cards" aria-label="Organiser details">
    <li className="contact-card"><span className="contact-icon"><Mail size={22} aria-hidden="true"/></span><h2>Email</h2>
     {contact?<a className="textlink" href={"mailto:"+contact}>{contact}</a>:<a className="textlink" href="/student?view=support">Use Student Support in your Dashboard</a>}
     <p>Replies to Student Support appear in your Dashboard.</p></li>
    {phone&&<li className="contact-card"><span className="contact-icon"><Phone size={22} aria-hidden="true"/></span><h2>Phone</h2>
     <a className="textlink" href={"tel:"+phone.replace(/[^+0-9]/g,"")}>{phone}</a><p>Call for organiser queries.</p></li>}
    <li className="contact-card"><span className="contact-icon"><MapPin size={22} aria-hidden="true"/></span><h2>Address</h2>
     <address className="contact-address">{place}</address></li>
   </ul>
   <div className="contact-grid">
    <div className="contact-main">
     <section className="contact-panel" aria-labelledby="contact-applications">
      <h2 id="contact-applications">Applications and payments</h2>
      <p>For a correction or a payment question, open Student Support and pick the application. Replies appear in your Dashboard.</p>
      <ol className="contact-steps">
       <li><span>1</span><div><strong>Sign in</strong><small>Use Sign in / Sign up and open your Dashboard.</small></div></li>
       <li><span>2</span><div><strong>Open Student Support</strong><small>Pick the application you need help with.</small></div></li>
       <li><span>3</span><div><strong>Share your application reference</strong><small>It helps us find your record quickly.</small></div></li>
      </ol>
      <p className="contact-safe"><ShieldCheck size={18} aria-hidden="true"/><span>Never send your tracking code, card details, bank password or UPI PIN to anyone.</span></p>
      <div className="actions"><a className="btn primary" href="/student?view=support">Open Student Support</a><a className="btn secondary" href="/application-status">Check an application</a></div>
     </section>
    </div>
    <aside className="contact-aside" aria-label="Policies, guides and portals">
     <section className="contact-panel contact-mint" aria-labelledby="contact-policies">
      <h2 id="contact-policies">Policies &amp; guides</h2>
      <p>Review our support guide, fee policy, terms and privacy notice.</p>
      <ul className="contact-links">{policies.map(([label,href,note,icon])=><li key={href}><a href={href}><span className="contact-link-icon">{icon}</span><span className="contact-link-text"><strong>{label}</strong><small>{note}</small></span><ArrowRight size={16} aria-hidden="true"/></a></li>)}</ul>
     </section>
     <section id="site-portals" className="contact-panel" aria-labelledby="contact-portals">
      <h2 id="contact-portals">Faculty, staff and admin access</h2>
      <p>Sign-in pages for the team. Students use Sign in / Sign up or their Dashboard.</p>
      <ul className="contact-links">{access.map(([label,href,note,icon])=><li key={href}><a href={href}><span className="contact-link-icon">{icon}</span><span className="contact-link-text"><strong>{label}</strong><small>{note}</small></span><ArrowRight size={16} aria-hidden="true"/></a></li>)}</ul>
     </section>
    </aside>
   </div>
  </div>
 </section></Frame>;
}
