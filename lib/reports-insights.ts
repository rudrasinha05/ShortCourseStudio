import {courseDayCount} from "./course-days";
// Swarm 2 G5: reconciliation, payout statements with TDS, funnel insights and batch completion checklists.
// Every function takes the D1 binding so tests and routes share one code path. Callers check flags and roles first.
import {csvCell} from "./form-workflows";

type Db=D1Database;
const IST_MS=330*60*1000;
export const DAY_PATTERN=/^\d{4}-\d{2}-\d{2}$/;
export const DEFAULT_TDS_BPS=1000;
export const MAX_TDS_BPS=3000;

// ---------- Capped lists ----------
// Report tables read a bounded page so one page load stays small. A capped list is never silent: callers receive the total and show cappedNote.
export const REPORT_ROW_LIMIT=300;
export type Capped<T>={rows:T[];total:number;page:number;pages:number};
export const cappedNote=(c:{rows:unknown[];total:number;page:number},what:string)=>{
 if(c.total<=c.rows.length)return "";
 const from=(c.page-1)*REPORT_ROW_LIMIT+1;
 return c.page===1?`Showing the first ${c.rows.length} of ${c.total} ${what}.`:`Showing ${what} ${from} to ${from+c.rows.length-1} of ${c.total}.`;
};
export const pageNumber=(v:unknown)=>{const n=Math.trunc(Number(v));return Number.isSafeInteger(n)&&n>=1&&n<=100000?n:1;};
const paged=<T,>(rows:T[],total:number,page:number):Capped<T>=>({rows,total,page,pages:Math.max(1,Math.ceil(total/REPORT_ROW_LIMIT))});

// ---------- Dates (IST) ----------
export const istDay=(iso:string|Date)=>new Date((typeof iso==="string"?new Date(iso):iso).getTime()+IST_MS).toISOString().slice(0,10);
export const todayIst=()=>istDay(new Date());
export function validDay(day:string){
 if(!DAY_PATTERN.test(day))return false;
 const t=new Date(day+"T00:00:00.000Z");
 return !Number.isNaN(t.getTime())&&t.toISOString().slice(0,10)===day;
}
// UTC bounds [start,end) of one IST day, as ISO strings comparable with created_at text columns.
export function istBounds(day:string){
 const start=new Date(new Date(day+"T00:00:00.000Z").getTime()-IST_MS);
 return {start:start.toISOString(),end:new Date(start.getTime()+86400000).toISOString()};
}
const rupees=(paise:number)=>(paise<0?"-":"")+Math.floor(Math.abs(paise)/100)+"."+String(Math.abs(paise)%100).padStart(2,"0");
export const formatRupees=rupees;

// ---------- Reconciliation ----------
export type ReconTotals={report_date:string;captured_count:number;captured_paise:number;offline_count:number;offline_paise:number;refund_count:number;refund_paise:number;mismatch_count:number;notes:string};
export type ReconLine={kind:string;application_id:string;reference:string;amount_paise:number;at:string};
type Raw={id:string;payment_id:string|null;payment_state:string;amount:number;created_at:string};
const REFUNDED_STATE="refunded";

