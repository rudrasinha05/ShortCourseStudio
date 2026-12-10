import {C_DAY_SLUGS, CRASH_SLUG, PAISE} from "./courses";
import {db, paymentMode} from "./enrollment";
import {csvCell, paymentLabels, reviewLabels} from "./form-workflows";

export type FinanceParams = {
 financeCourse?:string;financeBatch?:string;financeState?:string;financeQ?:string;
 financeChannel?:string;financeCheck?:string;financePage?:string;financeView?:string;
};

export const financeViews = [
 ["finance-overview","Overview"],["finance-ledger","Payment ledger"],["finance-batches","Batch reconciliation"],
] as const;

export const financeView = (value:unknown)=>financeViews.find(([key])=>key===value)?.[0]??"finance-overview";
const pageSize=25;
const input=(value:unknown,length:number)=>typeof value==="string"?value.trim().slice(0,length):"";
const slug=(value:unknown,length:number)=>{const s=input(value,length).toLowerCase();return /^[a-z0-9][a-z0-9-]*$/.test(s)?s:"";};
const CHECK_FILTERS=new Set(["awaiting","wrong-mode","refund-due","exceptions"]);
export const financeFilters=(params:FinanceParams)=>{
 const state=input(params.financeState,30),channel=input(params.financeChannel,15),page=input(params.financePage,5),check=input(params.financeCheck,30);
 return {
  financeCourse:slug(params.financeCourse,90),financeBatch:slug(params.financeBatch,30),financeQ:input(params.financeQ,120),
  financeState:Object.hasOwn(paymentLabels,state)?state:"",
  financeChannel:channel==="online"||channel==="offline"?channel:"",
  financeCheck:CHECK_FILTERS.has(check)?check:"",
  financePage:/^[1-9][0-9]*$/.test(page)?page:"",
 };
};
export function staffFinanceUrl(params:Record<string,string>={}){
 const query=new URLSearchParams(Object.entries(params).filter(([,value])=>value));
 return "/staff"+(query.size?"?"+query:"")+"#finance-workspace";
}

type Totals = {applications:number;paid:number;paidAmount:number;unpaid:number;unpaidAmount:number;
 awaiting:number;wrongMode:number;refundDue:number;refunded:number;waived:number;testPaid:number;testAmount:number};
type Batch = Totals&{slug:string;batch:string};
export type FinanceRecord = {
 id:string;slug:string;batch:string;created_at:string;amount:number;payment_state:string;review_state:string;
 order_id:string|null;payment_order_mode:string|null;payment_id:string|null;channel:"offline"|"online"|"";billingSaved:number;
};
const amounts=`COALESCE(SUM(CASE WHEN payment_state='paid' THEN amount END),0) AS paidAmount,
 COALESCE(SUM(CASE WHEN payment_state='unpaid' AND review_state<>'declined' THEN amount END),0) AS unpaidAmount,
 COALESCE(SUM(CASE WHEN payment_state='test_paid' THEN amount END),0) AS testAmount`;
const summary=`COUNT(*) AS applications,COUNT(CASE WHEN payment_state='paid' THEN 1 END) AS paid,
 COUNT(CASE WHEN payment_state='unpaid' AND review_state<>'declined' THEN 1 END) AS unpaid,
 COUNT(CASE WHEN payment_state='unpaid' AND review_state<>'declined' AND channel='online' THEN 1 END) AS awaiting,
 COUNT(CASE WHEN is_wrong_mode=1 THEN 1 END) AS wrongMode,
 COUNT(CASE WHEN review_state='declined' AND payment_state IN ('paid','test_paid') THEN 1 END) AS refundDue,
 COUNT(CASE WHEN payment_state='refunded' THEN 1 END) AS refunded,
 COUNT(CASE WHEN payment_state='waived' THEN 1 END) AS waived,
 COUNT(CASE WHEN payment_state='test_paid' THEN 1 END) AS testPaid,${amounts}`;

