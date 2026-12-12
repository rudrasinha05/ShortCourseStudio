import "../../admin/admin-money-restyle.css";
import "../../admin/reports.css";
import "@/app/s3-faculty-staff.css";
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
 const grossTotal=rows.reduce((n,s)=>n+s.gross_paise,0);
 const tdsTotal=rows.reduce((n,s)=>n+s.tds_paise,0);
 const netTotal=rows.reduce((n,s)=>n+s.net_paise,0);
 return <Frame portalHeader={{role:"Faculty",path:"/faculty/payout-statement",signedIn:true}}><div className="wrap portal rp-stack k-fs-payout-page">
  <div className="k-fs-back-row"><a className="textlink rp-skip" href="/faculty?view=income">Back to Income</a></div>
  <header className="k-fs-page-head">
   <div>
    <span className="k-fs-chip">Faculty payouts</span>
    <h1 id="ps-h">Payout statements</h1>
    <p className="k-fs-sub">{faculty.name} · {rows.length} approved {rows.length===1?"statement":"statements"}</p>
   </div>
  </header>
  <ul className="k-fs-stat-grid" aria-label="Payout statement totals">
   <li className="k-fs-stat-card"><span className="k-fs-stat-label">Approved statements</span><strong className="k-fs-stat-value">{rows.length}</strong><span className="k-fs-stat-hint">Issued to your profile</span></li>
   <li className="k-fs-stat-card"><span className="k-fs-stat-label">Gross amount</span><strong className="k-fs-stat-value">Rs {formatRupees(grossTotal)}</strong><span className="k-fs-stat-hint">Before TDS</span></li>
   <li className="k-fs-stat-card"><span className="k-fs-stat-label">Tax deducted (TDS)</span><strong className="k-fs-stat-value">Rs {formatRupees(tdsTotal)}</strong><span className="k-fs-stat-hint">Deducted at source</span></li>
   <li className="k-fs-stat-card"><span className="k-fs-stat-label">Net payable</span><strong className="k-fs-stat-value">Rs {formatRupees(netTotal)}</strong><span className="k-fs-stat-hint ok">Approved net total</span></li>
  </ul>
  <div className="k-fs-two-col">
   <section className="panel formpanel am-card k-fs-table-card" aria-labelledby="ps-h">
    <div className="k-fs-table-card-head">
     <h2>Approved statements</h2>
     <p className="rp-note">Each statement shows the amount paid, tax deducted at source (TDS) and the net amount. Your bank details are not shown here.</p>
    </div>
    <div className="tablewrap"><table className="rp-table"><caption className="rp-note">Approved statements for {faculty.name}</caption><thead><tr><th scope="col">Reference</th><th scope="col">Batch</th><th scope="col" className="num">Gross</th><th scope="col" className="num">TDS</th><th scope="col" className="num">Net</th><th scope="col">Date</th></tr></thead><tbody>
     {rows.length?rows.map(s=><tr key={s.id}><td className="k-fs-mono">{s.reference}</td><td>{s.slug} / {s.batch}</td><td className="num">Rs {formatRupees(s.gross_paise)}</td><td className="num">Rs {formatRupees(s.tds_paise)} ({(s.tds_bps/100).toFixed(2)}%)</td><td className="num"><strong>Rs {formatRupees(s.net_paise)}</strong></td><td>{s.issued_at.slice(0,10)}</td></tr>):<tr><td colSpan={6}>No approved statements yet.</td></tr>}
    </tbody></table></div>
   </section>
   <aside className="k-fs-aside-stack" aria-label="Statement status guide">
    <div className="k-fs-card">
     <h2>Statement status</h2>
     <ol className="k-fs-timeline">
      <li data-step="done"><div className="k-fs-timeline-rail"><span className="k-fs-timeline-dot">✓</span><span className="k-fs-timeline-line"/></div><div className="k-fs-timeline-body"><strong>Calculated from paid ledger</strong><span>Gross, TDS rate and net amount computed to the paisa.</span></div></li>
      <li data-step="done"><div className="k-fs-timeline-rail"><span className="k-fs-timeline-dot">✓</span><span className="k-fs-timeline-line"/></div><div className="k-fs-timeline-body"><strong>Approved by administrator</strong><span>Draft statements stay private until approved.</span></div></li>
      <li data-step={rows.length?"done":"active"}><div className="k-fs-timeline-rail"><span className="k-fs-timeline-dot">{rows.length?"✓":"•"}</span><span className="k-fs-timeline-line"/></div><div className="k-fs-timeline-body"><strong>Visible in your portal</strong><span>{rows.length?"Latest issued "+rows[0].issued_at.slice(0,10):"Appears here once approved"}</span></div></li>
     </ol>
    </div>
    <div className="k-fs-mint-callout">
     <strong>Bank details kept separate</strong>
     Your encrypted payout bank account is managed under Income and is never printed on statement tables.
    </div>
   </aside>
  </div>
 </div></Frame>;
}
