// Programme-wise reports. Every query reads existing tables; nothing here writes.
// Gross collections (money received) and net collections (gross minus processed refunds) are always reported separately.
import {csvCell} from "./form-workflows";
import {istBounds,validDay} from "./reports-insights";
import {db,isAdminIdentity,isPortalAdmin} from "./enrollment";
import {staffRole} from "./staff";

type D=D1Database;
export const STEP="step";
const slugOk=/^[A-Za-z0-9_-]{1,100}$/;

export type Scope={all:boolean;programmes:string[]};
/** Who may read programme reports. Owner and finance staff see every programme; a programme coordinator or programme finance person sees only their own. */
export async function reportScope(h:Pick<Headers,"get">,req?:Request):Promise<Scope|null>{
 if(isPortalAdmin(h)&&isAdminIdentity(h))return {all:true,programmes:[]};
 if(req){const {authorizedAdmin}=await import("./enrollment");if(!isPortalAdmin(h)&&await authorizedAdmin(req))return {all:true,programmes:[]};}
 const id=h.get("oai-authenticated-user-id"),email=h.get("oai-authenticated-user-email")?.trim().toLowerCase();
 if(!id||!email||h.get("scs-unverified-student-contact"))return null;
 if(await staffRole(h)==="finance")return {all:true,programmes:[]};
 try{
  const rows=(await db().prepare("SELECT programme FROM programme_staff WHERE email=? AND active=1 AND role IN ('coordinator','finance')").bind(email).all<{programme:string}>()).results;
  return rows.length?{all:false,programmes:rows.map(r=>r.programme)}:null;
 }catch{return null;}
}

export type Filters={programme:string;course:string;batch:string;instructor:string;from:string;to:string;pay:string;courseStatus:string};
export const emptyFilters:Filters={programme:"",course:"",batch:"",instructor:"",from:"",to:"",pay:"",courseStatus:""};
export const payFilters=["paid","unpaid","waived","refunded"] as const;
export function parseFilters(q:Record<string,string|undefined>):Filters{
 const pick=(k:keyof Filters,ok:(v:string)=>boolean)=>{const v=(q[k]??"").trim();return v&&ok(v)?v:"";};
 return {programme:pick("programme",v=>/^[a-z][a-z0-9-]{1,39}$/.test(v)),course:pick("course",v=>slugOk.test(v)),batch:pick("batch",v=>slugOk.test(v)),
  instructor:pick("instructor",v=>/^[A-Za-z0-9-]{1,64}$/.test(v)),from:pick("from",validDay),to:pick("to",validDay),
  pay:pick("pay",v=>(payFilters as readonly string[]).includes(v)),courseStatus:pick("courseStatus",v=>/^[a-z-]{1,20}$/.test(v))};
}

const PAID="a.payment_state IN ('paid','refunded')";
function conditions(scope:Scope,f:Filters,opt:{date:boolean}){
 const where:string[]=[],binds:unknown[]=[];
 const progExpr="COALESCE(cp.program,'step')";
 if(!scope.all){if(!scope.programmes.length)where.push("1=0");else{where.push(progExpr+" IN ("+scope.programmes.map(()=>"?").join(",")+")");binds.push(...scope.programmes);}}
 if(f.programme){where.push(progExpr+"=?");binds.push(f.programme);}
 if(f.course){where.push("a.slug=?");binds.push(f.course);}
 if(f.batch){where.push("a.batch=?");binds.push(f.batch);}
 if(f.instructor){where.push("fa.faculty_id=?");binds.push(f.instructor);}
 if(f.courseStatus){where.push("COALESCE(cs.status,'soon')=?");binds.push(f.courseStatus);}
 if(f.pay==="paid")where.push("a.payment_state IN ('paid','test_paid')");
 else if(f.pay==="waived")where.push("a.payment_state='waived'");
 else if(f.pay==="refunded")where.push("a.payment_state='refunded'");
 else if(f.pay==="unpaid")where.push("a.payment_state NOT IN ('paid','test_paid','waived','refunded')");
 if(opt.date){
  if(f.from){where.push("a.created_at>=?");binds.push(istBounds(f.from).start);}
  if(f.to){where.push("a.created_at<?");binds.push(istBounds(f.to).end);}
 }
 return {where:where.length?" WHERE "+where.join(" AND "):"",binds};
}
const APP_FROM=" FROM applications a LEFT JOIN course_programs cp ON cp.slug=a.slug LEFT JOIN course_settings cs ON cs.slug=a.slug LEFT JOIN faculty_assignments fa ON fa.slug=a.slug AND fa.batch=a.batch";

