// Swarm 4 student flows: withdraw and refund request, offline payment slip, live payment state.
// Every entry point is gated by a default-OFF flag. No new tables: reuses payment_refunds and offline_payment_proofs.
import {audit} from "./admin-controls";
import {batchGate} from "./batch-gate";
import {isLateAdmitted} from "./batch-extras";
import {cfg,db,getOwnedApplication,lookup,type Application} from "./enrollment";
import {flagEnabled} from "./feature-flags";
import {getSeatHold,holdIsLive,latePaymentFor,refundsFor,requestRefund} from "./payment-lifecycle";

export type Result={ok:true;message:string}|{ok:false;error:string;status:number};
const bad=(error:string,status=400):Result=>({ok:false,error,status});
export const MAX_PROOF_BYTES=4*1024*1024;
export const referencePattern=/^[A-Za-z0-9][A-Za-z0-9 /_-]{5,39}$/;
export {refPattern} from "./form-workflows";

// ---------------------------------------------------------------- withdraw
export async function withdrawState(row:Application){
 const refunds=await refundsFor(row.id);
 const open=refunds.find(r=>r.status!=="rejected"&&r.status!=="failed")??null;
 return {eligible:row.payment_state==="paid",refund:open};
}

export async function requestWithdrawal(userId:string,applicationId:string,reasonRaw:string):Promise<Result>{
 if(!await flagEnabled(db(),"student_withdraw"))return bad("Not found.",404);
 const row=await getOwnedApplication(applicationId,userId);
 if(!row)return bad("Application not found.",404);
 if(row.payment_state!=="paid")return bad("Only a paid enrolment can be withdrawn.",409);
 const state=await withdrawState(row);
 if(state.refund)return {ok:true,message:"exists"};
 const reason=("Student withdrawal: "+reasonRaw.trim()).slice(0,300);
 const out=await requestRefund("student:"+userId,{id:row.id,paymentId:row.payment_id??undefined,amount:(row.amount/100).toFixed(2),reason,requestKey:"withdraw"});
 if(!out.ok)return bad(out.error,out.status===404?409:out.status);
 if(out.message!=="exists")await audit("student:"+userId,"student_withdraw_requested",row.id);
 return {ok:true,message:out.message==="exists"?"exists":"saved"};
}

// ---------------------------------------------------------------- offline slip
export function proofType(bytes:Uint8Array){
 if(bytes.length<16)return "";
 if(bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return "image/jpeg";
 if([137,80,78,71,13,10,26,10].every((x,i)=>bytes[i]===x))return "image/png";
 const dec=(a:number,b:number)=>new TextDecoder().decode(bytes.slice(a,b));
 if(dec(0,5)==="%PDF-")return "application/pdf";
 if(dec(0,4)==="RIFF"&&dec(8,12)==="WEBP")return "image/webp";
 return "";
}
export async function offlineProofsFor(applicationId:string){
 const r=await db().prepare("SELECT id,reference,amount,status,created_at FROM offline_payment_proofs WHERE application_id=? ORDER BY created_at DESC LIMIT 10").bind(applicationId).all<{id:string;reference:string;amount:number;status:string;created_at:string}>();
 return r.results??[];
}

export async function submitOfflineProof(userId:string,applicationId:string,referenceRaw:string,file:File|null):Promise<Result>{
 const d=db();
 if(!await flagEnabled(d,"offline_payment"))return bad("Not found.",404);
 const row=await getOwnedApplication(applicationId,userId);
 if(!row)return bad("Application not found.",404);
 if(row.payment_state!=="unpaid"||row.review_state==="declined")return bad("This application is not waiting for a payment.",409);
 const course=await lookup(row.slug);
 {const gate=batchGate(course,"slip",row.batch,{latePass:await isLateAdmitted(row.slug,row.batch,row.id)});if(!gate.ok)return bad(gate.message,409);}
 const reference=referenceRaw.trim();
 if(!referencePattern.test(reference))return bad("Enter the bank or UPI reference (6 to 40 letters or digits).");
 if(!file||typeof file==="string"||file.size<=0)return bad("Attach your payment slip.");
 if(file.size>MAX_PROOF_BYTES)return bad("The slip must be 4 MB or smaller.",413);
 const bytes=new Uint8Array(await file.arrayBuffer());
 const type=proofType(bytes);
 if(!type)return bad("Upload a JPG, PNG, WebP or PDF slip.",415);
 const open=await d.prepare("SELECT id FROM offline_payment_proofs WHERE application_id=? AND (status='submitted' OR reference=?) LIMIT 1").bind(row.id,reference).first();
 if(open)return {ok:true,message:"exists"};
 const id="op_"+crypto.randomUUID().replace(/-/g,"").slice(0,20);
 const key="offline-proofs/"+row.id+"/"+id;
 const bucket=cfg.BUCKET;
 if(!bucket)return bad("Uploads are unavailable right now.",503);
 await bucket.put(key,bytes,{httpMetadata:{contentType:type}});
 const now=new Date().toISOString();
 const ins=await d.prepare("INSERT INTO offline_payment_proofs(id,application_id,reference,amount,proof_key,status,created_at) SELECT ?,?,?,?,?,'submitted',? WHERE NOT EXISTS(SELECT 1 FROM offline_payment_proofs WHERE application_id=? AND (status='submitted' OR reference=?))").bind(id,row.id,reference,row.amount,key,now,row.id,reference).run();
 if(!ins.meta.changes){await bucket.delete(key);return {ok:true,message:"exists"};}
 await audit("student:"+userId,"offline_proof_submitted",row.id);
 return {ok:true,message:"saved"};
}

// ---------------------------------------------------------------- live state
export type LiveState={paymentState:string;state:"paid"|"pending"|"hold_expired"|"late"|"open";};
export async function liveState(row:Application):Promise<LiveState>{
 if(row.payment_state==="paid"||row.payment_state==="test_paid"||row.payment_state==="waived")return {paymentState:row.payment_state,state:"paid"};
 const late=await latePaymentFor(row.id).catch(()=>null);
 if(late)return {paymentState:row.payment_state,state:"late"};
 const hold=await getSeatHold(row.id).catch(()=>null);
 if(hold&&hold.status==="expired")return {paymentState:row.payment_state,state:"hold_expired"};
 if(hold&&hold.status==="active"&&!holdIsLive(hold))return {paymentState:row.payment_state,state:"hold_expired"};
 return {paymentState:row.payment_state,state:hold?"pending":"open"};
}
