import "@/app/swarm4-ops.css";
import {Frame} from "@/app/ui";
import {getCourses,getSiteControls,paymentMode} from "@/lib/enrollment";

export const dynamic="force-dynamic";
export const metadata={
 title:"System status",
 description:"Current availability of Short Course Studio applications, payments, sign-in and live class links.",
};

export default async function StatusPage(){
 const [controls,courses]=await Promise.all([getSiteControls(),getCourses()]);
 const paused=!!controls.intake_paused;
 const mode=paymentMode();
 const openBatches=courses.filter(c=>c.visibility==="published"&&c.status==="open").length;
 const paymentLabel=paused?"Paused for update":mode==="live"?"Running":mode==="test"?"Test mode":"Not configured";
 const paymentTone=paused||!mode?"s4-chip s4-chip-warn":"s4-chip";

 return <Frame><section className="wrap s4-status-shell" aria-labelledby="status-heading">
  <div className="panel s4-status-hero">
   <h1 id="status-heading">{paused?"We will be back soon":"All systems running"}</h1>
   <p>{controls.announcement||(paused?"We are updating the site. Payments and new applications are paused so that nobody is charged by mistake.":"Applications, payments, sign-in and live class links are operating normally.")}</p>
   <div className="s4-inline-actions">
    <a className="btn secondary" href="/status">Check again</a>
    {!paused&&<a className="btn primary" href="/courses">Browse courses</a>}
   </div>
  </div>

  <div className="panel formpanel">
   <h2>System status</h2>
   <dl className="s4-dl">
    <dt>Website</dt>
    <dd><span className="s4-chip">Running</span></dd>
    <dt>Sign in</dt>
    <dd><span className="s4-chip">Running</span></dd>
    <dt>Payments</dt>
    <dd><span className={paymentTone}>{paymentLabel}</span></dd>
    <dt>New applications</dt>
    <dd><span className={paused?"s4-chip s4-chip-warn":"s4-chip"}>{paused?"Paused":openBatches>0?`${openBatches} open ${openBatches===1?"batch":"batches"}`:"Open when announced"}</span></dd>
    <dt>Class links</dt>
    <dd><span className="s4-chip">Running</span></dd>
   </dl>
   <p className="s4-sub">If you already paid, do not worry. Your payment will be matched automatically.</p>
  </div>
 </section></Frame>;
}