export type CourseRow={programme:string;slug:string;title:string;status:string;applications:number;paidEnrollments:number;grossPaise:number;refundPaise:number;netPaise:number;passed:number;certificates:number;enrolled:number};
export type Report={
 programmes:{total:number;active:number};courses:{total:number;active:number};
 applications:number;paidEnrollments:number;waivedEnrollments:number;batches:{active:number;completed:number};
 experts:{registered:number;approved:number}|null;
 money:{grossPaise:number;refundPaise:number;netPaise:number};
 remuneration:{agreedPaise:number;percentTerms:number;adjustmentsPaise:number;earnedPaise:number;paidPaise:number;outstandingPaise:number};
 completion:{enrolled:number;passed:number;percent:number|null;certificates:number};
 rows:CourseRow[];programmeList:{slug:string;name:string;status:string;kind:string}[];
};
const n=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?v:0;

/** Programmes the person may look at, with active status. Falls back to STEP alone if the table is missing. */
export async function programmesInScope(d:D,scope:Scope){
 let rows:{slug:string;name:string;status:string;kind:string}[]=[];
 try{rows=(await d.prepare("SELECT p.slug,p.name,COALESCE(pp.status,'active') AS status,COALESCE(pp.kind,'other') AS kind FROM programs p LEFT JOIN programme_profiles pp ON pp.slug=p.slug ORDER BY p.stage_order,p.name").all<{slug:string;name:string;status:string;kind:string}>()).results;}catch{/* no table */}
 if(!rows.some(r=>r.slug===STEP))rows.unshift({slug:STEP,name:"STEP",status:"active",kind:"institutional"});
 return scope.all?rows:rows.filter(r=>scope.programmes.includes(r.slug));
}
async function safe<T>(fn:()=>Promise<T>,fallback:T):Promise<T>{try{return await fn();}catch{return fallback;}}

