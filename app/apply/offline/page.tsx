import "../../support-data.css";
import "@/app/s3-public-apply.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {db,getOwnedApplication} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {studentFrom} from "@/lib/support-data-http";
import {offlineProofsFor,refPattern} from "@/lib/student-missing";
export const dynamic="force-dynamic";
export const metadata={title:"Offline payment slip",robots:{index:false,follow:false}};
const notes:Record<string,string>={saved:"Your payment slip was received. The team will verify it.",exists:"A slip for this application is already waiting for review.",invalid:"Check the reference and attach a JPG, PNG, WebP or PDF slip up to 4 MB."};
const labels:Record<string,string>={submitted:"Waiting for review",approved:"Verified",rejected:"Declined"};

export default async function OfflinePayment({searchParams}:{searchParams:Promise<{ref?:string;notice?:string}>}){
 if(!await flagEnabled(db(),"offline_payment"))notFound();
 const [p,h]=await Promise.all([searchParams,headers()]);
 const user=studentFrom(h);
 if(!user)redirect("/login?return_to=%2Fstudent");
 const row=p.ref&&refPattern.test(p.ref)?await getOwnedApplication(p.ref,user.id):null;
 if(!row)redirect("/student?view=applications");
 const proofs=await offlineProofsFor(row.id);
 const waiting=proofs.some(x=>x.status==="submitted");
 const approved=proofs.some(x=>x.status==="approved");
 const canPay=row.payment_state==="unpaid"&&row.review_state!=="declined";
 const notice=p.notice&&Object.hasOwn(notes,p.notice)?p.notice:"";
 const latest=proofs[0];
 const statusBadge=approved?{cls:"k-pill",label:"Verified"}:waiting?{cls:"k-pill warn",label:"Waiting for review"}:latest?.status==="rejected"?{cls:"k-pill danger",label:"Declined — upload a new slip"}:{cls:"k-pill muted",label:canPay?"Awaiting slip":"Closed"};
 return <Frame portalHeader={{role:"Student",path:"/student",signedIn:true}}><section className="wrap s3-checkout-wrap prose">
  <a className="textlink" href={"/application-status?ref="+encodeURIComponent(row.id)}>← Back to application status</a>
  <div className="s3-checkout-head">
   <div><span className="k-step-pill">Offline payment verification</span></div>
   <h1 id="offline-heading">Offline payment slip</h1>
   <p>Application <span className="s3-mono-val">{row.id}</span> · Upload your bank transfer or office payment receipt so staff can verify it.</p>
  </div>
  {notice&&<p role="status" className={notice==="invalid"?"error":"success"}>{notes[notice]}</p>}
  <div className="s3-two-col">
   <div className="s3-two-col-main">
    <section className="panel formpanel s3-card" aria-labelledby="offline-steps-h">
     <h2 id="offline-steps-h">How offline verification works</h2>
     <ol className="s3-timeline" aria-label="Offline payment steps">
      <li data-state="done"><div className="s3-timeline-rail"><span className="s3-timeline-dot" aria-hidden="true">1</span><span className="s3-timeline-line"/></div><div className="s3-timeline-body"><strong>Pay the course fee of ₹{(row.amount/100).toFixed(2)}</strong><span>Transfer to the organiser account or pay at the college office and note your UTR or receipt reference.</span></div></li>
      <li data-state={waiting||approved?"done":"current"}><div className="s3-timeline-rail"><span className="s3-timeline-dot" aria-hidden="true">2</span><span className="s3-timeline-line"/></div><div className="s3-timeline-body"><strong>Upload a clear photo or PDF slip</strong><span>Accepted formats: JPG, PNG, WebP or PDF up to 4 MB.</span></div></li>
      <li data-state={approved?"done":"todo"}><div className="s3-timeline-rail"><span className="s3-timeline-dot" aria-hidden="true">3</span><span className="s3-timeline-line"/></div><div className="s3-timeline-body"><strong>Staff verifies and grants class access</strong><span>Your application status updates as soon as verification is complete.</span></div></li>
     </ol>
     {!canPay?<p className="mutedbox">This application is not waiting for a payment.</p>
     :waiting?<p role="status" className="mutedbox">Your slip is waiting for review. You do not need to upload it again.</p>
     :<form method="post" action="/apply/offline/submit" encType="multipart/form-data" className="ax-form">
      <input type="hidden" name="ref" value={row.id}/>
      <label>Bank or UPI reference<input name="reference" required minLength={6} maxLength={40} autoComplete="off" placeholder="e.g. UTR or bank transaction ID"/></label>
      <label>Payment slip (JPG, PNG, WebP or PDF, up to 4 MB)<input name="proof" type="file" required accept="image/jpeg,image/png,image/webp,application/pdf"/></label>
      <button className="btn primary" type="submit">Upload slip</button>
     </form>}
    </section>
   </div>
   <aside className="s3-two-col-aside" aria-label="Payment summary and submitted slips">
    <div className="s3-card">
     <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap"}}>
      <h2 style={{margin:0}}>Payment summary</h2>
      <span className={statusBadge.cls}>{statusBadge.label}</span>
     </div>
     <dl className="receipt-details">
      <dt>Application reference</dt><dd className="ref">{row.id}</dd>
      <dt>Amount due</dt><dd>₹{(row.amount/100).toFixed(2)}</dd>
     </dl>
     <p style={{margin:0,fontSize:13,color:"var(--k-muted)"}}>Your seat is not held while waiting for offline verification. Use online checkout if seats are filling quickly.</p>
    </div>
    {proofs.length>0&&<div className="s3-card s3-card-tinted">
     <h2>Your uploaded slips</h2>
     <ul className="portal-checklist" aria-label="Your slips">{proofs.map(x=><li key={x.id}><strong className="s3-mono-val">{x.reference}</strong><span>{labels[x.status]??x.status}</span></li>)}</ul>
    </div>}
   </aside>
  </div>
 </section></Frame>;
}
