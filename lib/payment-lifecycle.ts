// Swarm 2 payment lifecycle: seat holds, late payments, refund approvals, chargebacks and webhook replay tracking.
// Every entry point checks its feature flag first. With every flag OFF nothing here writes or changes behaviour.
// Existing applications.payment_state values are never given new meanings; new states live in new tables.
import {isLateAdmitted} from "./batch-extras";
import {audit,certificateAction} from "./admin-controls";
import {db,heldSeatCountSql,markPaid,markRefunded,paymentMode,type Application} from "./enrollment";
import {flagEnabled,readFlags,type FeatureFlags} from "./feature-flags";

export const refundPattern=/^rfnd_[A-Za-z0-9]{5,40}$/;
export const disputePattern=/^disp_[A-Za-z0-9]{5,40}$/;
const paymentIdPattern=/^pay_[A-Za-z0-9]{5,40}$/;
const batchPattern=/^[a-z0-9][a-z0-9-]{0,29}$/;
const iso=()=>new Date().toISOString();
const newId=(prefix:string)=>prefix+"_"+crypto.randomUUID().replace(/-/g,"").slice(0,20);
const hex=(bytes:ArrayBuffer)=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,"0")).join("");
const stableId=async(prefix:string,value:string)=>prefix+"_"+hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))).slice(0,24);

export async function lifecycleFlags():Promise<FeatureFlags>{return readFlags(db());}
export const anyPaymentFlag=(f:FeatureFlags)=>f.seat_hold||f.late_payment||f.refund_flow||f.chargeback_dispute;

// ---------------------------------------------------------------- seat holds
export type SeatHold={application_id:string;slug:string;batch:string;held_at:number;expires_at:number;status:string;updated_at:number};
export const holdIsLive=(h:Pick<SeatHold,"status"|"expires_at">|null|undefined,now=Date.now())=>!!h&&(h.status==="bank_pending"||h.status==="converted"||(h.status==="active"&&h.expires_at>now));

export async function getSeatHold(applicationId:string){
 return db().prepare("SELECT * FROM seat_holds WHERE application_id=?").bind(applicationId).first<SeatHold>();
}

export type HoldResult={state:"held"|"bank_pending"|"converted";expiresAt:number;minutes:number}|{state:"full"};
// Holds a seat when the student reaches payment. Returns null when the seat_hold flag is OFF.
// One statement decides the last seat, so two students racing for it cannot both win.
export async function acquireSeatHold(row:Pick<Application,"id"|"slug"|"batch"|"payment_state">):Promise<HoldResult|null>{
 const flags=await lifecycleFlags();
 if(!flags.seat_hold)return null;
 const d=db(),now=Date.now(),minutes=flags.seat_hold_minutes;
 const current=await getSeatHold(row.id);
 if(current&&holdIsLive(current,now))return {state:current.status==="converted"?"converted":current.status==="bank_pending"?"bank_pending":"held",expiresAt:current.expires_at,minutes};
 await d.prepare("UPDATE seat_holds SET status='expired',updated_at=? WHERE status='active' AND expires_at<=?").bind(now,now).run();
 await d.prepare(`INSERT INTO seat_holds(application_id,slug,batch,held_at,expires_at,status,updated_at)
  SELECT ?,?,?,?,?,'active',? WHERE NOT EXISTS (SELECT 1 FROM batch_rules r WHERE r.slug=? AND r.batch=? AND r.application_limit>0 AND ${heldSeatCountSql("r",true)}>=r.application_limit)
  ON CONFLICT(application_id) DO UPDATE SET slug=excluded.slug,batch=excluded.batch,held_at=excluded.held_at,expires_at=excluded.expires_at,status='active',updated_at=excluded.updated_at
  WHERE seat_holds.status IN ('expired','released') OR (seat_holds.status='active' AND seat_holds.expires_at<=?)`)
  .bind(row.id,row.slug,row.batch,now,now+minutes*60000,now,row.slug,row.batch,row.id,now).run();
 const saved=await getSeatHold(row.id);
 if(saved&&holdIsLive(saved,Date.now()))return {state:saved.status==="converted"?"converted":saved.status==="bank_pending"?"bank_pending":"held",expiresAt:saved.expires_at,minutes};
 return {state:"full"};
}