export async function programmeReport(d:D,scope:Scope,f:Filters):Promise<Report>{
 const list=await programmesInScope(d,scope);
 const allowed=new Set(list.map(p=>p.slug));
 // A programme filter outside the person's scope yields an empty report, never someone else's data.
 const effective:Scope=f.programme&&!allowed.has(f.programme)?{all:false,programmes:[]}:scope;
 const app=conditions(effective,f,{date:true});
 const sel=list.filter(p=>!f.programme||p.slug===f.programme);

 const appRows=(await d.prepare("SELECT a.slug,COUNT(DISTINCT a.id) AS applications,COUNT(DISTINCT CASE WHEN a.payment_state IN ('paid','test_paid') THEN a.id END) AS paid_n,COUNT(DISTINCT CASE WHEN a.payment_state='waived' THEN a.id END) AS waived_n,COUNT(DISTINCT CASE WHEN a.review_state='accepted' AND a.class_access=1 THEN a.id END) AS enrolled,COALESCE(SUM(CASE WHEN "+PAID+" THEN a.amount END),0) AS gross"+APP_FROM+app.where+" GROUP BY a.slug").bind(...app.binds).all<{slug:string;applications:number;paid_n:number;waived_n:number;enrolled:number;gross:number}>()).results;
 const refundRows=(await d.prepare("SELECT a.slug,COALESCE(SUM(r.amount),0) AS refunded FROM payment_refunds r JOIN applications a ON a.id=r.application_id LEFT JOIN course_programs cp ON cp.slug=a.slug LEFT JOIN course_settings cs ON cs.slug=a.slug LEFT JOIN faculty_assignments fa ON fa.slug=a.slug AND fa.batch=a.batch"+app.where+(app.where?" AND":" WHERE")+" r.status='processed' GROUP BY a.slug").bind(...app.binds).all<{slug:string;refunded:number}>()).results;
 const learnRows=(await d.prepare("SELECT a.slug,COUNT(DISTINCT CASE WHEN l.result='passed' THEN a.id END) AS passed,COUNT(DISTINCT CASE WHEN l.certificate_id IS NOT NULL THEN a.id END) AS certs"+APP_FROM+" JOIN learning_records l ON l.application_id=a.id"+app.where+" GROUP BY a.slug").bind(...app.binds).all<{slug:string;passed:number;certs:number}>()).results;

 // Courses known to the site: settings rows, catalogue entries and explicit programme links.
 const cw:string[]=[],cb:unknown[]=[];
 if(!effective.all){if(!effective.programmes.length)cw.push("1=0");else{cw.push("COALESCE(cp.program,'step') IN ("+effective.programmes.map(()=>"?").join(",")+")");cb.push(...effective.programmes);}}
 if(f.programme){cw.push("COALESCE(cp.program,'step')=?");cb.push(f.programme);}
 if(f.course){cw.push("c.slug=?");cb.push(f.course);}
 if(f.courseStatus){cw.push("COALESCE(cs.status,'soon')=?");cb.push(f.courseStatus);}
 const courses=(await d.prepare("SELECT c.slug AS slug,COALESCE(NULLIF(cs.title,''),c.slug) AS title,COALESCE(cs.status,'soon') AS status,COALESCE(cp.program,'step') AS programme,(SELECT COUNT(*) FROM batch_archive b WHERE b.slug=c.slug AND b.status='running') AS running FROM (SELECT slug FROM course_settings UNION SELECT slug FROM course_catalogue WHERE visibility<>'deleted' UNION SELECT slug FROM course_programs) c LEFT JOIN course_programs cp ON cp.slug=c.slug LEFT JOIN course_settings cs ON cs.slug=c.slug"+(cw.length?" WHERE "+cw.join(" AND "):"")).bind(...cb).all<{slug:string;title:string;status:string;programme:string;running:number}>()).results;

 const byApp=new Map(appRows.map(r=>[r.slug,r])),byRef=new Map(refundRows.map(r=>[r.slug,r.refunded])),byLearn=new Map(learnRows.map(r=>[r.slug,r]));
 const slugs=new Set<string>([...courses.map(c=>c.slug),...appRows.map(r=>r.slug)]);
 const meta=new Map(courses.map(c=>[c.slug,c]));
 const rows:CourseRow[]=[...slugs].sort().map(slug=>{
  const a=byApp.get(slug),l=byLearn.get(slug),m=meta.get(slug),gross=n(a?.gross),refund=n(byRef.get(slug));
  return {programme:m?.programme??STEP,slug,title:m?.title??slug,status:m?.status??"soon",applications:n(a?.applications),paidEnrollments:n(a?.paid_n),grossPaise:gross,refundPaise:refund,netPaise:gross-refund,passed:n(l?.passed),certificates:n(l?.certs),enrolled:n(a?.enrolled)};
 });
 // When an application filter (batch, instructor, payment, dates) is active, only courses with matching applications are listed.
 const narrowed=!!(f.batch||f.instructor||f.pay||f.from||f.to);
 const shown=narrowed?rows.filter(r=>byApp.has(r.slug)):rows;

 const bCond=(()=>{const where:string[]=[],binds:unknown[]=[];
  if(!effective.all){if(!effective.programmes.length)where.push("1=0");else{where.push("COALESCE(cp.program,'step') IN ("+effective.programmes.map(()=>"?").join(",")+")");binds.push(...effective.programmes);}}
  if(f.programme){where.push("COALESCE(cp.program,'step')=?");binds.push(f.programme);}
  if(f.course){where.push("b.slug=?");binds.push(f.course);}
  if(f.batch){where.push("b.batch=?");binds.push(f.batch);}
  if(f.instructor){where.push("EXISTS (SELECT 1 FROM faculty_assignments x WHERE x.slug=b.slug AND x.batch=b.batch AND x.faculty_id=?)");binds.push(f.instructor);}
  if(f.courseStatus){where.push("COALESCE(cs.status,'soon')=?");binds.push(f.courseStatus);}
  return {where:where.length?" WHERE "+where.join(" AND "):"",binds};})();
 const batchRows=(await d.prepare("SELECT b.status,COUNT(*) AS c FROM batch_archive b LEFT JOIN course_programs cp ON cp.slug=b.slug LEFT JOIN course_settings cs ON cs.slug=b.slug"+bCond.where+" GROUP BY b.status").bind(...bCond.binds).all<{status:string;c:number}>()).results;
 const bn=(s:string)=>n(batchRows.find(r=>r.status===s)?.c);

 // Experts: only meaningful where an independent programme is in view.
 const independentInView=sel.some(p=>p.kind==="independent");
 const experts=independentInView?await safe(async()=>{
  const r=await d.prepare("SELECT COUNT(*) AS t,COALESCE(SUM(CASE WHEN review_status='approved' THEN 1 ELSE 0 END),0) AS ok FROM expert_profiles").first<{t:number;ok:number}>();
  return {registered:n(r?.t),approved:n(r?.ok)};
 },{registered:0,approved:0}):null;

 // Remuneration. Fixed approved terms are summed in paise. Percentage terms are counted but not converted to money here.
 const slugList=shown.map(r=>r.slug);
 const inList=slugList.length?"("+slugList.map(()=>"?").join(",")+")":"(NULL)";
 const terms=await safe(async()=>(await d.prepare("SELECT t.method,t.amount FROM engagement_terms t JOIN course_engagements e ON e.id=t.engagement_id WHERE t.approval='approved' AND e.slug IN "+inList+" AND t.version=(SELECT MAX(t2.version) FROM engagement_terms t2 WHERE t2.engagement_id=t.engagement_id AND t2.approval='approved')").bind(...slugList).all<{method:string;amount:number}>()).results,[]);
 const adj=await safe(async()=>n((await d.prepare("SELECT COALESCE(SUM(x.amount),0) AS s FROM engagement_adjustments x JOIN course_engagements e ON e.id=x.engagement_id WHERE e.slug IN "+inList).bind(...slugList).first<{s:number}>())?.s),0);
 const assign=await safe(async()=>await d.prepare("SELECT COALESCE(SUM(earned),0) AS e,COALESCE(SUM(paid),0) AS p FROM faculty_assignments WHERE slug IN "+inList+(f.batch?" AND batch=?":"")+(f.instructor?" AND faculty_id=?":"")).bind(...slugList,...(f.batch?[f.batch]:[]),...(f.instructor?[f.instructor]:[])).first<{e:number;p:number}>(),null);
 const fixed=terms.filter(t=>t.method==="fixed");
 const earned=n(assign?.e),paid=n(assign?.p);

 const sum=(k:"grossPaise"|"refundPaise"|"netPaise"|"passed"|"certificates"|"enrolled"|"applications")=>shown.reduce((s,r)=>s+r[k],0);
 const gross=sum("grossPaise"),refund=sum("refundPaise"),enrolled=sum("enrolled"),passed=sum("passed");
 return {
  programmes:{total:sel.length,active:sel.filter(p=>p.status==="active").length},
  courses:{total:shown.length,active:shown.filter(r=>r.status==="open"||courses.find(c=>c.slug===r.slug)?.running).length},
  applications:sum("applications"),paidEnrollments:shown.reduce((s,r)=>s+r.paidEnrollments,0),waivedEnrollments:appRows.filter(r=>slugList.includes(r.slug)).reduce((s,r)=>s+n(r.waived_n),0),
  batches:{active:bn("running"),completed:bn("completed")},experts,
  money:{grossPaise:gross,refundPaise:refund,netPaise:gross-refund},
  remuneration:{agreedPaise:fixed.reduce((s,t)=>s+n(t.amount),0),percentTerms:terms.length-fixed.length,adjustmentsPaise:adj,earnedPaise:earned,paidPaise:paid,outstandingPaise:Math.max(0,earned-paid)},
  completion:{enrolled,passed,percent:enrolled>0?Math.round(passed*100/enrolled):null,certificates:sum("certificates")},
  rows:shown,programmeList:list,
 };
}