export async function reconciliation(d:Db,day:string):Promise<{totals:ReconTotals;lines:ReconLine[]}>{
 const {start,end}=istBounds(day),lines:ReconLine[]=[],notes:string[]=[];
 // Online captures: no payment timestamp is stored, so the application date is used.
 const online=(await d.prepare("SELECT id,payment_id,payment_state,amount,created_at FROM applications WHERE payment_state='paid' AND (payment_id IS NULL OR payment_id NOT LIKE 'offline:%') AND created_at>=? AND created_at<? ORDER BY created_at LIMIT 2000").bind(start,end).all<Raw>()).results;
 // Offline payments are dated by the audit row written when the administrator verified them.
 const offline=(await d.prepare("SELECT a.id,a.payment_id,a.payment_state,a.amount,COALESCE((SELECT MIN(x.created_at) FROM admin_audit x WHERE x.target=a.id AND x.action LIKE 'record verified offline payment%'),a.created_at) AS created_at FROM applications a WHERE a.payment_state='paid' AND a.payment_id LIKE 'offline:%' AND COALESCE((SELECT MIN(x.created_at) FROM admin_audit x WHERE x.target=a.id AND x.action LIKE 'record verified offline payment%'),a.created_at)>=? AND COALESCE((SELECT MIN(x.created_at) FROM admin_audit x WHERE x.target=a.id AND x.action LIKE 'record verified offline payment%'),a.created_at)<? ORDER BY 5 LIMIT 2000").bind(start,end).all<Raw>()).results;
 const refunds=(await d.prepare("SELECT application_id AS id,COALESCE(gateway_refund_id,payment_id) AS payment_id,'processed' AS payment_state,amount,updated_at AS created_at FROM payment_refunds WHERE status='processed' AND updated_at>=? AND updated_at<? ORDER BY updated_at LIMIT 2000").bind(start,end).all<Raw>()).results;
 const sum=(rows:Raw[])=>rows.reduce((s,r)=>s+r.amount,0);
 for(const r of online)lines.push({kind:"captured",application_id:r.id,reference:r.payment_id??"",amount_paise:r.amount,at:r.created_at});
 for(const r of offline)lines.push({kind:"offline",application_id:r.id,reference:r.payment_id??"",amount_paise:r.amount,at:r.created_at});
 for(const r of refunds)lines.push({kind:"refund",application_id:r.id,reference:r.payment_id??"",amount_paise:r.amount,at:r.created_at});
 // Mismatches: money state and ledger disagree.
 const noRef=(await d.prepare("SELECT id,payment_id,payment_state,amount,created_at FROM applications WHERE payment_state='paid' AND (payment_id IS NULL OR payment_id='') AND created_at>=? AND created_at<?").bind(start,end).all<Raw>()).results;
 const refundedNoRow=(await d.prepare("SELECT id,payment_id,payment_state,amount,created_at FROM applications WHERE payment_state=? AND created_at>=? AND created_at<? AND NOT EXISTS (SELECT 1 FROM payment_refunds r WHERE r.application_id=applications.id AND r.status='processed')").bind(REFUNDED_STATE,start,end).all<Raw>()).results;
 const refundStillPaid=(await d.prepare("SELECT a.id,a.payment_id,a.payment_state,r.amount,r.updated_at AS created_at FROM payment_refunds r JOIN applications a ON a.id=r.application_id WHERE r.status='processed' AND r.updated_at>=? AND r.updated_at<? AND a.payment_state IN ('paid','test_paid')").bind(start,end).all<Raw>()).results;
 const lateOpen=(await d.prepare("SELECT application_id AS id,payment_id,status AS payment_state,amount,created_at FROM late_payments WHERE status='pending_admin' AND created_at>=? AND created_at<?").bind(start,end).all<Raw>()).results;
 const add=(rows:Raw[],kind:string,note:string)=>{for(const r of rows)lines.push({kind:"mismatch: "+kind,application_id:r.id,reference:r.payment_id??"",amount_paise:r.amount,at:r.created_at});if(rows.length)notes.push(rows.length+" "+note);};
 add(noRef,"paid without payment reference","paid without payment reference");
 add(refundedNoRow,"refunded without processed refund","marked refunded without a processed refund");
 add(refundStillPaid,"processed refund but still paid","processed refund but application still paid");
 add(lateOpen,"late payment unresolved","late payments awaiting admin");
 const mismatch=noRef.length+refundedNoRow.length+refundStillPaid.length+lateOpen.length;
 return {totals:{report_date:day,captured_count:online.length,captured_paise:sum(online),offline_count:offline.length,offline_paise:sum(offline),refund_count:refunds.length,refund_paise:sum(refunds),mismatch_count:mismatch,notes:notes.join("; ")},lines};
}

