import "../../admin-money-restyle.css";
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
 return <Frame portalHeader={{role:"Admin",path:"/admin/payments/flags",signedIn:true}}><div className="wrap portal">
  <a className="textlink" href="/admin?section=finance#finance-workspace">Back to Finance</a>
  <section className="panel formpanel am-card" aria-labelledby="feature-flags-heading">
   <h1 id="feature-flags-heading">Feature flags</h1>
   <p>New features stay hidden until switched on here. Every change is saved in the change history.</p>
   {status&&Object.hasOwn(messages,status)&&<p role="status" className="success">{messages[status]}</p>}
   <form className="formpanel" method="post" action="/admin/payments/flags/save">
    <fieldset className="admin-filters">
     <legend>Features</legend>
     {FLAG_NAMES.map(name=><label key={name}><input type="checkbox" name={name} defaultChecked={flags[name]}/> {FLAG_LABELS[name]} <small className="am-mono">{name}</small></label>)}
    </fieldset>
    <label>Seat hold minutes<input type="number" name="seat_hold_minutes" min={MIN_SEAT_HOLD_MINUTES} max={MAX_SEAT_HOLD_MINUTES} step={1} defaultValue={flags.seat_hold_minutes} required/></label>
    <button className="btn primary">Save feature flags</button>
   </form>
  </section>
 </div></Frame>;
}
