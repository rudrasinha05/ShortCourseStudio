import "../../s3-admin.css";
import "../../admin-money-restyle.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {db,isPortalAdmin} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {AdminRefundsView} from "../refunds-view";

export const dynamic="force-dynamic";
export const metadata={title:"Admin: refunds",robots:{index:false,follow:false},referrer:"same-origin" as const};

export default async function AdminRefundsPage({searchParams}:{searchParams:Promise<{financeMessage?:string}>}){
 if(!await flagEnabled(db(),"refund_flow"))notFound();
 const h=await headers();
 if(!isPortalAdmin(h))redirect("/admin/login");
 const p=await searchParams;
 return <Frame portalHeader={{role:"Admin",path:"/admin/payments/refunds",signedIn:true}}>
  <div className="wrap portal s3a-page-shell">
   <a className="textlink s3a-back-link" href="/admin?section=finance#finance-workspace">← Back to Finance</a>
   <AdminRefundsView returnTo="/admin/payments/refunds" financeMessage={p.financeMessage}/>
  </div>
 </Frame>;
}
