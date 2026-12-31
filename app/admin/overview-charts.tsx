import {db,enrolledSql,paidStatesSql} from "@/lib/enrollment";
import "./overview-charts.css";

const DAY=86400000;
const dayKey=(t:number)=>new Date(t+19800000).toISOString().slice(0,10);
const short=(k:string)=>new Date(k+"T00:00:00Z").toLocaleDateString("en-IN",{day:"numeric",month:"short",timeZone:"UTC"});
const rupees=(paise:number)=>"₹"+Math.round(paise/100).toLocaleString("en-IN");
const series=(n:number,now:number)=>Array.from({length:n},(_,i)=>({k:dayKey(now-(n-1-i)*DAY),n:0}));
// Per-day totals come from SQL (one small row per day), never one row per application or account.
const fillDays=(s:{k:string;n:number}[],rows:{k:string;n:number}[])=>{rows.forEach(r=>{const x=s.find(y=>y.k===r.k);if(x)x.n+=r.n;});return s;};
const istDay=(col:string)=>`strftime('%Y-%m-%d',datetime(${col},'+330 minutes'))`;
type Slice={l:string;n:number;c:string};

function Bars({data,label,money}:{data:{k:string;n:number}[];label:string;money?:boolean}){
 const max=Math.max(1,...data.map(x=>x.n)),W=420,step=W/data.length,bw=Math.max(4,step-8);
 const every=data.length>16?5:2;
 return <svg viewBox="0 0 420 150" role="img" aria-label={label}>
  {[0.25,0.5,0.75,1].map(g=><line key={g} x1="0" x2="420" y1={120-g*100} y2={120-g*100} className="ovc-grid-line"/>)}
  {data.map((x,i)=>{const h=Math.round(x.n/max*100);return <g key={x.k}><rect x={i*step+(step-bw)/2} y={120-h} width={bw} height={Math.max(h,x.n?2:0)} rx="2.5" className="ovc-bar"><title>{`${short(x.k)}: ${money?rupees(x.n):x.n}`}</title></rect>
   {x.n>0&&data.length<=16&&<text x={i*step+step/2} y={116-h} textAnchor="middle" className="ovc-val">{money?Math.round(x.n/100):x.n}</text>}
   {(data.length-1-i)%every===0&&<text x={i*step+step/2} y="140" textAnchor="middle" className="ovc-lbl">{short(x.k).replace(" ","\u00a0")}</text>}</g>;})}
 </svg>;
}
function Line({data,label,money}:{data:{k:string;n:number}[];label:string;money?:boolean}){
 const max=Math.max(1,...data.map(x=>x.n)),W=420,step=W/(data.length-1||1);
 const pts=data.map((x,i)=>[i*step,120-x.n/max*100] as const);
 const path=pts.map(([x,y],i)=>(i?"L":"M")+x.toFixed(1)+" "+y.toFixed(1)).join(" ");
 return <svg viewBox="0 0 420 150" role="img" aria-label={label}>
  {[0.25,0.5,0.75,1].map(g=><line key={g} x1="0" x2="420" y1={120-g*100} y2={120-g*100} className="ovc-grid-line"/>)}
  <path d={path+" L420 120 L0 120 Z"} className="ovc-area"/><path d={path} className="ovc-line"/>
  {pts.map(([x,y],i)=>data[i].n>0&&<circle key={i} cx={x} cy={y} r="2.6" className="ovc-dot"><title>{`${short(data[i].k)}: ${money?rupees(data[i].n):data[i].n}`}</title></circle>)}
  {data.map((x,i)=>(data.length-1-i)%7===0&&<text key={x.k} x={Math.min(Math.max(i*step,14),406)} y="140" textAnchor="middle" className="ovc-lbl">{short(x.k).replace(" ","\u00a0")}</text>)}
 </svg>;
}
function Donut({slices,center,sub}:{slices:Slice[];center?:string;sub?:string}){
 const sum=slices.reduce((a,b)=>a+b.n,0),R=44,C=2*Math.PI*R;let off=0;
 return <div className="ovc-donut">
  <svg viewBox="0 0 120 120" role="img" aria-label={slices.map(s=>s.l+" "+s.n).join(", ")}>
   <circle cx="60" cy="60" r={R} fill="none" stroke="var(--line)" strokeWidth="16"/>
   {sum>0&&slices.filter(s=>s.n>0).map(s=>{const len=s.n/sum*C;const el=<circle key={s.l} cx="60" cy="60" r={R} fill="none" stroke={s.c} strokeWidth="16" strokeDasharray={len+" "+(C-len)} strokeDashoffset={-off} transform="rotate(-90 60 60)"><title>{`${s.l}: ${s.n}`}</title></circle>;off+=len;return el;})}
   <text x="60" y="58" textAnchor="middle" className="ovc-big">{center??sum}</text><text x="60" y="73" textAnchor="middle" className="ovc-lbl">{sub??"total"}</text>
  </svg>
  <ul>{slices.map(s=><li key={s.l}><i style={{background:s.c}}/>{s.l}<b>{s.n}</b></li>)}</ul>
 </div>;
}
function HBars({rows,empty}:{rows:{l:string;a:number;b?:number;note?:string}[];empty:string}){
 if(!rows.length)return <p className="ovc-empty">{empty}</p>;
 const max=Math.max(1,...rows.map(r=>Math.max(r.a,r.b??0)));
 return <ul className="ovc-hbars">{rows.map(r=><li key={r.l}><span title={r.l}>{r.l}</span><div className="ovc-track2"><i className="a" style={{width:Math.max(r.a?3:0,r.a/max*100)+"%"}}/>{r.b!==undefined&&<i className="b" style={{width:Math.max(r.b?3:0,r.b/max*100)+"%"}}/>}</div><b>{r.b!==undefined?r.b+" / "+r.a:r.a}{r.note?<small> {r.note}</small>:null}</b></li>)}</ul>;
}
const Card=({title,hint,wide,children}:{title:string;hint?:string;wide?:boolean;children:React.ReactNode})=><figure className={"panel ovc-card"+(wide?" ovc-wide":"")}><figcaption><strong>{title}</strong>{hint&&<span>{hint}</span>}</figcaption>{children}</figure>;

