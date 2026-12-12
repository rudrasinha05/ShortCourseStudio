import {flagOn} from "@/lib/batch-operations";

// Shown under "applications closed" on a course page. Renders nothing while the waitlist_notify flag is off.
export async function WaitlistSlot({slug,status,result}:{slug:string;status:string;result?:string}){
  if(status!=="closed"||!await flagOn("waitlist_notify"))return null;
  const msg:Record<string,string>={joined:"You are on the waitlist. We will tell you if a seat opens.",already:"This email is already on the waitlist.",invalid:"Check your email address and try again."};
  return <section id="waitlist" className="k-waitlist-card" aria-labelledby="waitlist-heading">
   <div className="k-waitlist-head">
    <h3 id="waitlist-heading">Notify me</h3>
    <span className="k-pill muted">Waitlist</span>
   </div>
   <p className="k-waitlist-sub">Leave your name and email to get notified if a seat opens in this batch.</p>
   {result&&Object.hasOwn(msg,result)&&<p role="status" className={result==="invalid"?"error":"k-waitlist-msg"}>{msg[result]}</p>}
   <form method="post" action="/waitlist/join" className="k-waitlist-form">
    <input type="hidden" name="slug" value={slug}/>
    <label>Name<input name="name" autoComplete="name" maxLength={80} placeholder="Your full name"/></label>
    <label>Email<input type="email" name="email" autoComplete="email" required maxLength={160} placeholder="you@example.com"/></label>
    <button className="btn secondary" type="submit">Join the waitlist</button>
   </form>
  </section>;
}
