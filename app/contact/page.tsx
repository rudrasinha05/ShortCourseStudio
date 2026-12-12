import "@/app/public-restyle.css";
import "@/app/s3-public-apply.css";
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
export default async function Contact(){
 const {contact,phone,address}=await getSiteContent();
 return <Frame><section className="wrap s3-page-wrap prose info-page">
  <div className="s3-page-head"><div><span className="eyebrow">CONTACT US</span><h1>Contact the organiser</h1><p>{SITE_NAME} runs short courses at {INSTITUTE}, Greater Noida, with the {DEPARTMENT}.</p></div></div>
  <div className="s3-two-col">
   <div className="s3-two-col-main">
    <section className="panel formpanel s3-card" aria-labelledby="contact-details"><h2 id="contact-details">Organiser details</h2>
     <dl className="contact-details s3-kv-dl">
      <div><dt>Email</dt><dd>{contact?<a className="textlink" href={"mailto:"+contact}>{contact}</a>:<a className="textlink" href="/student?view=support">Use Student Support in the Student Portal</a>}</dd></div>
      {phone&&<div><dt>Phone</dt><dd><a className="textlink" href={"tel:"+phone.replace(/[^+0-9]/g,"")}>{phone}</a></dd></div>}
      <div><dt>Address</dt><dd className="contact-address">{address||INSTITUTE+", Greater Noida, Uttar Pradesh, India"}</dd></div>
     </dl>
    </section>
    <section className="panel formpanel s3-card" aria-labelledby="contact-applications"><h2 id="contact-applications">Applications and payments</h2>
     <p>For a correction, a payment question or a refund request, open Student Support and pick the application. Replies appear in your portal.</p>
     <p className="s3-hint">Share your application reference when you contact us. Never send your tracking code, card details, bank password or UPI PIN.</p>
     <div className="actions"><a className="btn primary" href="/student?view=support">Open Student Support</a><a className="btn secondary" href="/application-status">Check an application</a></div>
    </section>
   </div>
   <aside className="s3-two-col-aside" aria-label="Policies and guides">
    <div className="s3-card s3-card-mint">
     <h3>Policies &amp; guides</h3>
     <p>Review our support guide, refund policy, terms and privacy notice.</p>
     <div className="portal-links"><a className="btn secondary" href="/help">Help &amp; support</a><a className="btn secondary" href="/refund-policy">Cancellation &amp; refunds</a><a className="btn secondary" href="/terms">Terms &amp; conditions</a><a className="btn secondary" href="/privacy">Privacy notice</a></div>
    </div>
   </aside>
  </div>
 </section></Frame>;
}
