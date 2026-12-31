// Scenarios C: read-only admin oversight checks (flag `admin_oversight`, default OFF).
// Only reads existing tables. It never writes and never changes payment state.
import {db,paidStatesSql,paymentMode} from "./enrollment";
import {ownerEmail} from "./admin-login";

const istMs=19800000;
export const istMonth=(iso:string)=>{const t=Date.parse(iso);return Number.isFinite(t)?new Date(t+istMs).toISOString().slice(0,7):"unknown";};

export async function adminContinuity(){
 const row=await db().prepare("SELECT COUNT(*) AS n, SUM(CASE WHEN google_subject IS NOT NULL THEN 1 ELSE 0 END) AS signed FROM delegated_admins WHERE email<>?").bind(ownerEmail()).first<{n:number;signed:number|null}>();
 const delegated=row?.n??0,signedIn=row?.signed??0;
 return {owner:ownerEmail()?1:0,delegated,signedIn,total:(ownerEmail()?1:0)+delegated,ok:(ownerEmail()?1:0)+signedIn>=2};
}

export type SafeWindow={safe:boolean;busy:{slug:string;batch:string;day:number;starts_at:string;ends_at:string}[]};
const ist=(s:string)=>Date.parse(s.length===16?s+":00+05:30":s+"+05:30");
// A class that is live now, or starts within the next 2 hours, makes it unsafe to publish.
export async function safeToPublish(now=Date.now()):Promise<SafeWindow>{
 const rows=(await db().prepare("SELECT slug,batch,day,starts_at,ends_at FROM class_sessions WHERE starts_at<>'' ORDER BY starts_at LIMIT 500").all<{slug:string;batch:string;day:number;starts_at:string;ends_at:string}>()).results;
 const busy=rows.filter(s=>{const a=ist(s.starts_at);if(Number.isNaN(a))return false;const b=s.ends_at?ist(s.ends_at):a+3600000;return a-7200000<=now&&now<b;});
 return {safe:busy.length===0,busy};
}

export async function modeCheck(){
 const d=db(),mode=paymentMode();
 const [test,wrong,rows]=await Promise.all([
  d.prepare("SELECT COUNT(*) AS n FROM applications WHERE payment_state='test_paid'").first<{n:number}>(),
  d.prepare("SELECT COUNT(*) AS n FROM applications WHERE payment_state='unpaid' AND order_id IS NOT NULL AND (payment_id IS NULL OR payment_id NOT LIKE 'offline:%') AND COALESCE(payment_order_mode,'')<>?").bind(mode??"").first<{n:number}>(),
  d.prepare("SELECT id,slug,batch,payment_state,COALESCE(payment_order_mode,'') AS order_mode,created_at FROM applications WHERE payment_state='test_paid' OR (payment_state='unpaid' AND order_id IS NOT NULL AND (payment_id IS NULL OR payment_id NOT LIKE 'offline:%') AND COALESCE(payment_order_mode,'')<>?) ORDER BY created_at DESC LIMIT 25").bind(mode??"").all<{id:string;slug:string;batch:string;payment_state:string;order_mode:string;created_at:string}>(),
 ]);
 return {mode,testPaid:test?.n??0,wrongMode:wrong?.n??0,rows:rows.results};
}

export type RevenueRow={key:string;paid_count:number;paid_paise:number};
export async function revenue(){
 const d=db(),paid=paidStatesSql();
 const [byBatch,all,mix]=await Promise.all([
  d.prepare(`SELECT slug,batch,COUNT(*) AS paid_count,COALESCE(SUM(amount),0) AS paid_paise FROM applications WHERE payment_state IN (${paid}) GROUP BY slug,batch ORDER BY slug,batch`).all<{slug:string;batch:string;paid_count:number;paid_paise:number}>(),
  // One row per IST month (same bucketing as istMonth above), not one row per paid application.
  d.prepare(`SELECT COALESCE(strftime('%Y-%m',datetime(created_at,'+330 minutes')),'unknown') AS m,COUNT(*) AS n,COALESCE(SUM(amount),0) AS paise FROM applications WHERE payment_state IN (${paid}) GROUP BY m`).all<{m:string;n:number;paise:number}>(),
  d.prepare(`SELECT SUM(CASE WHEN payment_state IN (${paid}) THEN 1 ELSE 0 END) AS paid, SUM(CASE WHEN payment_state='waived' THEN 1 ELSE 0 END) AS waived, COALESCE(SUM(CASE WHEN payment_state='waived' THEN amount ELSE 0 END),0) AS waived_paise FROM applications`).first<{paid:number|null;waived:number|null;waived_paise:number}>(),
 ]);
 const months=new Map<string,RevenueRow>(),courses=new Map<string,RevenueRow>();
 for(const r of all.results){const x=months.get(r.m)??{key:r.m,paid_count:0,paid_paise:0};x.paid_count+=r.n;x.paid_paise+=r.paise;months.set(r.m,x);}
 for(const r of byBatch.results){const x=courses.get(r.slug)??{key:r.slug,paid_count:0,paid_paise:0};x.paid_count+=r.paid_count;x.paid_paise+=r.paid_paise;courses.set(r.slug,x);}
 return {
  batches:byBatch.results,
  courses:[...courses.values()].sort((a,b)=>a.key.localeCompare(b.key)),
  months:[...months.values()].sort((a,b)=>b.key.localeCompare(a.key)),
  paid:mix?.paid??0,waived:mix?.waived??0,waivedPaise:mix?.waived_paise??0,
 };
}

export async function webhookHealth(){
 const d=db();
 const [byOutcome,recent]=await Promise.all([
  d.prepare("SELECT outcome,COUNT(*) AS n,MAX(received_at) AS last FROM payment_webhook_events GROUP BY outcome ORDER BY n DESC").all<{outcome:string;n:number;last:number}>(),
  d.prepare("SELECT event_type,payment_mode,received_at,outcome FROM payment_webhook_events ORDER BY received_at DESC LIMIT 15").all<{event_type:string;payment_mode:string;received_at:number;outcome:string}>(),
 ]);
 return {byOutcome:byOutcome.results,recent:recent.results};
}

export const rupees=(paise:number)=>new Intl.NumberFormat("en-IN",{minimumFractionDigits:paise%100?2:0,maximumFractionDigits:2}).format(paise/100);