// The bank has authorized but not captured: keep the seat until the gateway answers.
export async function holdForBank(applicationId:string){
 const now=Date.now();
 await db().prepare("UPDATE seat_holds SET status='bank_pending',updated_at=? WHERE application_id=? AND status='active' AND expires_at>?").bind(now,applicationId,now).run();
}
export async function convertHold(applicationId:string){
 await db().prepare("UPDATE seat_holds SET status='converted',updated_at=? WHERE application_id=? AND status<>'converted'").bind(Date.now(),applicationId).run();
}
export async function releaseHold(applicationId:string){
 await db().prepare("UPDATE seat_holds SET status='released',updated_at=? WHERE application_id=? AND status IN ('active','bank_pending')").bind(Date.now(),applicationId).run();
}
// The bank said no. The student keeps whatever hold time is left; a hold that already ran out expires now.
export async function bankDeclined(applicationId:string){
 const now=Date.now();
 await db().prepare("UPDATE seat_holds SET status=CASE WHEN expires_at>? THEN 'active' ELSE 'expired' END,updated_at=? WHERE application_id=? AND status='bank_pending'").bind(now,now,applicationId).run();
}

// ---------------------------------------------------------------- late payments
export type LatePayment={id:string;application_id:string;order_id:string|null;payment_id:string|null;amount:number;payment_mode:string;reason:string;status:string;target_batch:string|null;resolved_by:string|null;resolved_at:string|null;created_at:string};

async function batchClosed(row:Pick<Application,"id"|"slug"|"batch">){
 const now=iso();
 const r=await db().prepare(`SELECT
   EXISTS(SELECT 1 FROM batch_rules WHERE slug=? AND batch=? AND closes_at<>'' AND closes_at<=?) AS deadline,
   EXISTS(SELECT 1 FROM course_settings WHERE slug=? AND (status='closed' OR batch<>?)) AS closed`).bind(row.slug,row.batch,now,row.slug,row.batch).first<{deadline:number;closed:number}>();
 return !!((r?.deadline&&!await isLateAdmitted(row.slug,row.batch,row.id))||r?.closed);
}

// Why a captured payment must wait for an administrator, or null when it can be applied normally.
// A hold that ran out only matters when its seat has since gone to someone else.
export async function latePaymentReason(row:Pick<Application,"id"|"slug"|"batch">,flags?:FeatureFlags):Promise<"hold_expired"|"batch_closed"|null>{
 const f=flags??await lifecycleFlags();
 if(!f.late_payment)return null;
 if(await batchClosed(row))return "batch_closed";
 if(!f.seat_hold)return null;
 const hold=await getSeatHold(row.id);
 if(!hold||holdIsLive(hold))return null;
 const full=await db().prepare(`SELECT 1 AS full FROM batch_rules r WHERE r.slug=? AND r.batch=? AND r.application_limit>0 AND ${heldSeatCountSql("r",true)}>=r.application_limit`).bind(row.slug,row.batch,row.id).first();
 return full?"hold_expired":null;
}

// Idempotent by payment_id: a replayed capture never creates a second queue entry. Never refunds.
export async function recordLatePayment(row:Pick<Application,"id"|"order_id">,paymentId:string,amount:number,mode:string,reason:"hold_expired"|"batch_closed"){
 const r=await db().prepare("INSERT INTO late_payments(id,application_id,order_id,payment_id,amount,payment_mode,reason,status,created_at) VALUES(?,?,?,?,?,?,?,'pending_admin',?) ON CONFLICT(payment_id) DO NOTHING")
  .bind(newId("late"),row.id,row.order_id,paymentId,amount,mode,reason,iso()).run();
 if(r.meta.changes)await audit("razorpay webhook","late payment "+paymentId+" queued for admin ("+reason.replace("_"," ")+")",row.id);
 return r.meta.changes===1;
}
export async function latePaymentFor(applicationId:string){
 return db().prepare("SELECT * FROM late_payments WHERE application_id=? ORDER BY created_at DESC LIMIT 1").bind(applicationId).first<LatePayment>();
}
export async function latePaymentQueue(limit=50){
 return (await db().prepare("SELECT * FROM late_payments WHERE status='pending_admin' ORDER BY created_at LIMIT ?").bind(limit).all<LatePayment>()).results;
}

type Outcome={ok:true;message:string}|{ok:false;error:string;status:number};
const bad=(error:string,status=409):Outcome=>({ok:false,error,status});

const OPEN_REFUND="status NOT IN ('rejected','failed')";

