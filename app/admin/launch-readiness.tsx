import "./admin-money-restyle.css";
import "./s3-admin.css";
import {CheckCircle2,XCircle} from "lucide-react";
import {adminTarget} from "@/lib/admin-navigation";
import {getSiteContent,priceText} from "@/lib/admin-controls";
import {reminderChannels} from "@/lib/class-reminders";
import {getClassSessions} from "@/lib/class-sessions";
import {canApply,cfg,getCourses,paymentMode,razorpay} from "@/lib/enrollment";
import {cDayNumber} from "@/lib/courses";
import {readBatchStart,readDeliveryMode} from "@/lib/batch-schedule";

type Course=Awaited<ReturnType<typeof getCourses>>[number];
type ReadinessRow={title:string;ok:boolean;state:string;detail:string;link?:string};

function StatusIndicator({ok,label}:{ok:boolean;label:string}){
 return <span
  className={ok?"admin-pill published am-status-pill":"admin-pill am-status-pill"}
  data-status={ok?"green":"red"}
  aria-label={(ok?"Green status: ":"Red status: ")+label}
 >
  {ok?<CheckCircle2 size={14} aria-hidden="true"/>:<XCircle size={14} aria-hidden="true"/>}
  <strong>{label}</strong>
 </span>;
}

export async function LaunchReadiness({courses}:{courses:Course[]}){
 const content=await getSiteContent(),mode=paymentMode(),channels=reminderChannels(),keys=razorpay();
 const rawMode=cfg.PAYMENTS_MODE?.trim()??"";
 const isLiveMode=rawMode==="live";
 const keyPrefix=keys.keyId.startsWith("rzp_live_")?"rzp_live_":keys.keyId.startsWith("rzp_test_")?"rzp_test_":"";
 const hasLiveKeyPrefix=keyPrefix==="rzp_live_";
 const hasKeySecret=Boolean(keys.keySecret);
 const hasWebhookSecret=Boolean(keys.webhookSecret);
 const hasContact=Boolean((content.contact??"").trim());
 const hasRefundPolicy=Boolean((content.refund??"").trim());
 const hasTermsAndContact=Boolean((content.terms??"").trim()&&hasContact&&((content.phone??"").trim()||(content.address??"").trim()));
 const remindersReady=Boolean(channels.email&&channels.whatsapp&&cfg.REMINDER_JOB_SECRET?.trim());
 const open=courses.filter(c=>!cDayNumber(c.slug)&&canApply(c));
 const batches=await Promise.all(open.map(async c=>({course:c,sessions:await getClassSessions(c.slug,c.batch)})));
 const rows:ReadinessRow[]=[
  {title:"Razorpay checkout (PAYMENTS_MODE=live)",ok:isLiveMode,state:isLiveMode?"Live mode enabled":rawMode==="test"?"Test mode (PAYMENTS_MODE=test)":"Not set",detail:"Set PAYMENTS_MODE=live for real student payments, turn on automatic capture in Razorpay (Settings → Payment capture), and confirm a test payment before switching."},
  {title:"Razorpay key prefix",ok:hasLiveKeyPrefix,state:keyPrefix==="rzp_live_"?"rzp_live_ configured":keyPrefix==="rzp_test_"?"rzp_test_ (test key)":"Missing or invalid prefix",detail:"Live launch requires an rzp_live_ key ID matching PAYMENTS_MODE=live. Use rzp_test_ only in test mode."},
  {title:"Razorpay key secret",ok:hasKeySecret,state:hasKeySecret?"Set":"Missing",detail:"RAZORPAY_KEY_SECRET must be set to create orders, verify payment signatures, and reconcile captures."},
  {title:"Razorpay webhook secret",ok:hasWebhookSecret,state:hasWebhookSecret?"Set":"Missing",detail:"Subscribe /api/payments/webhook to payment.captured and refund.processed with RAZORPAY_WEBHOOK_SECRET set."},
  {title:"Open admissions",ok:open.length>0,state:open.length+" open",detail:"The launch batch table below shows saved schedule, fee and joining-link availability. Confirm these with the instructor before launch.",link:adminTarget("enrollment-controls")},
  {title:"Support contact",ok:hasContact,state:hasContact?"Present":"Missing",detail:"Use a monitored organiser email for payment questions and corrections.",link:adminTarget("website-content")},
  {title:"Refund policy",ok:hasRefundPolicy,state:hasRefundPolicy?"Present":"Missing",detail:"Write the approved refund and cancellation terms. They appear at /refund-policy and are linked from checkout.",link:adminTarget("website-content")},
  {title:"Terms and contact page",ok:hasTermsAndContact,state:hasTermsAndContact?"Published":"Incomplete",detail:"Razorpay reviews the Terms, Contact us and Refund pages before activating live payments. Add terms, a support email and a phone number or address.",link:adminTarget("website-content")},
  {title:"Class reminders",ok:remindersReady,state:remindersReady?"Configured":"Not configured",detail:"Email "+(channels.email?"configured":"not connected")+" · WhatsApp "+(channels.whatsapp?"configured":"not connected")+" · Job secret "+(cfg.REMINDER_JOB_SECRET?.trim()?"set":"missing")+". Verify scheduled execution and actual delivery separately."},
 ];
 const readyCount=rows.filter(r=>r.ok).length;
 const attentionCount=rows.length-readyCount;
 return <section className="portal-section am-section" id="launch-readiness">
  <div className="s3a-section-head">
   <div>
    <h2>Launch readiness</h2>
    <p>{readyCount} of {rows.length} launch checks green ({mode==="live"?"live checkout active":mode==="test"?"test checkout active":"checkout disabled"}). Configuration alone does not verify provider delivery.</p>
   </div>
   <span className={attentionCount===0?"s3a-badge":"s3a-badge s3a-badge--warn"}>{readyCount} of {rows.length} ready</span>
  </div>
  <dl className="student-profile-metrics am-metrics" aria-label="Launch readiness summary">
   <div><dt>Checks passing</dt><dd>{readyCount} / {rows.length}</dd><small>{attentionCount===0?"All launch checks green":`${attentionCount} need attention`}</small></div>
   <div><dt>Checkout mode</dt><dd>{mode==="live"?"Live":mode==="test"?"Test":"Off"}</dd><small>{hasLiveKeyPrefix?"rzp_live_ key set":keyPrefix==="rzp_test_"?"rzp_test_ key set":"Key prefix missing"}</small></div>
   <div><dt>Open batches</dt><dd>{open.length}</dd><small>{open.length>0?"Accepting applications":"No batches open"}</small></div>
   <div><dt>Class reminders</dt><dd>{remindersReady?"Ready":"Pending"}</dd><small>Email &amp; WhatsApp jobs</small></div>
  </dl>
  <div className="panel student-table-wrap am-table-wrap" role="region" tabIndex={0} aria-label="Launch checklist">
   <table className="student-table am-table"><thead><tr><th scope="col">Check</th><th scope="col">Status</th><th scope="col">Next step</th></tr></thead><tbody>
   {rows.map(r=><tr key={r.title}><th scope="row">{r.title}</th><td><StatusIndicator ok={r.ok} label={r.state}/></td><td>{r.detail}{r.link&&<small><a className="textlink" href={r.link}>Open settings</a></small>}</td></tr>)}
   <tr><th scope="row">Student access</th><td><strong>Check site sharing</strong></td><td>Verify that a non-owner can apply and see only their own records. Admin stays owner-only.</td></tr>
   </tbody></table>
  </div>
  <h3>Open batch setup</h3>
  <p>Link counts show configuration only. Check that your video provider lets enrolled students join and keeps links private. Add recordings as they become available.</p>
  {batches.length===0?<p>No batches are currently accepting applications.</p>:<div className="panel student-table-wrap am-table-wrap" role="region" tabIndex={0} aria-label="Open batch setup">
   <table className="student-table am-table"><thead><tr><th scope="col">Course &amp; batch</th><th scope="col">Published details</th><th scope="col">Timetable &amp; links</th><th scope="col">Settings</th></tr></thead><tbody>
   {batches.map(({course:c,sessions})=>{
    const timed=sessions.filter(s=>s.starts_at&&s.ends_at&&s.starts_at<s.ends_at).length;
    const live=sessions.filter(s=>s.live_url).length;
    const replay=sessions.filter(s=>s.replay_url).length;
    const announced=readBatchStart(c.schedule), first=sessions[0]?.starts_at;
    const needsLive=readDeliveryMode(c.mode).delivery!=="offline";
    return <tr key={c.slug}><th scope="row">{c.title}<small>{c.batch}</small></th>
     <td>{c.instructor||"Instructor not configured"}<small>{c.schedule} · {c.mode}</small><small>{priceText(c.feePaise)}</small></td>
     <td>{`${timed}/${sessions.length} sessions scheduled`}<small>{needsLive?live+"/"+sessions.length+" live links":"Live links optional for offline delivery"}</small><small>{`${replay}/${sessions.length} recordings added`}</small>
      {announced&&first&&announced!==first&&<small>Day 1 time differs from the published batch start.</small>}</td>
     <td><a className="textlink" href={adminTarget("class-schedule",{course:c.slug})}>Edit timetable</a><small><a className="textlink" href={adminTarget("batch-rules",{course:c.slug})}>Edit batch fee</a></small></td></tr>;
   })}
   </tbody></table>
  </div>}
 </section>;
}
