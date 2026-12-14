import "@/app/public-restyle.css";
import "@/app/s3-public-apply.css";
import {Frame} from "@/app/ui";
import {publicPageMetadata} from "@/lib/seo";

export const dynamic="force-dynamic";
export const metadata=publicPageMetadata({
 title:"Fee policy",
 description:"Fee terms and payment help for Short Course Studio courses.",
 path:"/fee-policy",
});
export default function FeePolicy(){
 return <Frame><section className="wrap s3-policy-wrap prose info-page">
  <div className="s3-page-head"><div><span className="eyebrow">POLICIES</span><h1>Fee policy</h1></div></div>
  <div className="s3-policy-card">
   <div className="s3-policy-block"><h2>Fees</h2><p><strong>Course fees are non-refundable.</strong> Once a course fee is paid and your seat is confirmed, the fee is final, so please check the course, batch dates and fee before you pay.</p><p>We can consider the application for alternate courses on the coordinator’s approval.</p></div>
   <div className="s3-policy-block"><h2>Payment problems we will fix</h2><p>If money was taken from your account twice for the same application, or an amount was deducted but your application still shows unpaid, we will check it and correct it.</p></div>
   <div className="s3-policy-block"><h2>Need help?</h2><p>Open <a className="textlink" href="/student?view=support">Student Support</a>, pick the application and choose a payment question, or <a className="textlink" href="/contact">contact the organiser</a>. Include your application reference, not your tracking code.</p></div>
  </div>
  <div className="portal-links s3-policy-footer"><a className="btn secondary" href="/terms">Terms &amp; conditions</a><a className="btn secondary" href="/privacy">Privacy notice</a><a className="btn secondary" href="/contact">Contact us</a></div>
 </section></Frame>;
}
