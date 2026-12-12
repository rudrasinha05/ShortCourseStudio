import "../../admin-money-restyle.css";
import "../../s3-admin.css";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {db,isAdminIdentity} from "@/lib/enrollment";
import {FLAG_LABELS,FLAG_NAMES,MAX_SEAT_HOLD_MINUTES,MIN_SEAT_HOLD_MINUTES,readFlags} from "@/lib/feature-flags";
import {portalRoleHeader} from "@/lib/portal-session";
export const dynamic="force-dynamic";
export const metadata={title:"Feature flags",robots:{index:false,follow:false},referrer:"same-origin" as const};
const messages:Record<string,string>={saved:"Feature flags saved.",unchanged:"No flag changed."};

// Admin-only switches for new Swarm 2 features. Every switch starts OFF.
export default async function AdminFeatureFlags({searchParams}:{searchParams:Promise<{status?:string}>}){
 const h=await headers();
 if(h.get(portalRoleHeader)!=="admin"||!isAdminIdentity(h))redirect("/admin/login");
 const [flags,{status}]=await Promise.all([readFlags(db()),searchParams]);
 const enabledCount=FLAG_NAMES.filter(name=>flags[name]).length;
 return <Frame portalHeader={{role:"Admin",path:"/admin/payments/flags",signedIn:true}}><div className="wrap portal s3a-page-shell">
  <a className="textlink s3a-back-link" href="/admin?section=finance#finance-workspace">Back to Finance</a>
  <div className="s3a-page-head">
   <div className="s3a-page-head-copy">
    <span className="s3a-badge">Admin controls</span>
    <h1 id="feature-flags-heading">Feature flags</h1>
    <p>New features stay hidden until switched on here. Every change is saved in the change history.</p>
   </div>
   <span className={enabledCount>0?"s3a-badge":"s3a-badge s3a-badge--muted"}>{enabledCount} of {FLAG_NAMES.length} enabled</span>
  </div>
  <section className="panel formpanel am-card s3a-card" aria-labelledby="feature-flags-heading">
   {status&&Object.hasOwn(messages,status)&&<p role="status" className="success">{messages[status]}</p>}
   <form className="formpanel" method="post" action="/admin/payments/flags/save">
    <fieldset className="admin-filters s3a-flag-grid">
     <legend>Features</legend>
     {FLAG_NAMES.map(name=><label className="s3a-flag-item" key={name}><input type="checkbox" name={name} defaultChecked={flags[name]}/> <span className="s3a-flag-item-text"><span>{FLAG_LABELS[name]}</span><small className="am-mono">{name}</small></span></label>)}
    </fieldset>
    <label>Seat hold minutes<input type="number" name="seat_hold_minutes" min={MIN_SEAT_HOLD_MINUTES} max={MAX_SEAT_HOLD_MINUTES} step={1} defaultValue={flags.seat_hold_minutes} required/></label>
    <button className="btn primary">Save feature flags</button>
   </form>
  </section>
 </div></Frame>;
}