export async function saveReconciliation(d:Db,actor:string,day:string){
 const {totals}=await reconciliation(d,day),now=new Date().toISOString();
 await d.batch([
  d.prepare("INSERT INTO daily_reconciliation_reports(report_date,captured_count,captured_paise,offline_count,offline_paise,refund_count,refund_paise,mismatch_count,notes,generated_by,generated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(report_date) DO UPDATE SET captured_count=excluded.captured_count,captured_paise=excluded.captured_paise,offline_count=excluded.offline_count,offline_paise=excluded.offline_paise,refund_count=excluded.refund_count,refund_paise=excluded.refund_paise,mismatch_count=excluded.mismatch_count,notes=excluded.notes,generated_by=excluded.generated_by,generated_at=excluded.generated_at")
   .bind(day,totals.captured_count,totals.captured_paise,totals.offline_count,totals.offline_paise,totals.refund_count,totals.refund_paise,totals.mismatch_count,totals.notes,actor,now),
  d.prepare("INSERT INTO admin_audit(actor,action,target,created_at) VALUES(?,?,?,?)").bind(actor,"save daily reconciliation report","reconciliation:"+day,now),
 ]);
 return totals;
}
export const savedReconciliation=(d:Db,day:string)=>d.prepare("SELECT * FROM daily_reconciliation_reports WHERE report_date=?").bind(day).first<ReconTotals&{generated_by:string;generated_at:string}>();

export function reconciliationCsv(totals:ReconTotals,lines:ReconLine[]){
 const row=(cells:unknown[])=>cells.map(csvCell).join(",");
 return [
  row(["report_date","section","kind","application_id","reference","amount_rupees","count","time_ist"]),
  ...([["captured",totals.captured_count,totals.captured_paise],["offline",totals.offline_count,totals.offline_paise],["refunds",totals.refund_count,totals.refund_paise]] as const).map(([k,c,p])=>row([totals.report_date,"total",k,"","",rupees(p),c,""])),
  row([totals.report_date,"total","mismatches","","","",totals.mismatch_count,""]),
  ...lines.map(l=>row([totals.report_date,"line",l.kind,l.application_id,l.reference,rupees(l.amount_paise),1,l.at?istDay(l.at)+" "+new Date(new Date(l.at).getTime()+IST_MS).toISOString().slice(11,19):""])),
 ].join("\r\n")+"\r\n";
}

// ---------- Payout statements ----------
export const validBps=(v:unknown)=>typeof v==="number"&&Number.isInteger(v)&&v>=0&&v<=MAX_TDS_BPS;
export function parseBps(raw:string|null|undefined):number|null{
 const s=(raw??"").trim();
 if(!s)return DEFAULT_TDS_BPS;
 // Percent with up to two decimals, e.g. "10" or "7.5".
 if(!/^\d{1,2}(\.\d{1,2})?$/.test(s))return null;
 const bps=Math.round(Number(s)*100);
 return validBps(bps)?bps:null;
}
// Half-up rounding to the paisa, in integer math.
export function computeTds(grossPaise:number,bps:number){
 if(!Number.isSafeInteger(grossPaise)||grossPaise<=0||!validBps(bps))return null;
 const tds=Math.floor((grossPaise*bps+5000)/10000);
 return {gross_paise:grossPaise,tds_bps:bps,tds_paise:tds,net_paise:grossPaise-tds};
}
export type Statement={id:string;faculty_id:string;slug:string;batch:string;gross_paise:number;tds_bps:number;tds_paise:number;net_paise:number;status:string;reference:string;issued_by:string;issued_at:string};
const sha=async(text:string)=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text)))].map(b=>b.toString(16).padStart(2,"0")).join("");