// Admin decision for a queued late payment: move the student to a batch, or start a refund. Never automatic.
export async function resolveLatePayment(actor:string,lateId:string,action:string,targetBatch:string):Promise<Outcome>{
 const flags=await lifecycleFlags();
 if(!flags.late_payment)return bad("Late payment handling is switched off.",404);
 const d=db();
 const late=await d.prepare("SELECT * FROM late_payments WHERE id=?").bind(lateId).first<LatePayment>();
 if(!late)return bad("Late payment not found.",404);
 if(late.status!=="pending_admin")return bad("This late payment was already resolved.");
 const row=await d.prepare("SELECT * FROM applications WHERE id=?").bind(late.application_id).first<Application>();
 if(!row)return bad("Application not found.",404);
 if(action==="refund"){
  if(!late.payment_id)return bad("No payment reference to refund.");
  if(!Number.isSafeInteger(late.amount)||late.amount<=0)return bad("No valid payment amount to refund.");
  const now=iso(),refundId=await stableId("rf",late.id+":late");
  // Atomic cap check + claim in one transaction so combined open refunds can never exceed late.amount.
  const results=await d.batch([
   d.prepare(`INSERT INTO payment_refunds(id,application_id,payment_id,amount,kind,status,reason,requested_by,approved_by,created_at,updated_at)
    SELECT ?,?,?,?,'standard','pending',?,?,?,?,? WHERE EXISTS (SELECT 1 FROM late_payments WHERE id=? AND status='pending_admin')
    AND (SELECT COALESCE(SUM(amount),0) FROM payment_refunds WHERE application_id=? AND payment_id=? AND ${OPEN_REFUND})+?<=?
    ON CONFLICT(id) DO NOTHING`)
    .bind(refundId,row.id,late.payment_id,late.amount,"Late payment ("+late.reason.replace("_"," ")+")",actor,actor,now,now,late.id,row.id,late.payment_id,late.amount,late.amount),
   d.prepare("UPDATE late_payments SET status='refund_initiated',resolved_by=?,resolved_at=? WHERE id=? AND status='pending_admin' AND EXISTS (SELECT 1 FROM payment_refunds WHERE id=?)")
    .bind(actor,now,late.id,refundId),
  ]);
  if(!results[0]?.meta.changes||!results[1]?.meta.changes){
   const stillPending=await d.prepare("SELECT 1 AS one FROM late_payments WHERE id=? AND status='pending_admin'").bind(late.id).first();
   return stillPending?bad("Total refunds cannot exceed the amount paid."):bad("This late payment was already resolved.");
  }
  await audit(actor,"late payment "+late.payment_id+" set for refund; issue it in Razorpay",row.id);
  return {ok:true,message:"refund"};
 }
 if(action!=="move")return bad("Choose move or refund.",400);
 const mode=paymentMode();
 // A test capture never grants live access.
 if(!mode||late.payment_mode!==mode)return bad("This payment was made in "+late.payment_mode+" mode and cannot grant access while checkout is in "+(mode??"no")+" mode.");
 const batch=targetBatch.trim().toLowerCase();
 if(!batchPattern.test(batch))return bad("Enter a valid batch ID.",400);
 const full=await d.prepare(`SELECT 1 AS full FROM batch_rules r WHERE r.slug=? AND r.batch=? AND r.application_limit>0 AND ${heldSeatCountSql("r",true)}>=r.application_limit`).bind(row.slug,batch,row.id).first();
 if(full)return bad("That batch is full. Choose another batch or refund.");
 if(!late.payment_id)return bad("No payment reference to apply.");
 const next=mode==="test"?"test_paid":"paid",now=iso();
 try{
  const results=await d.batch([
   d.prepare("UPDATE late_payments SET status='moved_batch',target_batch=?,resolved_by=?,resolved_at=? WHERE id=? AND status='pending_admin' AND EXISTS (SELECT 1 FROM applications WHERE id=? AND payment_state='unpaid' AND payment_id IS NULL)").bind(batch,actor,now,late.id,row.id),
   d.prepare("UPDATE applications SET batch=?,payment_id=?,payment_state=?,review_state=CASE WHEN review_state<>'declined' THEN 'accepted' ELSE review_state END,class_access=CASE WHEN review_state<>'declined' THEN 1 ELSE class_access END WHERE id=? AND payment_state='unpaid' AND payment_id IS NULL AND EXISTS (SELECT 1 FROM late_payments WHERE id=? AND status='moved_batch' AND resolved_at=?)").bind(batch,late.payment_id,next,row.id,late.id,now),
  ]);
  if(!results[1]?.meta.changes)return bad("The application changed. Reload and try again.");
 }catch{return bad("The student already has an application in that batch.");}
 await d.prepare("INSERT INTO seat_holds(application_id,slug,batch,held_at,expires_at,status,updated_at) VALUES(?,?,?,?,?,'converted',?) ON CONFLICT(application_id) DO UPDATE SET batch=excluded.batch,status='converted',updated_at=excluded.updated_at").bind(row.id,row.slug,batch,Date.now(),Date.now(),Date.now()).run();
 await audit(actor,"late payment "+late.payment_id+" applied; moved to batch "+batch,row.id);
 return {ok:true,message:"moved"};
}

