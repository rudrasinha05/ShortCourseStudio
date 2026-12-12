import "@/app/public-restyle.css";
import "@/app/s3-public-apply.css";
import {Frame} from "@/app/ui";
import {PolicyText} from "@/app/policy-text";
import {getSiteContent} from "@/lib/admin-controls";
import {publicPageMetadata} from "@/lib/seo";

export const dynamic="force-dynamic";
export const metadata=publicPageMetadata({
 title:"Cancellation and refund policy",
 description:"Cancellation, non-refundable fee terms and resolution of duplicate or failed Razorpay payments for Short Course Studio.",
 path:"/refund-policy",
});
export default async function RefundPolicy(){
 const {refund}=await getSiteContent();
 return <Frame><section className="wrap s3-policy-wrap prose info-page">
  <div className="s3-page-head"><div><span className="eyebrow">POLICIES</span><h1>Cancellation &amp; refund policy</h1></div></div>
  <div className="s3-policy-card">
   {refund?<>
    <div className="s3-policy-block"><PolicyText text={refund}/></div>
    <div className="s3-policy-block"><h2>How refunds are paid</h2><p>An approved refund is returned to the original payment method through Razorpay. After the refund is started, banks usually take 5–7 working days to show it in your account.</p><p>When a full refund is processed, the application shows <strong>Refunded</strong> and class access for that batch ends.</p></div>
    <div className="s3-policy-block"><h2>Requesting a refund</h2><p>Open <a className="textlink" href="/student?view=support">Student Support</a>, pick the application and choose a payment question. Include your application reference, not your tracking code.</p></div>
   </>:<>
    <div className="s3-policy-block"><h2>Fee policy</h2><p><strong>Fees are non-refundable.</strong> Once a course fee is paid and your seat is confirmed, we do not offer refunds or cancellations, so please check the course, batch dates and fee before you pay.</p></div>
    <div className="s3-policy-block"><h2>Payment problems we will fix</h2><p>If money was taken from your account twice for the same application, or an amount was deducted but your application still shows unpaid, we will check it and return any wrong or duplicate amount to your original payment method through Razorpay. Banks usually take 5–7 working days to show it.</p></div>
    <div className="s3-policy-block"><h2>Need help?</h2><p>Open <a className="textlink" href="/student?view=support">Student Support</a>, pick the application and choose a payment question, or <a className="textlink" href="/contact">contact the organiser</a>. Include your application reference, not your tracking code.</p></div>
   </>}
  </div>
  <div className="portal-links s3-policy-footer"><a className="btn secondary" href="/terms">Terms &amp; conditions</a><a className="btn secondary" href="/privacy">Privacy notice</a><a className="btn secondary" href="/contact">Contact us</a></div>
 </section></Frame>;
}