export async function issueStatement(d:Db,actor:string,input:{facultyId:string;slug:string;batch:string;bps:number}):Promise<{ok:true;id:string;created:boolean}|{ok:false;error:"invalid"|"nothing"}>{
 const a=await d.prepare("SELECT paid FROM faculty_assignments WHERE faculty_id=? AND slug=? AND batch=?").bind(input.facultyId,input.slug,input.batch).first<{paid:number}>();
 if(!a||!validBps(input.bps))return {ok:false,error:"invalid"};
 const covered=(await d.prepare("SELECT COALESCE(SUM(gross_paise),0) AS n FROM faculty_payout_statements WHERE faculty_id=? AND slug=? AND batch=? AND status<>'void'").bind(input.facultyId,input.slug,input.batch).first<{n:number}>())?.n??0;
 const tax=computeTds(a.paid-covered,input.bps);
 if(!tax)return {ok:false,error:"nothing"};
 // The id depends on what is already covered, so a double submit hits the same primary key and adds nothing.
 const id="fps_"+(await sha([input.facultyId,input.slug,input.batch,covered].join("|"))).slice(0,24),now=new Date().toISOString();
 const reference="TDS-"+id.slice(4,12).toUpperCase();
 const r=await d.prepare("INSERT OR IGNORE INTO faculty_payout_statements(id,faculty_id,slug,batch,gross_paise,tds_bps,tds_paise,net_paise,status,reference,issued_by,issued_at) VALUES(?,?,?,?,?,?,?,?,'draft',?,?,?)").bind(id,input.facultyId,input.slug,input.batch,tax.gross_paise,tax.tds_bps,tax.tds_paise,tax.net_paise,reference,actor,now).run();
 if(r.meta.changes)await d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,next) VALUES(?,?,?,?,?)").bind(actor,"issue faculty payout statement","statement:"+id,now,"gross "+tax.gross_paise+" tds "+tax.tds_paise+" net "+tax.net_paise).run();
 return {ok:true,id,created:r.meta.changes>0};
}
export async function approveStatement(d:Db,actor:string,id:string){
 if(!/^fps_[a-f0-9]{24}$/.test(id))return false;
 const now=new Date().toISOString();
 const r=await d.prepare("UPDATE faculty_payout_statements SET status='approved' WHERE id=? AND status='draft'").bind(id).run();
 if(r.meta.changes)await d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) VALUES(?,?,?,?,?,?)").bind(actor,"approve faculty payout statement","statement:"+id,now,"draft","approved").run();
 return r.meta.changes>0;
}
export type StatementRow=Statement&{faculty_name:string;course:string};
export async function adminStatements(d:Db){
 return (await d.prepare("SELECT s.*,f.name AS faculty_name,s.slug AS course FROM faculty_payout_statements s JOIN faculty_profiles f ON f.id=s.faculty_id ORDER BY s.issued_at DESC LIMIT 200").all<StatementRow>()).results;
}
// q narrows by faculty name, course or batch so an assignment beyond the first page stays reachable.
export async function assignmentChoices(d:Db,q="",page=1):Promise<Capped<{faculty_id:string;faculty_name:string;slug:string;batch:string;earned:number;paid:number}>>{
 const term=q.trim().slice(0,60).replace(/[\\%_]/g,m=>"\\"+m),like="%"+term+"%";
 const where=term?" WHERE f.name LIKE ? ESCAPE '\\' OR a.slug LIKE ? ESCAPE '\\' OR a.batch LIKE ? ESCAPE '\\'":"";
 const args=term?[like,like,like]:[];
 const total=(await d.prepare("SELECT COUNT(*) AS n FROM faculty_assignments a JOIN faculty_profiles f ON f.id=a.faculty_id"+where).bind(...args).first<{n:number}>())?.n??0;
 const rows=(await d.prepare("SELECT a.faculty_id,f.name AS faculty_name,a.slug,a.batch,a.earned,a.paid FROM faculty_assignments a JOIN faculty_profiles f ON f.id=a.faculty_id"+where+" ORDER BY f.name,a.slug,a.batch LIMIT ? OFFSET ?").bind(...args,REPORT_ROW_LIMIT,(page-1)*REPORT_ROW_LIMIT).all<{faculty_id:string;faculty_name:string;slug:string;batch:string;earned:number;paid:number}>()).results;
 return paged(rows,total,page);
}
// A faculty member sees only approved statements that belong to their own profile. No bank data is read here.
export async function facultyStatements(d:Db,facultyId:string){
 return (await d.prepare("SELECT id,faculty_id,slug,batch,gross_paise,tds_bps,tds_paise,net_paise,status,reference,issued_by,issued_at FROM faculty_payout_statements WHERE faculty_id=? AND status='approved' ORDER BY issued_at DESC LIMIT 200").bind(facultyId).all<Statement>()).results;
}

// ---------- Funnel ----------
export type FunnelRow={slug:string;batch:string;submitted:number;accepted:number;paid_or_waived:number;attended:number;passed:number;certified:number};
const FUNNEL_SUMS=`SUM(CASE WHEN a.review_state='accepted' THEN 1 ELSE 0 END) AS accepted,
  SUM(CASE WHEN a.payment_state IN ('paid','test_paid','waived') THEN 1 ELSE 0 END) AS paid_or_waived,
  SUM(CASE WHEN l.attendance IS NOT NULL AND l.attendance<>'[]' THEN 1 ELSE 0 END) AS attended,
  SUM(CASE WHEN l.result='passed' THEN 1 ELSE 0 END) AS passed,
  SUM(CASE WHEN l.certificate_id IS NOT NULL THEN 1 ELSE 0 END) AS certified`;