// ---------------------------------------------------------------- refunds
export type Refund={id:string;application_id:string;payment_id:string|null;gateway_refund_id:string|null;amount:number;kind:string;status:string;reason:string;requested_by:string;approved_by:string|null;created_at:string;updated_at:string};

// The most that may ever be refunded against one payment reference of an application.
async function refundCap(row:Application,paymentId:string){
 if(paymentId===row.payment_id)return row.payment_state==="paid"||row.payment_state==="test_paid"||row.payment_state==="refunded"?row.amount:0;
 const late=await db().prepare("SELECT amount FROM late_payments WHERE application_id=? AND payment_id=?").bind(row.id,paymentId).first<number>("amount");
 if(late)return late;
 return 0;
}

// Administrators only (enforced by the route).
// `requestKey` makes a double-clicked form create one row.
export async function requestRefund(actor:string,input:{id:string;paymentId?:string;amount:string;kind?:string;reason?:string;requestKey?:string}):Promise<Outcome>{
 const flags=await lifecycleFlags();
 if(!flags.refund_flow)return bad("Refund approvals are switched off.",404);
 const d=db();
 const row=await d.prepare("SELECT * FROM applications WHERE id=?").bind(input.id).first<Application>();
 if(!row)return bad("Application not found.",404);
 const duplicate=input.kind==="duplicate";
 const paymentId=(input.paymentId?.trim()||row.payment_id||"");
 if(!paymentId)return bad("No verified payment to refund.");
 if(duplicate&&paymentId===row.payment_id)return bad("A duplicate refund must name the extra payment, not the enrolled one.",400);
 if(duplicate&&!paymentIdPattern.test(paymentId))return bad("Enter the duplicate Razorpay payment ID.",400);
 const amount=Math.round(Number(input.amount)*100);
 if(!Number.isSafeInteger(amount)||amount<=0)return bad("Enter a refund amount.",400);
 const cap=duplicate?(await refundCap(row,paymentId)||row.amount):await refundCap(row,paymentId);
 if(cap<=0)return bad("This payment is not verified, so it cannot be refunded here.");
 const kind=duplicate?"duplicate":amount<cap?"partial":"standard";
 const now=iso(),reason=(input.reason??"").trim().slice(0,300);
 const key=(input.requestKey??"").trim();
 const id=/^[A-Za-z0-9-]{8,64}$/.test(key)?await stableId("rf",row.id+":"+key):newId("rf");
 // One statement checks the running total, so concurrent requests can never exceed the amount paid.
 const r=await d.prepare(`INSERT INTO payment_refunds(id,application_id,payment_id,amount,kind,status,reason,requested_by,created_at,updated_at)
  SELECT ?,?,?,?,?,'requested',?,?,?,? WHERE (SELECT COALESCE(SUM(amount),0) FROM payment_refunds WHERE application_id=? AND payment_id=? AND ${OPEN_REFUND})+?<=?
  ON CONFLICT(id) DO NOTHING`).bind(id,row.id,paymentId,amount,kind,reason,actor,now,now,row.id,paymentId,amount,cap).run();
 if(!r.meta.changes){
  const exists=await d.prepare("SELECT 1 AS one FROM payment_refunds WHERE id=?").bind(id).first();
  return exists?{ok:true,message:"exists"}:bad("Total refunds cannot exceed the amount paid.");
 }
 await audit(actor,"refund requested: "+amount+" paise ("+kind+")",row.id);
 return {ok:true,message:"requested"};
}