export const rupees=(paise:number)=>(paise<0?"-":"")+Math.floor(Math.abs(paise)/100)+"."+String(Math.abs(paise)%100).padStart(2,"0");
export function reportCsv(r:Report,f:Filters){
 const line=(...c:unknown[])=>c.map(csvCell).join(",");
 const out=[line("Programme-wise report"),line("Filters",Object.entries(f).filter(([,v])=>v).map(([k,v])=>k+"="+v).join("; ")||"none"),
  line("Metric","Value"),
  line("Programmes total",r.programmes.total),line("Programmes active",r.programmes.active),line("Courses total",r.courses.total),line("Courses active",r.courses.active),
  line("Applications",r.applications),line("Paid enrollments",r.paidEnrollments),line("Active batches",r.batches.active),line("Completed batches",r.batches.completed),
  line("Registered experts",r.experts?r.experts.registered:"n/a"),line("Approved experts",r.experts?r.experts.approved:"n/a"),
  line("Gross collections (Rs)",rupees(r.money.grossPaise)),line("Refunds processed (Rs)",rupees(r.money.refundPaise)),line("Net collections (Rs)",rupees(r.money.netPaise)),
  line("Expert remuneration agreed, fixed terms (Rs)",rupees(r.remuneration.agreedPaise)),line("Expert adjustments (Rs)",rupees(r.remuneration.adjustmentsPaise)),
  line("Expert earned (Rs)",rupees(r.remuneration.earnedPaise)),line("Expert payouts completed (Rs)",rupees(r.remuneration.paidPaise)),line("Expert payouts outstanding (Rs)",rupees(r.remuneration.outstandingPaise)),
  line("Course completion percent",r.completion.percent===null?"n/a":r.completion.percent),line("Certificates issued",r.completion.certificates),
  "",line("Programme","Course","Title","Course status","Applications","Paid enrollments","Gross (Rs)","Refunds (Rs)","Net (Rs)","Passed","Certificates")];
 for(const c of r.rows)out.push(line(c.programme,c.slug,c.title,c.status,c.applications,c.paidEnrollments,rupees(c.grossPaise),rupees(c.refundPaise),rupees(c.netPaise),c.passed,c.certificates));
 return out.join("\r\n");
}
