import "@/app/s3-public-apply.css";
import {cookies,headers} from "next/headers";
import {Frame} from "@/app/ui";
import {checkoutStatus,checkoutUrl,getBillingAddress} from "@/lib/billing";
import {hasClassAccess} from "@/lib/class-sessions";
import {cDayNumber} from "@/lib/courses";
import {db,getApplication,getCourses,getOwnedApplication} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {accessCookie,refPattern,reviewLabels} from "@/lib/form-workflows";
import {batchCode,courseIdFor} from "@/lib/ids";
import {requestIdentity,studentApplications} from "@/lib/portals";
import {publicCourseTitle} from "@/lib/programme";
import {expiredSeatChoice,studentPaymentNotices} from "@/lib/payment-lifecycle";
export const dynamic="force-dynamic";
export const metadata={title:"Application recovery",robots:{index:false,follow:false},referrer:"same-origin"};
const paymentLabel=(state:string)=>state==="paid"?"Payment verified":state==="test_paid"?"Test payment verified — no real fee collected":state==="waived"?"Fee waived — ₹0 (verified GL Bajaj student)":state==="refunded"?"Refunded":"Not paid";
export default async function ApplicationStatus({searchParams}:{searchParams:Promise<{ref?:string;error?:string}>}){
 const [p,cookieStore,reqHeaders]=await Promise.all([searchParams,cookies(),headers()]);
 const id=typeof p.ref==="string"&&refPattern.test(p.ref)?p.ref:"";
 const user=requestIdentity(reqHeaders);
 const [storedId,token]=(cookieStore.get(accessCookie)?.value??"").split(".");
 const receiptToken=id&&id===storedId&&token?token:undefined;
 const tokenRow=receiptToken?await getApplication(id,receiptToken):null;
 const row=tokenRow??(id&&user?await getOwnedApplication(id,user.id):null);
 const [courses,linked]=row||user?await Promise.all([getCourses(),!row&&user?studentApplications(user):Promise.resolve([])]):[[],[]];
 const courseMap=new Map(courses.map(c=>[c.slug,c]));
 const rowCourse=row?courseMap.get(row.slug):undefined;
 const rowIds=row?await Promise.all([courseIdFor(row.slug,rowCourse?.title??row.slug),batchCode(row.slug,row.batch,rowCourse?.title??row.slug)]):null;
 const legacyDay=!!row&&!!cDayNumber(row.slug);
 const enrolled=!!row&&!legacyDay&&hasClassAccess(row);
 const canContinue=!!row&&!legacyDay&&row.payment_state==="unpaid"&&row.review_state!=="declined";
 const [billing,checkout,offlineEnabled]=canContinue?await Promise.all([getBillingAddress(row.id),checkoutStatus(row),flagEnabled(db(),"offline_payment")]):[null,null,false];
 const notices=row&&!legacyDay?await studentPaymentNotices(row):[];
 const expired=row&&!legacyDay&&canContinue?await expiredSeatChoice(row):null;
 const linkedItems=await Promise.all(linked.map(async item=>{
  const c=courseMap.get(item.slug);
  const title=c?.title??item.slug;
  const [courseId,batchInfo]=await Promise.all([courseIdFor(item.slug,title),batchCode(item.slug,item.batch,title)]);
  return {item,title:c?publicCourseTitle(c):item.slug,courseId,batchId:batchInfo.code};
 }));
 const paymentDone=!!row&&(row.payment_state==="paid"||row.payment_state==="test_paid"||row.payment_state==="waived");
 const lookupForm=<form className="panel formpanel s3-card" action="/forms/status" method="post">
  {row&&<h2>Look up another application</h2>}
  {!row&&id&&<p className="mutedbox">Enter the private tracking code from your receipt to view status details for <strong className="s3-mono-val">{id}</strong>.</p>}
  <label>Application reference<input name="id" defaultValue={id} required maxLength={30} autoComplete="off" spellCheck={false}/></label>
  <label>Private tracking code<input type="password" name="code" required minLength={64} maxLength={64} autoComplete="off"/></label>
  <button className="btn primary">Open application</button><a className="textlink" href="/help">Get help recovering your application</a>
 </form>;
 return <Frame><section className="wrap s3-checkout-wrap prose">
  <div className="s3-checkout-head">
   <div><span className="eyebrow">STUDENT SUPPORT</span></div>
   <h1>{row?"Application status":"Recover an application"}</h1>
   <p>If your application is already linked, open it directly in your <a className="textlink" href="/student?view=applications">Student Portal</a>. Otherwise, use the reference and private code from your receipt. If you were sent here right after applying and never received a code, contact support with your reference. Do not submit a duplicate application.</p>
  </div>
  {p.error&&<p role="alert" className="error">{p.error==="notfound"?"That reference and tracking code did not match.":"Could not complete the request. Try again."}</p>}
  <div className="s3-two-col">
   <div className="s3-two-col-main">
    {row&&rowIds&&<div className="panel formpanel s3-card" aria-label="Application status">
     <div>
      <span className={"k-pill"+(row.review_state==="declined"?" danger":enrolled?"":" warn")}>{enrolled?"Seat confirmed":row.review_state==="declined"?"Declined":reviewLabels[row.review_state]??row.review_state}</span>
     </div>
     <h2>{rowCourse?publicCourseTitle(rowCourse):row.slug}</h2>
     <ol className="s3-timeline" aria-label="Application progress">
      <li data-state="done"><div className="s3-timeline-rail"><span className="s3-timeline-dot" aria-hidden="true">✓</span><span className="s3-timeline-line"/></div><div className="s3-timeline-body"><strong>Applied</strong><span className="s3-mono-val">{row.id}</span></div></li>
      <li data-state={row.review_state==="declined"?"danger":"done"}><div className="s3-timeline-rail"><span className="s3-timeline-dot" aria-hidden="true">{row.review_state==="declined"?"!":"✓"}</span><span className="s3-timeline-line"/></div><div className="s3-timeline-body"><strong>Review status</strong><span>{reviewLabels[row.review_state]??row.review_state}</span></div></li>
      {!legacyDay&&<li data-state={paymentDone?"done":row.payment_state==="refunded"?"danger":"current"}><div className="s3-timeline-rail"><span className="s3-timeline-dot" aria-hidden="true">{paymentDone?"✓":"•"}</span><span className="s3-timeline-line"/></div><div className="s3-timeline-body"><strong>Payment</strong><span>{paymentLabel(row.payment_state)}</span></div></li>}
      <li data-state={enrolled?"done":"todo"}><div className="s3-timeline-rail"><span className="s3-timeline-dot" aria-hidden="true">{enrolled?"✓":"•"}</span><span className="s3-timeline-line"/></div><div className="s3-timeline-body"><strong>Class access</strong><span>{enrolled?"Granted":"Not granted yet"}</span></div></li>
     </ol>
     <dl className="receipt-details">
      <dt>Application reference</dt><dd className="ref">{row.id}</dd>
      <dt>Course ID</dt><dd className="ref">{rowIds[0]}</dd>
      <dt>Batch ID</dt><dd className="ref">{rowIds[1].code}</dd>
      <dt>Review status</dt><dd>{reviewLabels[row.review_state]??row.review_state}</dd>
      {!legacyDay&&<><dt>Payment</dt><dd>{paymentLabel(row.payment_state)}</dd></>}
      <dt>Class access</dt><dd>{enrolled?"Granted":"Not granted yet"}</dd>
     </dl>
     {row&&expired&&<section className="mutedbox" aria-labelledby="seat-expired-heading">
      <h3 id="seat-expired-heading">Your seat hold ended</h3>
      <p>Your {expired.minutes} minute hold ended and no money was taken. {expired.seatFree?"A seat is open right now, but it is not held for you until you retry.":"The batch is full right now."}</p>
      <div className="actions">
       <a className="btn primary" href={checkoutUrl(billing?"payment":"billing",row.id)}>Retry payment (seat re-checked now)</a>
      </div>
      {expired.waitlist&&<form method="post" action="/waitlist/join" className="actions">
       <input type="hidden" name="slug" value={row.slug}/>
       <input type="hidden" name="name" value={row.name}/>
       <input type="hidden" name="email" value={row.email}/>
       <button className="btn secondary" type="submit">Join waitlist</button>
      </form>}
     </section>}
     {canContinue&&checkout&&!checkout.available&&<p className="mutedbox">{checkout.message}</p>}
     {notices.map(notice=><p key={notice.text} role={notice.tone} className={notice.tone==="alert"?"error":"mutedbox"}>{notice.text}</p>)}
     <div className="actions">
      <a className="btn primary" href={"/apply?ref="+encodeURIComponent(row.id)}>Open application receipt</a>
      {canContinue&&<a className="btn secondary" href={checkoutUrl(billing?"payment":"billing",row.id)}>{billing?"Continue to payment":"Add billing address"}</a>}
      {canContinue&&offlineEnabled&&<a className="btn secondary" href={"/apply/offline?ref="+encodeURIComponent(row.id)}>Pay offline (upload slip)</a>}
      {enrolled&&<a className="btn secondary" href={"/student?view=courses&course="+encodeURIComponent(row.id)}>Open my enrolled course</a>}
     </div>
    </div>}
    {!row&&linkedItems.length>0&&<section className="panel formpanel s3-card" aria-label="Your linked applications">
     <h2>Your linked applications</h2>
     <ul className="portal-checklist s3-linked-list">{linkedItems.map(({item,title,courseId,batchId})=><li key={item.id}>
      <strong>{title}</strong>
      <span><span className="s3-mono-val">{item.id}</span> · Course ID <span className="s3-mono-val">{courseId}</span> · Batch ID <span className="s3-mono-val">{batchId}</span> · {reviewLabels[item.review_state]??item.review_state} · {paymentLabel(item.payment_state)}</span>
      <div className="actions"><a className="textlink" href={"/application-status?ref="+encodeURIComponent(item.id)}>Check status</a><a className="textlink" href={"/apply?ref="+encodeURIComponent(item.id)}>Open receipt</a></div>
     </li>)}</ul>
    </section>}
    {!row&&lookupForm}
   </div>
   <aside className="s3-two-col-aside" aria-label="Recovery options">
    {row?lookupForm:<div className="s3-card s3-card-mint">
     <h3>Need help?</h3>
     <p>If your bank shows a debit or you lost your private tracking code, contact support with your application reference. Never pay twice for the same application.</p>
     <a className="btn secondary" href="/student?view=support">Open Student Support</a>
    </div>}
   </aside>
  </div>
 </section></Frame>;
}