export async function decideRefund(actor:string,refundId:string,decision:string):Promise<Outcome>{
 const flags=await lifecycleFlags();
 if(!flags.refund_flow)return bad("Refund approvals are switched off.",404);
 const d=db(),now=iso();
 const refund=await d.prepare("SELECT * FROM payment_refunds WHERE id=?").bind(refundId).first<Refund>();
 if(!refund)return bad("Refund not found.",404);
 if(decision==="approve"){
  const r=await d.prepare("UPDATE payment_refunds SET status='pending',approved_by=?,updated_at=? WHERE id=? AND status='requested'").bind(actor,now,refundId).run();
  if(!r.meta.changes)return bad("Only a requested refund can be approved.");
  await audit(actor,"refund approved: "+refund.amount+" paise; issue it in Razorpay",refund.application_id);
  return {ok:true,message:"approved"};
 }
 if(decision==="reject"){
  const r=await d.prepare("UPDATE payment_refunds SET status='rejected',approved_by=?,updated_at=? WHERE id=? AND status='requested'").bind(actor,now,refundId).run();
  if(!r.meta.changes)return bad("Only a requested refund can be rejected.");
  await audit(actor,"refund rejected",refund.application_id);
  return {ok:true,message:"rejected"};
 }
 // Manual outcome for refunds paid outside Razorpay (for example an offline payment).
 if(decision==="processed"||decision==="failed"){
  const r=await d.prepare("UPDATE payment_refunds SET status=?,updated_at=? WHERE id=? AND status='pending'").bind(decision,now,refundId).run();
  if(!r.meta.changes)return bad("Only an approved, pending refund can be closed.");
  await audit(actor,"refund marked "+decision,refund.application_id);
  if(decision==="processed")await applyRefundEffects(actor,refund.application_id,refund.payment_id);
  return {ok:true,message:decision};
 }
 return bad("Unknown decision.",400);
}

// A full refund of the enrolled payment withdraws access and the certificate. Duplicate or late-payment refunds do not.
async function applyRefundEffects(actor:string,applicationId:string,paymentId:string|null){
 const d=db();
 const row=await d.prepare("SELECT * FROM applications WHERE id=?").bind(applicationId).first<Application>();
 if(!row||!paymentId||row.payment_id!==paymentId)return "none";
 const total=await d.prepare("SELECT COALESCE(SUM(amount),0) AS total FROM payment_refunds WHERE application_id=? AND payment_id=? AND status='processed' AND kind<>'duplicate'").bind(row.id,paymentId).first<number>("total")??0;
 if(total>=row.amount){
  if(await markRefunded(row,paymentId)){
   await audit(actor,"full refund recorded; class access removed",row.id);
   await certificateAction(actor,row.id,"revoke");
  }
  return "full";
 }
 await audit(actor,"partial refund of "+total+" paise; access unchanged",row.id);
 return "partial";
}

export async function refundsFor(applicationId:string){
 return (await db().prepare("SELECT * FROM payment_refunds WHERE application_id=? ORDER BY created_at").bind(applicationId).all<Refund>()).results;
}
export async function refundQueue(limit=50){
 return (await db().prepare("SELECT * FROM payment_refunds WHERE status IN ('requested','pending') ORDER BY created_at LIMIT ?").bind(limit).all<Refund>()).results;
}

async function applicationForPayment(paymentId:string){
 const d=db();
 const row=await d.prepare("SELECT * FROM applications WHERE payment_id=?").bind(paymentId).first<Application>();
 if(row)return row;
 const late=await d.prepare("SELECT application_id FROM late_payments WHERE payment_id=?").bind(paymentId).first<string>("application_id");
 return late?d.prepare("SELECT * FROM applications WHERE id=?").bind(late).first<Application>():null;
}

