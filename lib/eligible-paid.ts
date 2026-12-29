// "Eligible paid" = the students whose fee counts for a minimum-enrollment check and for expert earnings.
// It reuses the site's own paid meaning (paidStatesSql: verified `paid`, plus `test_paid` only while the site is in test mode),
// then removes: declined applications, batches that were cancelled, and students whose fee was fully refunded
// (any refund that is not rejected or failed counts, so a refund still waiting for approval is not paid out as earnings).
// A partly refunded fee stays eligible but only its remaining amount is gross collections.
import {db,paidStatesSql} from "./enrollment";
import {getExtras} from "./batch-extras";

export type EligiblePaid={count:number;grossPaise:number;byBatch:Record<string,{count:number;grossPaise:number}>};

export async function eligiblePaid(slug:string,batch?:string):Promise<EligiblePaid>{
 const out:EligiblePaid={count:0,grossPaise:0,byBatch:{}};
 if(!/^[a-z0-9-]{1,90}$/.test(slug)||(batch!==undefined&&batch!==""&&!/^[A-Za-z0-9_-]{1,30}$/.test(batch)))return out;
 const scoped=!!batch;
 const rows=(await db().prepare(
  "SELECT a.batch AS batch,a.amount AS amount,COALESCE((SELECT SUM(r.amount) FROM payment_refunds r WHERE r.application_id=a.id AND r.status NOT IN ('rejected','failed') AND r.kind<>'duplicate'),0) AS refunded "
  +"FROM applications a WHERE a.slug=? "+(scoped?"AND a.batch=? ":"")+"AND a.payment_state IN ("+paidStatesSql()+") AND a.review_state<>'declined' AND a.amount>0"
 ).bind(...(scoped?[slug,batch]:[slug])).all<{batch:string;amount:number;refunded:number}>()).results;
 const cancelled=new Map<string,boolean>();
 for(const r of rows){
  const net=r.amount-r.refunded;
  if(net<=0)continue;
  if(!cancelled.has(r.batch))cancelled.set(r.batch,!!(await getExtras(slug,r.batch)).cancelledAt);
  if(cancelled.get(r.batch))continue;
  out.count++;out.grossPaise+=net;
  const b=out.byBatch[r.batch]??={count:0,grossPaise:0};b.count++;b.grossPaise+=net;
 }
 return out;
}
export const eligiblePaidCount=async(slug:string,batch?:string)=>(await eligiblePaid(slug,batch)).count;
