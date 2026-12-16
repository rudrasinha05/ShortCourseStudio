import {db,enrolledSql,paidStatesSql} from "@/lib/enrollment";
import "./overview-charts.css";

const dayKey=(t:number)=>new Date(t+19800000).toISOString().slice(0,10);
const short=(k:string)=>new Date(k+"T00:00:00Z").toLocaleDateString("en-IN",{day:"numeric",month:"short",timeZone:"UTC"});

/** Small, dependency-free SVG charts for the admin Overview. All numbers come straight from the applications table. */
export async function OverviewCharts(){
// Rendered per request, so reading the clock is safe.
 // eslint-disable-next-line react-hooks/purity
 const d=db(),now=Date.now(),since=new Date(now-14*86400000).toISOString();
 const [daily,funnel,mix]=await Promise.all([
  d.prepare("SELECT created_at FROM applications WHERE created_at>=?").bind(since).all<{created_at:string}>(),
  d.prepare(`SELECT COUNT(*) AS total,
   SUM(CASE WHEN review_state='accepted' THEN 1 ELSE 0 END) AS accepted,
   SUM(CASE WHEN ${enrolledSql()} THEN 1 ELSE 0 END) AS enrolled,
   SUM(CASE WHEN payment_state IN (${paidStatesSql()},'waived') THEN 1 ELSE 0 END) AS paid FROM applications`).first<{total:number;accepted:number|null;enrolled:number|null;paid:number|null}>(),
  d.prepare(`SELECT SUM(CASE WHEN payment_state IN (${paidStatesSql()}) THEN 1 ELSE 0 END) AS paid,
   SUM(CASE WHEN payment_state='waived' THEN 1 ELSE 0 END) AS waived,
   SUM(CASE WHEN payment_state='unpaid' AND review_state<>'declined' THEN 1 ELSE 0 END) AS unpaid,
   SUM(CASE WHEN review_state='declined' THEN 1 ELSE 0 END) AS declined FROM applications`).first<{paid:number|null;waived:number|null;unpaid:number|null;declined:number|null}>(),
 ]);
 const days:{k:string;n:number}[]=[];
 for(let i=13;i>=0;i--)days.push({k:dayKey(now-i*86400000),n:0});
 for(const r of daily.results){const k=dayKey(new Date(r.created_at).getTime());const x=days.find(y=>y.k===k);if(x)x.n++;}
 const maxDay=Math.max(1,...days.map(x=>x.n)),total14=days.reduce((a,b)=>a+b.n,0);
 const f=[["Applied",funnel?.total??0],["Accepted",funnel?.accepted??0],["Enrolled",funnel?.enrolled??0],["Paid or waived",funnel?.paid??0]] as const;
 const fMax=Math.max(1,f[0][1]);
 const slices=[{l:"Paid",n:mix?.paid??0,c:"var(--accent)"},{l:"Fee waived",n:mix?.waived??0,c:"var(--marigold)"},{l:"Unpaid",n:mix?.unpaid??0,c:"var(--line-strong)"},{l:"Declined",n:mix?.declined??0,c:"var(--danger-ink)"}];
 const sum=slices.reduce((a,b)=>a+b.n,0),R=44,C=2*Math.PI*R;
 let off=0;
 return <section className="portal-section ovc" aria-labelledby="ovc-title"><h2 id="ovc-title">Insights</h2>
  <div className="ovc-grid">
   <figure className="panel ovc-card ovc-wide"><figcaption><strong>Applications, last 14 days</strong><span>{total14} total</span></figcaption>
    <svg viewBox="0 0 420 150" role="img" aria-label={"Applications per day for the last 14 days. "+total14+" in total."}>
     {[0.25,0.5,0.75,1].map(g=><line key={g} x1="0" x2="420" y1={120-g*100} y2={120-g*100} className="ovc-grid-line"/>)}
     {days.map((x,i)=>{const h=Math.round((x.n/maxDay)*100);return <g key={x.k}><rect x={i*30+5} y={120-h} width="20" height={Math.max(h,x.n?2:0)} rx="3" className="ovc-bar"><title>{short(x.k)}: {x.n}</title></rect>{x.n>0&&<text x={i*30+15} y={116-h} textAnchor="middle" className="ovc-val">{x.n}</text>}{(13-i)%2===0&&<text x={i*30+15} y="140" textAnchor="middle" className="ovc-lbl">{short(x.k).replace(" ","\u00a0")}</text>}</g>;})}
    </svg>
    {total14===0&&<p className="ovc-empty">No applications in the last 14 days.</p>}
   </figure>
   <figure className="panel ovc-card"><figcaption><strong>Student journey</strong><span>Applied to paid</span></figcaption>
    <ul className="ovc-funnel">{f.map(([l,n])=><li key={l}><span>{l}</span><div className="ovc-track"><i style={{width:Math.max(n?4:0,Math.round(n/fMax*100))+"%"}}/></div><b>{n}</b></li>)}</ul>
   </figure>
   <figure className="panel ovc-card"><figcaption><strong>Payment mix</strong><span>{sum} applications</span></figcaption>
    <div className="ovc-donut">
     <svg viewBox="0 0 120 120" role="img" aria-label={"Payment mix: "+slices.map(s=>s.l+" "+s.n).join(", ")}>
      <circle cx="60" cy="60" r={R} fill="none" stroke="var(--line)" strokeWidth="16"/>
      {sum>0&&slices.filter(s=>s.n>0).map(s=>{const len=s.n/sum*C;const el=<circle key={s.l} cx="60" cy="60" r={R} fill="none" stroke={s.c} strokeWidth="16" strokeDasharray={len+" "+(C-len)} strokeDashoffset={-off} transform="rotate(-90 60 60)"><title>{s.l}: {s.n}</title></circle>;off+=len;return el;})}
      <text x="60" y="58" textAnchor="middle" className="ovc-big">{sum}</text><text x="60" y="73" textAnchor="middle" className="ovc-lbl">total</text>
     </svg>
     <ul>{slices.map(s=><li key={s.l}><i style={{background:s.c}}/>{s.l}<b>{s.n}</b></li>)}</ul>
    </div>
   </figure>
  </div>
 </section>;
}
