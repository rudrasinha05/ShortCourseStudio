import "../../admin/admin-money-restyle.css";
import "../../admin/reports.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {db} from "@/lib/enrollment";
import {facultyAccess} from "@/lib/faculty-auth";
import {flagEnabled} from "@/lib/feature-flags";
import {facultyFor} from "@/lib/portals";
import {facultyStatements,formatRupees} from "@/lib/reports-insights";

export const dynamic="force-dynamic";
export const metadata={title:"Payout statements",robots:{index:false,follow:false},referrer:"same-origin" as const};

// A faculty member sees only their own approved statements. The faculty id always comes from the signed-in profile.
export default async function FacultyPayoutStatement(){
 const h=await headers(),d=db();
 if(!await flagEnabled(d,"payout_tds_statements"))notFound();
 const {identity}=await facultyAccess(h);
 const faculty=identity?await facultyFor(identity):null;
 if(!faculty)redirect("/faculty/login");
 const rows=await facultyStatements(d,faculty.id);
 return <Frame portalHeader={{role:"Faculty",path:"/faculty/payout-statement",signedIn:true}}><div className="wrap portal rp-stack">
  <a className="textlink rp-skip" href="/faculty?view=income">Back to Income</a>
  <section className="panel formpanel am-card" aria-labelledby="ps-h">
   <h1 id="ps-h">Payout statements</h1>
   <p className="rp-note">Each statement shows the amount paid, tax deducted at source (TDS) and the net amount. Your bank details are not shown here.</p>
   <div className="tablewrap"><table className="rp-table"><caption className="rp-note">Approved statements for {faculty.name}</caption><thead><tr><th scope="col">Reference</th><th scope="col">Batch</th><th scope="col" className="num">Gross</th><th scope="col" className="num">TDS</th><th scope="col" className="num">Net</th><th scope="col">Date</th></tr></thead><tbody>
    {rows.length?rows.map(s=><tr key={s.id}><td>{s.reference}</td><td>{s.slug} / {s.batch}</td><td className="num">Rs {formatRupees(s.gross_paise)}</td><td className="num">Rs {formatRupees(s.tds_paise)} ({(s.tds_bps/100).toFixed(2)}%)</td><td className="num">Rs {formatRupees(s.net_paise)}</td><td>{s.issued_at.slice(0,10)}</td></tr>):<tr><td colSpan={6}>No approved statements yet.</td></tr>}
   </tbody></table></div>
  </section>
 </div></Frame>;
}