// refund.processed / refund.failed with refund_flow ON. Idempotent by gateway_refund_id.
// A refund for a payment we have not captured yet is parked and applied when the capture arrives.
export async function handleRefundWebhook(event:"refund.processed"|"refund.failed",refund:{id:string;paymentId:string;amount:number}){
 const d=db(),now=iso();
 const existing=await d.prepare("SELECT * FROM payment_refunds WHERE gateway_refund_id=?").bind(refund.id).first<Refund>();
 if(existing){
  if(existing.status==="processed"||existing.status===(event==="refund.failed"?"failed":"processed"))return "replay";
  await d.prepare("UPDATE payment_refunds SET status=?,updated_at=? WHERE id=?").bind(event==="refund.failed"?"failed":"processed",now,existing.id).run();
  if(event==="refund.processed")await applyRefundEffects("razorpay webhook",existing.application_id,existing.payment_id);
  return "updated";
 }
 const status=event==="refund.failed"?"failed":"processed";
 const match=await d.prepare("SELECT * FROM payment_refunds WHERE payment_id=? AND gateway_refund_id IS NULL AND status IN ('pending','approved') AND amount=? ORDER BY created_at LIMIT 1").bind(refund.paymentId,refund.amount).first<Refund>();
 if(match){
  try{await d.prepare("UPDATE payment_refunds SET status=?,gateway_refund_id=?,updated_at=? WHERE id=? AND gateway_refund_id IS NULL").bind(status,refund.id,now,match.id).run();}
  catch{return "replay";}
  if(status==="processed")await applyRefundEffects("razorpay webhook",match.application_id,match.payment_id);
  return "matched";
 }
 const row=await applicationForPayment(refund.paymentId);
 if(!row){
  // Out of order: refund before capture. Remember it; the capture handler applies it.
  if(status==="processed")await d.prepare("INSERT INTO payment_webhook_events(event_key,event_type,payment_mode,received_at,outcome) VALUES(?,?,?,?,?) ON CONFLICT(event_key) DO NOTHING")
   .bind("orphan-refund:"+refund.paymentId+":"+refund.id,"refund.orphan",paymentMode()??"",Date.now(),String(refund.amount)).run();
  await audit("razorpay webhook","refund for unknown payment "+refund.paymentId,"payments");
  return "orphan";
 }
 const enrolled=row.payment_id===refund.paymentId;
 const late=!enrolled&&!!await d.prepare("SELECT 1 AS one FROM late_payments WHERE payment_id=?").bind(refund.paymentId).first();
 const kind=!enrolled&&!late?"duplicate":refund.amount<row.amount?"partial":"standard";
 try{
  await d.prepare("INSERT INTO payment_refunds(id,application_id,payment_id,gateway_refund_id,amount,kind,status,reason,requested_by,approved_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING")
   .bind(await stableId("rf",refund.id),row.id,refund.paymentId,refund.id,refund.amount,kind,status,"Issued in Razorpay","razorpay webhook","razorpay dashboard",now,now).run();
 }catch{return "replay";}
 if(status==="processed"&&enrolled)await applyRefundEffects("razorpay webhook",row.id,refund.paymentId);
 return "recorded";
}

// ---------------------------------------------------------------- chargebacks
export type Dispute={id:string;application_id:string;payment_id:string|null;gateway_dispute_id:string|null;status:string;access_paused:number;linked_refund_id:string|null;notes:string;opened_at:string;updated_at:string};
const disputeRank:Record<string,number>={open:0,evidence_submitted:1,won:2,lost:2};
export const disputeStatusFor=(event:string)=>event==="payment.dispute.won"?"won":event==="payment.dispute.lost"?"lost":event==="payment.dispute.under_review"?"evidence_submitted":event.startsWith("payment.dispute.")?"open":null;

async function upsertDispute(row:Application,gatewayId:string,paymentId:string,status:string){
 const d=db(),now=iso();
 const current=await d.prepare("SELECT * FROM payment_disputes WHERE gateway_dispute_id=?").bind(gatewayId).first<Dispute>();
 if(current){
  // Never move backwards: a late "created" after "won" changes nothing.
  if(current.status===status||(disputeRank[status]??0)<(disputeRank[current.status]??0)||current.status==="won"||current.status==="lost")return "replay";
  await d.prepare("UPDATE payment_disputes SET status=?,access_paused=CASE WHEN ?='won' THEN 0 ELSE access_paused END,updated_at=? WHERE id=?").bind(status,status,now,current.id).run();
  await audit("razorpay webhook","chargeback "+gatewayId+" now "+status+(status==="won"?"; access restored":""),row.id);
  return "updated";
 }
 const refund=await d.prepare("SELECT id FROM payment_refunds WHERE application_id=? AND payment_id=? AND status IN ('processed','pending','approved') ORDER BY created_at DESC LIMIT 1").bind(row.id,paymentId).first<string>("id");
 const paused=status==="won"||refund?0:1;
 const notes=refund?"A refund already exists for this payment; use refund "+refund+" as the dispute response.":"";
 const r=await d.prepare("INSERT INTO payment_disputes(id,application_id,payment_id,gateway_dispute_id,status,access_paused,linked_refund_id,notes,opened_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(gateway_dispute_id) DO NOTHING")
  .bind(await stableId("dp",gatewayId),row.id,paymentId,gatewayId,status,paused,refund??null,notes,now,now).run();
 if(r.meta.changes)await audit("razorpay webhook","chargeback "+gatewayId+" opened ("+status+")"+(paused?"; new-class access paused":refund?"; existing refund linked":""),row.id);
 return r.meta.changes?"opened":"replay";
}