// One page of batches (REPORT_ROW_LIMIT per page) with the total number of batches, so the table can say what it leaves out.
export async function funnel(d:Db,page=1):Promise<Capped<FunnelRow>>{
 const total=(await d.prepare("SELECT COUNT(*) AS n FROM (SELECT 1 FROM applications GROUP BY slug,batch)").first<{n:number}>())?.n??0;
 const rows=(await d.prepare(`SELECT a.slug,a.batch,COUNT(*) AS submitted,${FUNNEL_SUMS}
  FROM applications a LEFT JOIN learning_records l ON l.application_id=a.id GROUP BY a.slug,a.batch ORDER BY a.slug,a.batch LIMIT ? OFFSET ?`).bind(REPORT_ROW_LIMIT,(page-1)*REPORT_ROW_LIMIT).all<FunnelRow>()).results;
 return paged(rows,total,page);
}
// The overall funnel is computed over every application, never from the (paged) rows above.
export async function funnelTotals(d:Db):Promise<Omit<FunnelRow,"slug"|"batch">>{
 const r=await d.prepare(`SELECT COUNT(*) AS submitted,${FUNNEL_SUMS} FROM applications a LEFT JOIN learning_records l ON l.application_id=a.id`).first<Record<string,number|null>>();
 const n=(k:string)=>Number(r?.[k]??0);
 return {submitted:n("submitted"),accepted:n("accepted"),paid_or_waived:n("paid_or_waived"),attended:n("attended"),passed:n("passed"),certified:n("certified")};
}

// ---------- Batch completion checklist ----------
export const CHECKLIST_ITEMS=[
 {key:"classes_done",label:"All classes done",auto:true},
 {key:"tests_graded",label:"Tests taken and graded",auto:true},
 {key:"results_entered",label:"Results entered for every student",auto:true},
 {key:"certificates_issued",label:"Certificates issued to passed students",auto:true},
 {key:"payouts_settled",label:"Instructor payouts settled",auto:true},
 {key:"final_review",label:"Administrator final review",auto:false},
] as const;
export type ChecklistKey=typeof CHECKLIST_ITEMS[number]["key"];
export type ChecklistItem={key:ChecklistKey;label:string;auto:boolean;computed:boolean;signed:boolean;done:boolean;detail:string};