/** Dependency-free SVG charts for the admin Overview. Every number comes straight from the database. */
export async function OverviewCharts({titles}:{titles:Record<string,string>}){
 // Rendered per request, so reading the clock is safe.
 // eslint-disable-next-line react-hooks/purity
 const now=Date.now();
 const d=db(),since30=new Date(now-30*DAY).toISOString();
 const [apps,paidRows,funnel,mix,review,courseRows,students,college,tests,hist,certs,support,seats]=await Promise.all([
  d.prepare(`SELECT ${istDay("created_at")} AS k,COUNT(*) AS n FROM applications WHERE created_at>=? GROUP BY k`).bind(since30).all<{k:string;n:number}>(),
  d.prepare(`SELECT ${istDay("created_at")} AS k,COALESCE(SUM(amount),0) AS n FROM applications WHERE created_at>=? AND payment_state IN (${paidStatesSql()}) GROUP BY k`).bind(since30).all<{k:string;n:number}>(),
  d.prepare(`SELECT COUNT(*) AS total,SUM(CASE WHEN review_state='accepted' THEN 1 ELSE 0 END) AS accepted,SUM(CASE WHEN ${enrolledSql()} THEN 1 ELSE 0 END) AS enrolled,SUM(CASE WHEN payment_state IN (${paidStatesSql()},'waived') THEN 1 ELSE 0 END) AS paid FROM applications`).first<{total:number;accepted:number|null;enrolled:number|null;paid:number|null}>(),
  d.prepare(`SELECT SUM(CASE WHEN payment_state IN (${paidStatesSql()}) THEN 1 ELSE 0 END) AS paid,SUM(CASE WHEN payment_state='waived' THEN 1 ELSE 0 END) AS waived,SUM(CASE WHEN payment_state='unpaid' AND review_state<>'declined' THEN 1 ELSE 0 END) AS unpaid,SUM(CASE WHEN review_state='declined' THEN 1 ELSE 0 END) AS declined FROM applications`).first<{paid:number|null;waived:number|null;unpaid:number|null;declined:number|null}>(),
  d.prepare("SELECT SUM(CASE WHEN review_state IN ('submitted','under_review') THEN 1 ELSE 0 END) AS pending,SUM(CASE WHEN review_state='accepted' THEN 1 ELSE 0 END) AS accepted,SUM(CASE WHEN review_state='declined' THEN 1 ELSE 0 END) AS declined FROM applications").first<{pending:number|null;accepted:number|null;declined:number|null}>(),
  d.prepare(`SELECT slug,COUNT(*) AS applied,SUM(CASE WHEN ${enrolledSql()} THEN 1 ELSE 0 END) AS enrolled FROM applications GROUP BY slug ORDER BY applied DESC LIMIT 8`).all<{slug:string;applied:number;enrolled:number|null}>(),
  // created_at is stored in milliseconds (older rows may hold seconds); only the last 30 days are charted.
  d.prepare("SELECT strftime('%Y-%m-%d',CASE WHEN created_at<1000000000000 THEN created_at ELSE created_at/1000 END,'unixepoch','+330 minutes') AS k,COUNT(*) AS n FROM student_accounts WHERE created_at>=? OR (created_at<1000000000000 AND created_at*1000>=?) GROUP BY k").bind(now-31*DAY,now-31*DAY).all<{k:string;n:number}>(),
  d.prepare("SELECT SUM(CASE WHEN college_type='glbajaj' THEN 1 ELSE 0 END) AS glb,SUM(CASE WHEN college_type<>'glbajaj' THEN 1 ELSE 0 END) AS other FROM student_onboarding").first<{glb:number|null;other:number|null}>(),
  d.prepare("SELECT COUNT(*) AS taken,AVG(score_percent) AS avg,SUM(CASE WHEN violations>0 THEN 1 ELSE 0 END) AS flagged FROM assessment_attempts").first<{taken:number;avg:number|null;flagged:number|null}>(),
  d.prepare("SELECT MIN(4,score_percent/20) AS bucket,COUNT(*) AS n FROM assessment_attempts GROUP BY bucket").all<{bucket:number;n:number}>(),
  d.prepare("SELECT SUM(CASE WHEN certificate_id IS NOT NULL THEN 1 ELSE 0 END) AS issued,SUM(CASE WHEN result='passed' AND certificate_id IS NULL THEN 1 ELSE 0 END) AS ready,SUM(CASE WHEN result='not_passed' THEN 1 ELSE 0 END) AS failed,SUM(CASE WHEN result='pending' THEN 1 ELSE 0 END) AS pending FROM learning_records").first<{issued:number|null;ready:number|null;failed:number|null;pending:number|null}>(),
  d.prepare("SELECT SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) AS open,SUM(CASE WHEN status<>'open' THEN 1 ELSE 0 END) AS done FROM applicant_support").first<{open:number|null;done:number|null}>(),
  d.prepare("SELECT r.slug,r.batch,r.application_limit AS lim,(SELECT COUNT(*) FROM applications a WHERE a.slug=r.slug AND a.batch=r.batch AND a.review_state<>'declined') AS used FROM batch_rules r WHERE r.application_limit>0 ORDER BY used DESC LIMIT 8").all<{slug:string;batch:string;lim:number;used:number}>(),
 ]);
 const name=(slug:string)=>(titles[slug]??slug).replace(/\s*[:\-–].*$/,"").slice(0,26);
 const appsDay=fillDays(series(14,now),apps.results);
 const revDay=fillDays(series(30,now),paidRows.results);
 const signDay=fillDays(series(30,now),students.results);
 const rev30=revDay.reduce((a,b)=>a+b.n,0),apps14=appsDay.reduce((a,b)=>a+b.n,0),sign30=signDay.reduce((a,b)=>a+b.n,0);
 const f=[["Applied",funnel?.total??0],["Accepted",funnel?.accepted??0],["Enrolled",funnel?.enrolled??0],["Paid or waived",funnel?.paid??0]] as const;
 const fMax=Math.max(1,f[0][1]);
 const buckets=[0,1,2,3,4].map(b=>({k:["0–19","20–39","40–59","60–79","80–100"][b],n:hist.results.find(h=>h.bucket===b)?.n??0}));
 const hMax=Math.max(1,...buckets.map(b=>b.n));
 return <section className="portal-section ovc" aria-labelledby="ovc-title"><h2 id="ovc-title">Insights</h2>
  <h3 className="ovc-group">Growth</h3>
  <div className="ovc-grid">
   <Card title="Applications, last 14 days" hint={apps14+" total"} wide><Bars data={appsDay} label={"Applications per day, last 14 days. "+apps14+" in total."}/>{apps14===0&&<p className="ovc-empty">No applications in the last 14 days.</p>}</Card>
   <Card title="New student accounts, last 30 days" hint={sign30+" new"}><Line data={signDay} label={"New student accounts per day, last 30 days. "+sign30+" in total."}/></Card>
   <Card title="Student journey" hint="Applied to paid"><ul className="ovc-funnel">{f.map(([l,n])=><li key={l}><span>{l}</span><div className="ovc-track"><i style={{width:Math.max(n?4:0,Math.round(n/fMax*100))+"%"}}/></div><b>{n}</b></li>)}</ul></Card>
   <Card title="Demand by course" hint="Enrolled / applied" wide><HBars rows={courseRows.results.map(r=>({l:name(r.slug),a:r.applied,b:r.enrolled??0}))} empty="No applications yet."/></Card>
  </div>
  <h3 className="ovc-group">Money</h3>
  <div className="ovc-grid">
   <Card title="Verified payments, last 30 days" hint={rupees(rev30)} wide><Line data={revDay} money label={"Verified payments per day, last 30 days. "+rupees(rev30)+" in total."}/>{rev30===0&&<p className="ovc-empty">No verified payments in the last 30 days.</p>}</Card>
   <Card title="Payment mix" hint={(mix?.paid??0)+(mix?.waived??0)+(mix?.unpaid??0)+(mix?.declined??0)+" applications"}><Donut slices={[{l:"Paid",n:mix?.paid??0,c:"var(--accent)"},{l:"Fee waived",n:mix?.waived??0,c:"var(--marigold)"},{l:"Unpaid",n:mix?.unpaid??0,c:"var(--line-strong)"},{l:"Declined",n:mix?.declined??0,c:"var(--danger-ink)"}]}/></Card>
   <Card title="Review status" hint="All applications"><Donut slices={[{l:"Waiting",n:review?.pending??0,c:"var(--marigold)"},{l:"Accepted",n:review?.accepted??0,c:"var(--accent)"},{l:"Declined",n:review?.declined??0,c:"var(--danger-ink)"}]}/></Card>
  </div>
  <h3 className="ovc-group">Learning</h3>
  <div className="ovc-grid">
   <Card title="Test scores" hint={tests?.taken?"Average "+Math.round(tests.avg??0)+"% · "+tests.taken+" tests":"No tests yet"}>
    <svg viewBox="0 0 420 150" role="img" aria-label={"Test score spread. "+buckets.map(b=>b.k+": "+b.n).join(", ")}>
     {[0.5,1].map(g=><line key={g} x1="0" x2="420" y1={120-g*100} y2={120-g*100} className="ovc-grid-line"/>)}
     {buckets.map((b,i)=>{const h=Math.round(b.n/hMax*100);return <g key={b.k}><rect x={i*84+14} y={120-h} width="56" height={Math.max(h,b.n?2:0)} rx="3" className={i<2?"ovc-bar warn":"ovc-bar"}><title>{`${b.k}%: ${b.n}`}</title></rect>{b.n>0&&<text x={i*84+42} y={116-h} textAnchor="middle" className="ovc-val">{b.n}</text>}<text x={i*84+42} y="140" textAnchor="middle" className="ovc-lbl">{b.k}%</text></g>;})}
    </svg>{(tests?.flagged??0)>0&&<p className="ovc-note">{tests?.flagged} attempt{tests?.flagged===1?"":"s"} had proctoring violations.</p>}
   </Card>
   <Card title="Results and certificates" hint="Per student"><Donut slices={[{l:"Certificate issued",n:certs?.issued??0,c:"var(--accent)"},{l:"Passed, not issued",n:certs?.ready??0,c:"var(--marigold)"},{l:"Not passed",n:certs?.failed??0,c:"var(--danger-ink)"},{l:"In progress",n:certs?.pending??0,c:"var(--line-strong)"}]}/></Card>
   <Card title="Where students study" hint="From profiles"><Donut slices={[{l:"GL Bajaj",n:college?.glb??0,c:"var(--accent)"},{l:"Other colleges",n:college?.other??0,c:"var(--marigold)"}]}/></Card>
  </div>
  <h3 className="ovc-group">Seats and support</h3>
  <div className="ovc-grid">
   <Card title="Seats filled" hint="Batches with a seat limit" wide><HBars rows={seats.results.map(r=>({l:name(r.slug)+" · "+r.batch,a:r.lim,b:r.used,note:Math.round(r.used/r.lim*100)+"%"}))} empty="No batch has a seat limit set."/></Card>
   <Card title="Support requests" hint="Open vs closed"><Donut slices={[{l:"Open",n:support?.open??0,c:"var(--marigold)"},{l:"Closed",n:support?.done??0,c:"var(--accent)"}]}/></Card>
  </div>
 </section>;
}