export async function handleDisputeWebhook(event:string,dispute:{id:string;paymentId:string}){
 const status=disputeStatusFor(event);
 if(!status)return "ignored";
 const row=await applicationForPayment(dispute.paymentId);
 if(!row){
  // Out of order: dispute before capture. Parked and applied when the capture arrives.
  await db().prepare("INSERT INTO payment_webhook_events(event_key,event_type,payment_mode,received_at,outcome) VALUES(?,?,?,?,?) ON CONFLICT(event_key) DO UPDATE SET outcome=excluded.outcome")
   .bind("orphan-dispute:"+dispute.paymentId+":"+dispute.id,"dispute.orphan",paymentMode()??"",Date.now(),status).run();
  await audit("razorpay webhook","chargeback for unknown payment "+dispute.paymentId,"payments");
  return "orphan";
 }
 return upsertDispute(row,dispute.id,dispute.paymentId,status);
}

export async function disputesFor(applicationId:string){
 return (await db().prepare("SELECT * FROM payment_disputes WHERE application_id=? ORDER BY opened_at").bind(applicationId).all<Dispute>()).results;
}
export async function openDisputes(limit=50){
 return (await db().prepare("SELECT * FROM payment_disputes WHERE status IN ('open','evidence_submitted') ORDER BY opened_at LIMIT ?").bind(limit).all<Dispute>()).results;
}
// New live classes pause during an open (or lost) chargeback. Recordings and certificates are not affected.
// Pages that show live-class links should call this; with the flag OFF it is always false.
export async function newClassAccessPaused(applicationId:string){
 if(!(await lifecycleFlags()).chargeback_dispute)return false;
 return !!await db().prepare("SELECT 1 AS one FROM payment_disputes WHERE application_id=? AND access_paused=1 AND status IN ('open','evidence_submitted','lost')").bind(applicationId).first();
}
export async function addDisputeNote(actor:string,disputeId:string,raw:string,status:string):Promise<Outcome>{
 if(!(await lifecycleFlags()).chargeback_dispute)return bad("Chargeback cases are switched off.",404);
 const note=raw.trim().slice(0,500);
 const next=status==="evidence_submitted"?"evidence_submitted":"";
 const current=await db().prepare("SELECT * FROM payment_disputes WHERE id=?").bind(disputeId).first<Dispute>();
 if(!current)return bad("Dispute not found.",404);
 if(!note&&!next)return bad("Add a note.",400);
 await db().prepare("UPDATE payment_disputes SET notes=CASE WHEN ?='' THEN notes ELSE trim(notes||char(10)||?) END,status=CASE WHEN ?<>'' AND status='open' THEN ? ELSE status END,updated_at=? WHERE id=?").bind(note,note,next,next,iso(),disputeId).run();
 await audit(actor,"chargeback note"+(next?" (evidence submitted)":""),current.application_id);
 return {ok:true,message:"saved"};
}

// ---------------------------------------------------------------- capture hooks
// Applies refunds and disputes that arrived before this payment was captured.
export async function applyParkedEvents(row:Application,paymentId:string,flags:FeatureFlags){
 const d=db();
 const parked=(await d.prepare("SELECT event_key,event_type,outcome FROM payment_webhook_events WHERE event_key LIKE ? OR event_key LIKE ?").bind("orphan-refund:"+paymentId+":%","orphan-dispute:"+paymentId+":%").all<{event_key:string;event_type:string;outcome:string}>()).results;
 const fresh=await d.prepare("SELECT * FROM applications WHERE id=?").bind(row.id).first<Application>()??row;
 for(const item of parked){
  const gatewayId=item.event_key.split(":")[2]??"";
  if(item.event_type==="refund.orphan"&&flags.refund_flow&&refundPattern.test(gatewayId))await handleRefundWebhook("refund.processed",{id:gatewayId,paymentId,amount:Number(item.outcome)});
  if(item.event_type==="dispute.orphan"&&flags.chargeback_dispute&&disputePattern.test(gatewayId))await upsertDispute(fresh,gatewayId,paymentId,item.outcome);
 }
}

