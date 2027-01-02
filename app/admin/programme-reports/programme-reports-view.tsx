import "../admin-money-restyle.css";
import "../reports.css";
import "@/app/swarm4-ops.css";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {db} from "@/lib/enrollment";
import {parseFilters,programmeReport,reportScope,rupees,payFilters} from "@/lib/programme-reports";

type Base="/admin/programme-reports"|"/staff/programme-reports";
const L=(s:string)=>s.replace(/-/g," ").replace(/^./,c=>c.toUpperCase());

export async function ProgrammeReportsView({searchParams,base}:{searchParams:Promise<Record<string,string|undefined>>;base:Base}){
 const h=await headers(),scope=await reportScope(h);
 if(!scope)redirect(base==="/staff/programme-reports"?"/login?return_to=%2Fstaff":"/admin/login");
 const f=parseFilters(await searchParams),r=await programmeReport(db(),scope,f);
 const qs=new URLSearchParams(Object.entries(f).filter(([,v])=>v)).toString();
 const instructors=(await db().prepare("SELECT id,name FROM faculty_profiles ORDER BY name LIMIT 300").all<{id:string;name:string}>().catch(()=>({results:[]}))).results;
 const tile=(label:string,value:string|number,note?:string)=><li key={label}><strong>{value}</strong><span>{label}{note?" · "+note:""}</span></li>;
 const m=r.money,x=r.remuneration;
 return <Frame portalHeader={{role:base==="/admin/programme-reports"?"Admin":"Staff",path:base,signedIn:true}}><div className="wrap portal rp-stack">
  <a className="textlink rp-skip" href={base==="/admin/programme-reports"?"/admin":"/staff"}>Back</a>
  <h1>Programme-wise reports</h1>
  <p className="rp-note">{scope.all?"All programmes.":"Only your own programme"+(scope.programmes.length===1?"":"s")+": "+scope.programmes.join(", ")+"."} Gross collections are money received; net collections are gross minus processed refunds.</p>
  <section className="panel formpanel am-card" aria-labelledby="pr-filter-h"><h2 id="pr-filter-h">Filters</h2>
   <form className="rp-row" method="get" action={base}>
    <label>Programme<select name="programme" defaultValue={f.programme}><option value="">All</option>{r.programmeList.map(p=><option key={p.slug} value={p.slug}>{p.name}</option>)}</select></label>
    <label>Course<input name="course" defaultValue={f.course} maxLength={100} placeholder="course slug"/></label>
    <label>Batch<input name="batch" defaultValue={f.batch} maxLength={100}/></label>
    <label>Instructor<select name="instructor" defaultValue={f.instructor}><option value="">All</option>{instructors.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
    <label>From (IST)<input type="date" name="from" defaultValue={f.from}/></label>
    <label>To (IST)<input type="date" name="to" defaultValue={f.to}/></label>
    <label>Payment<select name="pay" defaultValue={f.pay}><option value="">Any</option>{payFilters.map(p=><option key={p} value={p}>{L(p)}</option>)}</select></label>
    <label>Course status<select name="courseStatus" defaultValue={f.courseStatus}><option value="">Any</option>{["open","soon","closed"].map(p=><option key={p} value={p}>{L(p)}</option>)}</select></label>
    <button className="btn primary rp-btn">Apply</button> <a className="btn rp-btn" href={base}>Clear</a>
   </form>
  </section>
  <section className="panel formpanel am-card" aria-labelledby="pr-sum-h"><h2 id="pr-sum-h">Summary</h2>
   <ul className="rp-stats">
    {tile("Programmes",r.programmes.total,r.programmes.active+" active")}
    {tile("Courses",r.courses.total,r.courses.active+" active")}
    {tile("Applications",r.applications)}
    {tile("Paid enrollments",r.paidEnrollments,r.waivedEnrollments+" waived")}
    {tile("Batches running",r.batches.active)}{tile("Batches completed",r.batches.completed)}
    {r.experts&&tile("Experts registered",r.experts.registered,r.experts.approved+" approved")}
    {tile("Course completion",r.completion.percent===null?"n/a":r.completion.percent+"%",r.completion.passed+" of "+r.completion.enrolled+" enrolled")}
    {tile("Certificates issued",r.completion.certificates)}
   </ul></section>
  <section className="panel formpanel am-card" aria-labelledby="pr-money-h"><h2 id="pr-money-h">Collections</h2>
   <ul className="rp-stats">{tile("Gross collections","Rs "+rupees(m.grossPaise))}{tile("Refunds processed","Rs "+rupees(m.refundPaise))}{tile("Net collections","Rs "+rupees(m.netPaise))}</ul></section>
  <section className="panel formpanel am-card" aria-labelledby="pr-exp-h"><h2 id="pr-exp-h">Expert remuneration</h2>
   <p className="rp-note">Agreed amount covers approved fixed terms only{x.percentTerms?"; "+x.percentTerms+" percentage term(s) are not converted to money here":""}. Earned and paid come from instructor assignments.</p>
   <ul className="rp-stats">{tile("Agreed (fixed terms)","Rs "+rupees(x.agreedPaise))}{tile("Adjustments","Rs "+rupees(x.adjustmentsPaise))}{tile("Earned","Rs "+rupees(x.earnedPaise))}{tile("Payouts completed","Rs "+rupees(x.paidPaise))}{tile("Payouts outstanding","Rs "+rupees(x.outstandingPaise))}</ul></section>
  <section className="panel formpanel am-card" aria-labelledby="pr-rows-h"><h2 id="pr-rows-h">By course</h2>
   <div className="rp-row"><a className="btn rp-btn" href={base+"/export"+(qs?"?"+qs:"")}>Download CSV</a></div>
   <div className="tablewrap" tabIndex={0} role="region" aria-label="Per-course figures"><table className="rp-table"><caption className="rp-note">Per-course figures for the filters above</caption>
    <thead><tr><th scope="col">Programme</th><th scope="col">Course</th><th scope="col">Status</th><th scope="col" className="num">Applications</th><th scope="col" className="num">Paid</th><th scope="col" className="num">Gross</th><th scope="col" className="num">Refunds</th><th scope="col" className="num">Net</th><th scope="col" className="num">Passed</th><th scope="col" className="num">Certificates</th></tr></thead>
    <tbody>{r.rows.length?r.rows.map(c=><tr key={c.slug}><td>{c.programme}</td><td>{c.title}<br/><small>{c.slug}</small></td><td>{L(c.status)}</td><td className="num">{c.applications}</td><td className="num">{c.paidEnrollments}</td><td className="num">{rupees(c.grossPaise)}</td><td className="num">{rupees(c.refundPaise)}</td><td className="num">{rupees(c.netPaise)}</td><td className="num">{c.passed}</td><td className="num">{c.certificates}</td></tr>):<tr><td colSpan={10}>No courses match.</td></tr>}</tbody></table></div>
  </section>
 </div></Frame>;
}