export async function financeData(params:FinanceParams,view:ReturnType<typeof financeView>) {
 const f=financeFilters(params),page=Number(f.financePage||1),q=f.financeQ.toLowerCase(),currentMode=paymentMode()??"";
 const cte=`WITH fee_records AS (
  SELECT id,slug,batch,created_at,payment_state,review_state,order_id,payment_order_mode,payment_id,
   CASE WHEN payment_state='waived' THEN 0 WHEN amount=0 AND slug=? THEN ? ELSE amount END AS amount,
   CASE WHEN payment_id LIKE 'offline:%' THEN 'offline' WHEN order_id IS NOT NULL THEN 'online' ELSE '' END AS channel,
   CASE WHEN payment_state='unpaid' AND order_id IS NOT NULL AND (payment_id IS NULL OR payment_id NOT LIKE 'offline:%') AND COALESCE(payment_order_mode,'')<>? THEN 1 ELSE 0 END AS is_wrong_mode
  FROM applications WHERE (slug NOT IN (${C_DAY_SLUGS.map(()=>"?").join(",")}) OR amount>0 OR payment_id IS NOT NULL)
   AND (?='' OR slug=?) AND (?='' OR lower(batch)=?)
 ), filtered AS (
  SELECT * FROM fee_records WHERE (?='' OR payment_state=?) AND (?='' OR channel=?)
   AND (?=''
    OR (?='awaiting' AND payment_state='unpaid' AND review_state<>'declined' AND channel='online')
    OR (?='wrong-mode' AND is_wrong_mode=1)
    OR (?='refund-due' AND review_state='declined' AND payment_state IN ('paid','test_paid'))
    OR (?='exceptions' AND ((payment_state='unpaid' AND review_state<>'declined' AND channel='online') OR is_wrong_mode=1 OR (review_state='declined' AND payment_state IN ('paid','test_paid')))))
   AND (?='' OR instr(lower(id||' '||COALESCE(order_id,'')||' '||COALESCE(payment_id,'')),?)>0)
 ) `;
 const bind=[CRASH_SLUG,PAISE,currentMode,...C_DAY_SLUGS,f.financeCourse,f.financeCourse,f.financeBatch,f.financeBatch,
  f.financeState,f.financeState,f.financeChannel,f.financeChannel,f.financeCheck,f.financeCheck,f.financeCheck,f.financeCheck,f.financeCheck,q,q];
 const d=db();
 const [totals,records,batches]=await Promise.all([
  d.prepare(cte+`SELECT ${summary} FROM filtered`).bind(...bind).first<Totals>(),
  view==="finance-ledger"?d.prepare(cte+`SELECT r.*,EXISTS(SELECT 1 FROM application_billing b WHERE b.application_id=r.id) AS billingSaved
   FROM filtered r ORDER BY r.created_at DESC,r.id DESC LIMIT ? OFFSET ?`).bind(...bind,pageSize+1,(page-1)*pageSize).all<FinanceRecord>():null,
  view==="finance-batches"?d.prepare(cte+`SELECT slug,batch,${summary} FROM filtered GROUP BY slug,batch
   ORDER BY slug,batch LIMIT ? OFFSET ?`).bind(...bind,pageSize+1,(page-1)*pageSize).all<Batch>():null,
 ]);
 return {filters:f,totals,rows:records?.results.slice(0,pageSize)??[],batches:batches?.results.slice(0,pageSize)??[],
  next:(records?.results.length??batches?.results.length??0)>pageSize,page};
}

export function financeCsv(rows:FinanceRecord[]) {
 const heading="application_number,course,batch,application_date,review_status,payment_status,recorded_fee_inr,channel,order_reference,payment_reference,billing_recorded";
 return "\ufeff"+[heading,...rows.map(row=>[
  row.id,row.slug,row.batch,row.created_at,reviewLabels[row.review_state]??row.review_state,
  paymentLabels[row.payment_state as keyof typeof paymentLabels]??row.payment_state,(row.amount/100).toFixed(2),
  row.channel,row.order_id,row.payment_id,row.billingSaved?"yes":"no",
 ].map(csvCell).join(","))].join("\r\n");
}