export type CaptureOutcome="applied"|"late"|"failed";
// Capture handling shared by the webhook, verify and reconcile paths when payment flags are ON.
export async function applyCapture(row:Application,paymentId:string,amount:number,flags:FeatureFlags):Promise<CaptureOutcome>{
 const mode=paymentMode();
 if(row.payment_state==="unpaid"&&!row.payment_id){
  const reason=await latePaymentReason(row,flags);
  if(reason&&mode){await recordLatePayment(row,paymentId,amount,mode,reason);return "late";}
 }
 if(!await markPaid(row,paymentId))return "failed";
 if(flags.seat_hold)await convertHold(row.id);
 if(flags.refund_flow||flags.chargeback_dispute)await applyParkedEvents(row,paymentId,flags);
 return "applied";
}

// Webhook replay tracking. Only used when a payment flag is ON.
export async function webhookSeen(key:string){
 return !!await db().prepare("SELECT 1 AS one FROM payment_webhook_events WHERE event_key=?").bind(key).first();
}
export async function rememberWebhook(key:string,type:string,outcome:string){
 await db().prepare("INSERT INTO payment_webhook_events(event_key,event_type,payment_mode,received_at,outcome) VALUES(?,?,?,?,?) ON CONFLICT(event_key) DO NOTHING").bind(key,type,paymentMode()??"",Date.now(),outcome).run();
}

// ---------------------------------------------------------------- expired seat choice (Screen 29)
export type ExpiredSeatChoice={minutes:number;seatFree:boolean;waitlist:boolean};
// Real data only: null unless late_payment and seat_hold are ON, the application is unpaid, its hold really ended
// and no late payment is already waiting on an admin. seatFree is checked now, not remembered.
export async function expiredSeatChoice(row:Pick<Application,"id"|"slug"|"batch"|"payment_state">):Promise<ExpiredSeatChoice|null>{
  const flags=await lifecycleFlags();
  if(!flags.late_payment||!flags.seat_hold||row.payment_state!=="unpaid")return null;
  const hold=await getSeatHold(row.id);
  if(!hold||holdIsLive(hold))return null;
  const late=await latePaymentFor(row.id);
  if(late&&late.status==="pending_admin")return null;
  const full=await db().prepare(`SELECT 1 AS full FROM batch_rules r WHERE r.slug=? AND r.batch=? AND r.application_limit>0 AND ${heldSeatCountSql("r",true)}>=r.application_limit`).bind(row.slug,row.batch,row.id).first();
  return {minutes:flags.seat_hold_minutes,seatFree:!full,waitlist:await flagEnabled(db(),"waitlist_notify")};
}

// ---------------------------------------------------------------- student messages
export type StudentNotice={tone:"status"|"alert";text:string};
// Plain, short messages for the student. Empty when every related flag is OFF.
export async function studentPaymentNotices(row:Application):Promise<StudentNotice[]>{
 const flags=await lifecycleFlags();
 if(!anyPaymentFlag(flags))return [];
 const out:StudentNotice[]=[];
 if(flags.late_payment){
  const late=await latePaymentFor(row.id);
  if(late?.status==="pending_admin")out.push({tone:"status",text:"We received your payment after your seat hold ended. Our team will move you to another batch or refund you. Please do not pay again."});
  else if(late?.status==="refund_initiated")out.push({tone:"status",text:"Your late payment will be refunded to the original payment method."});
 }
 if(flags.seat_hold&&row.payment_state==="unpaid"){
  const hold=await getSeatHold(row.id);
  if(hold&&!holdIsLive(hold)&&!out.length)out.push({tone:"alert",text:"Your seat hold has expired. Start payment again to hold a seat if one is free."});
 }
 if(flags.refund_flow&&row.payment_state==="refunded")out.push({tone:"status",text:"Your enrollment was withdrawn after a full refund. Class access and any certificate have been removed."});
 if(flags.chargeback_dispute&&await newClassAccessPaused(row.id))out.push({tone:"alert",text:"New live classes are paused while a payment dispute is reviewed. Past recordings and your certificate stay available."});
 return out;
}

const timeFormat=new Intl.DateTimeFormat("en-IN",{timeStyle:"short",timeZone:"Asia/Kolkata"});
export const holdMessage=(hold:HoldResult)=>hold.state==="full"
 ?"This batch is full right now. A seat may free up in a few minutes."
 :hold.state==="bank_pending"
  ?"Your bank is still confirming the payment. Your seat stays held until it answers. Please do not pay again."
  :hold.state==="converted"?"":"Your seat is held until "+timeFormat.format(new Date(hold.expiresAt))+" IST ("+hold.minutes+" minutes). Finish payment before then.";
