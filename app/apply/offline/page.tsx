import "../../support-data.css";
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
 const canPay=row.payment_state==="unpaid"&&row.review_state!=="declined";
 const notice=p.notice&&Object.hasOwn(notes,p.notice)?p.notice:"";
 return <Frame portalHeader={{role:"Student",path:"/student",signedIn:true}}><div className="wrap portal">
  <a className="textlink" href={"/application-status?ref="+encodeURIComponent(row.id)}>Back to application status</a>
  <section className="panel formpanel" aria-labelledby="offline-heading">
   <h1 id="offline-heading">Offline payment slip</h1>
   {notice&&<p role="status" className={notice==="invalid"?"error":"success"}>{notes[notice]}</p>}
   <dl className="receipt-details"><dt>Application reference</dt><dd className="ref">{row.id}</dd><dt>Amount due</dt><dd>₹{(row.amount/100).toFixed(2)}</dd></dl>
   {proofs.length>0&&<ul aria-label="Your slips">{proofs.map(x=><li key={x.id}>{x.reference}: {labels[x.status]??x.status}</li>)}</ul>}
   {!canPay?<p className="mutedbox">This application is not waiting for a payment.</p>
   :waiting?<p role="status" className="mutedbox">Your slip is waiting for review. You do not need to upload it again.</p>
   :<form method="post" action="/apply/offline/submit" encType="multipart/form-data" className="ax-form">
    <input type="hidden" name="ref" value={row.id}/>
    <label>Bank or UPI reference<input name="reference" required minLength={6} maxLength={40} autoComplete="off"/></label>
    <label>Payment slip (JPG, PNG, WebP or PDF, up to 4 MB)<input name="proof" type="file" required accept="image/jpeg,image/png,image/webp,application/pdf"/></label>
    <button className="btn primary" type="submit">Upload slip</button>
   </form>}
  </section>
 </div></Frame>;
}