export async function checklist(d:Db,slug:string,batch:string):Promise<{items:ChecklistItem[];complete:boolean}>{
 const one=async<T>(sql:string,...args:unknown[])=>(await d.prepare(sql).bind(...args).first<T>());
 const CLASS_DAYS=await courseDayCount(slug);
 const days=(await one<{n:number}>("SELECT COUNT(*) AS n FROM faculty_progress WHERE slug=? AND batch=? AND day BETWEEN 1 AND ?",slug,batch,CLASS_DAYS))?.n??0;
 const tests=(await one<{n:number;attempted:number}>("SELECT COUNT(*) AS n,SUM(CASE WHEN EXISTS (SELECT 1 FROM assessment_attempts t WHERE t.slug=s.slug AND t.batch=s.batch AND t.day=s.day AND t.status='submitted') THEN 1 ELSE 0 END) AS attempted FROM assessments s WHERE s.slug=? AND s.batch=?",slug,batch))??{n:0,attempted:0};
 const people=(await one<{n:number;entered:number;passed:number;certified:number}>("SELECT COUNT(*) AS n,SUM(CASE WHEN l.result IN ('passed','not_passed') THEN 1 ELSE 0 END) AS entered,SUM(CASE WHEN l.result='passed' THEN 1 ELSE 0 END) AS passed,SUM(CASE WHEN l.result='passed' AND l.certificate_id IS NOT NULL THEN 1 ELSE 0 END) AS certified FROM applications a LEFT JOIN learning_records l ON l.application_id=a.id WHERE a.slug=? AND a.batch=? AND a.review_state='accepted' AND a.class_access=1",slug,batch))??{n:0,entered:0,passed:0,certified:0};
 const pay=(await one<{n:number;open:number}>("SELECT COUNT(*) AS n,SUM(CASE WHEN earned>0 AND paid<earned THEN 1 ELSE 0 END) AS open FROM faculty_assignments WHERE slug=? AND batch=?",slug,batch))??{n:0,open:0};
 const saved=await one<{items_json:string}>("SELECT items_json FROM batch_completion_checklists WHERE slug=? AND batch=?",slug,batch);
 let signs:Record<string,unknown>={};
 try{const p=JSON.parse(saved?.items_json??"{}");if(p&&typeof p==="object"&&!Array.isArray(p))signs=p;}catch{signs={};}
 const n=(v:number|null|undefined)=>v??0;
 const computed:Record<ChecklistKey,{ok:boolean;detail:string}>={
  classes_done:{ok:days>=CLASS_DAYS,detail:days+" of "+CLASS_DAYS+" class days marked done"},
  tests_graded:{ok:n(tests.n)>0&&n(tests.attempted)===n(tests.n),detail:n(tests.attempted)+" of "+n(tests.n)+" tests have submitted attempts"},
  results_entered:{ok:n(people.n)>0&&n(people.entered)===n(people.n),detail:n(people.entered)+" of "+n(people.n)+" enrolled students have a result"},
  certificates_issued:{ok:n(people.passed)>0&&n(people.certified)===n(people.passed),detail:n(people.certified)+" of "+n(people.passed)+" passed students have a certificate"},
  payouts_settled:{ok:n(pay.n)>0&&n(pay.open)===0,detail:n(pay.n)?n(pay.open)+" of "+n(pay.n)+" instructor payouts still open":"No instructor assigned"},
  final_review:{ok:false,detail:"Signed off by an administrator"},
 };
 const items=CHECKLIST_ITEMS.map(i=>{const signed=signs[i.key]===1||signs[i.key]===true;const c=computed[i.key];return {key:i.key,label:i.label,auto:i.auto,computed:c.ok,signed,done:c.ok||signed,detail:c.detail};});
 return {items,complete:items.every(i=>i.done)};
}
export async function setChecklistSign(d:Db,actor:string,slug:string,batch:string,key:string,on:boolean){
 if(!CHECKLIST_ITEMS.some(i=>i.key===key))return false;
 const exists=await d.prepare("SELECT 1 AS x FROM applications WHERE slug=? AND batch=? LIMIT 1").bind(slug,batch).first();
 if(!exists)return false;
 const cur=await d.prepare("SELECT items_json FROM batch_completion_checklists WHERE slug=? AND batch=?").bind(slug,batch).first<{items_json:string}>();
 let signs:Record<string,number>={};
 try{const p=JSON.parse(cur?.items_json??"{}");if(p&&typeof p==="object"&&!Array.isArray(p))signs=p;}catch{signs={};}
 if(on)signs[key]=1;else delete signs[key];
 const now=new Date().toISOString();
 await d.batch([
  d.prepare("INSERT INTO batch_completion_checklists(slug,batch,items_json,updated_by,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(slug,batch) DO UPDATE SET items_json=excluded.items_json,updated_by=excluded.updated_by,updated_at=excluded.updated_at").bind(slug,batch,JSON.stringify(signs),actor,now),
  d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,next) VALUES(?,?,?,?,?)").bind(actor,"batch checklist "+(on?"sign off ":"clear ")+key,"checklist:"+slug+"/"+batch,now,on?"on":"off"),
 ]);
 return true;
}
export async function batchesWithApplications(d:Db,page=1):Promise<Capped<{slug:string;batch:string;n:number}>>{
 const total=(await d.prepare("SELECT COUNT(*) AS n FROM (SELECT 1 FROM applications GROUP BY slug,batch)").first<{n:number}>())?.n??0;
 const rows=(await d.prepare("SELECT slug,batch,COUNT(*) AS n FROM applications GROUP BY slug,batch ORDER BY slug,batch LIMIT ? OFFSET ?").bind(REPORT_ROW_LIMIT,(page-1)*REPORT_ROW_LIMIT).all<{slug:string;batch:string;n:number}>()).results;
 return paged(rows,total,page);
}
export async function batchHasApplications(d:Db,slug:string,batch:string){
 return !!await d.prepare("SELECT 1 AS x FROM applications WHERE slug=? AND batch=? LIMIT 1").bind(slug,batch).first();
}
