import {STUDENT_PRIVACY_VERSION} from "@/lib/student-privacy";
import {z} from "zod";
import {applicationsOpen,db,getApplication,getOwnedApplication,lookup,paymentAmount,paymentMode,type Application} from "./enrollment";
import {getBatchRules} from "./admin-controls"
import {batchGate} from "./batch-gate";
import {isLateAdmitted} from "./batch-extras";
import {cDayNumber} from "./courses";

export const billingSchema=z.object({
 name:z.string().trim().min(2).max(100),
 addressLine:z.string().trim().min(4).max(180),
 addressExtra:z.string().trim().max(150),
 city:z.string().trim().min(2).max(80),
 state:z.string().trim().min(2).max(80),
 pin:z.string().trim().regex(/^[1-9]\d{5}$/),
});
export type BillingAddress=z.infer<typeof billingSchema>;

export const checkoutUrl=(step:"billing"|"payment"|"receipt",id:string)=>"/apply"+(step==="receipt"?"":"/"+step)+"?ref="+encodeURIComponent(id);

export async function checkoutApplication(id:string,cookie?:string,userId?:string){
 const [cookieId,token]=(cookie??"").split(".");
 const byCode=cookieId===id&&token?await getApplication(id,token):null;
 return {row:byCode??(userId?await getOwnedApplication(id,userId):null),token:byCode?token:undefined};
}

export {paymentAmount};

export async function checkoutStatus(row:Application){
 const course=await lookup(row.slug);
 const amount=paymentAmount(row),mode=paymentMode();
 if(cDayNumber(row.slug))return {course,amount,mode,available:false,wrongMode:false,orderMode:row.payment_order_mode,message:"Use the application for the complete course."};
 if(row.payment_state!=="unpaid")return {course,amount,mode,available:false,wrongMode:false,orderMode:row.payment_order_mode,message:"This application already has a payment record."};
 {const gate=batchGate(course,"pay",row.batch,{latePass:await isLateAdmitted(row.slug,row.batch,row.id)});if(!gate.ok)return {course,amount,mode,available:false,wrongMode:false,orderMode:row.payment_order_mode,message:gate.message};}
 if(!course||!applicationsOpen(course)||course.batch!==row.batch||row.review_state==="declined"||(await getBatchRules(row.slug,row.batch)).payment_paused)return {course,amount,mode,available:false,wrongMode:false,orderMode:row.payment_order_mode,message:"This batch is not accepting online payments right now."};
 if(!Number.isSafeInteger(amount)||amount<=0)return {course,amount,mode,available:false,wrongMode:false,orderMode:row.payment_order_mode,message:"The fee for this application could not be confirmed."};
 if(!mode)return {course,amount,mode,available:false,wrongMode:false,orderMode:row.payment_order_mode,message:"Online payments are not yet enabled. Your application is saved, and you can return to pay once checkout opens."};
 if(row.order_id&&row.payment_order_mode!==mode){
  return {
   course,amount,mode,available:false,wrongMode:true,orderMode:row.payment_order_mode,
   message:`Your previous checkout order was created in ${row.payment_order_mode??"another"} mode and cannot be used while checkout is in ${mode} mode. Ask the organiser to reset your pending order, or contact support before retrying.`,
  };
 }
 return {course,amount,mode,available:true,wrongMode:false,orderMode:row.payment_order_mode,message:""};
}

export async function orderModesFor(ids:string[]){
 if(!ids.length)return new Map<string,string|null>();
 const rows=(await db().prepare("SELECT id,payment_order_mode FROM applications WHERE id IN ("+ids.map(()=>"?").join(",")+")").bind(...ids).all<{id:string;payment_order_mode:string|null}>()).results;
 return new Map(rows.map(r=>[r.id,r.payment_order_mode]));
}

export async function resetPaymentOrder(actor:string,id:string,rawReason=""){
 if(!/^SCS-[A-F0-9]{20}$/.test(id))return {ok:false as const,status:400 as const,code:"invalid" as const,error:"Invalid application reference."};
 const d=db();
 const row=await d.prepare("SELECT id,order_id,payment_order_mode,payment_id,payment_state FROM applications WHERE id=?").bind(id).first<Pick<Application,"id"|"order_id"|"payment_order_mode"|"payment_id"|"payment_state">>();
 if(!row)return {ok:false as const,status:404 as const,code:"not-found" as const,error:"Application not found."};
 if(row.payment_state!=="unpaid"||row.payment_id!==null){
  return {ok:false as const,status:409 as const,code:"blocked" as const,error:`Cannot reset payment order because payment status is ${row.payment_state}.`};
 }
 if(!row.order_id)return {ok:false as const,status:409 as const,code:"no-order" as const,error:"This application has no pending payment order to reset."};
 const currentMode=paymentMode(),reason=rawReason.trim().slice(0,120);
 const previous=JSON.stringify({order_id:row.order_id,payment_order_mode:row.payment_order_mode});
 const next=JSON.stringify({order_id:null,payment_order_mode:null});
 const wrongMode=row.payment_order_mode!==currentMode;
 const action=(wrongMode
  ?`reset wrong-mode payment order (${row.payment_order_mode??"unknown"} -> ${currentMode??"disabled"})${reason?": "+reason:""}`
  :`reset unpaid payment order${reason?": "+reason:""}`).slice(0,180);
 const [updated]=await d.batch([
  d.prepare("UPDATE applications SET order_id=NULL,payment_order_mode=NULL WHERE id=? AND order_id=? AND payment_state='unpaid' AND payment_id IS NULL").bind(row.id,row.order_id),
  d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) SELECT ?,?,?,?,?,? WHERE changes()=1").bind(actor,action,row.id,new Date().toISOString(),previous,next),
 ]);
 if(updated.meta.changes!==1){
  return {ok:false as const,status:409 as const,code:"blocked" as const,error:"Payment order could not be reset because its state changed."};
 }
 return {ok:true as const,id:row.id,previousOrderId:row.order_id,previousMode:row.payment_order_mode,currentMode};
}

export function getBillingAddress(id:string){
 return db().prepare("SELECT name,address_line AS addressLine,address_extra AS addressExtra,city,state,pin FROM application_billing WHERE application_id=?").bind(id).first<BillingAddress>();
}

export async function saveBillingAddress(id:string,address:BillingAddress){
 const {name,addressLine,addressExtra,city,state,pin}=address;
 const result=await db().prepare(`INSERT INTO application_billing (application_id,name,address_line,address_extra,city,state,pin,updated_at,privacy_version)
 SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM applications WHERE id=? AND payment_state='unpaid' AND review_state<>'declined')
 ON CONFLICT(application_id) DO UPDATE SET name=excluded.name,address_line=excluded.address_line,address_extra=excluded.address_extra,
 city=excluded.city,state=excluded.state,pin=excluded.pin,updated_at=excluded.updated_at,privacy_version=excluded.privacy_version`)
 .bind(id,name,addressLine,addressExtra,city,state,pin,new Date().toISOString(),STUDENT_PRIVACY_VERSION,id).run();
 return result.meta.changes===1;
}
