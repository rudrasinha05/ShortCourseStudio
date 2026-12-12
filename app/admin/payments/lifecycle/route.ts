import {actorFor} from "@/lib/admin-controls";
import {adminUrl} from "@/lib/admin-navigation";
import {authorizedAdmin} from "@/lib/enrollment";
import {financeFilters} from "@/lib/finance";
import {addDisputeNote,decideRefund,requestRefund,resolveLatePayment} from "@/lib/payment-lifecycle";

export const dynamic="force-dynamic";
const common={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
// All refund, late-payment and chargeback operations are administrator-only (never staff).
const OPS=new Set(["refund-request","refund-approve","refund-reject","refund-processed","refund-failed","late-move","late-refund","dispute-note"]);

export async function POST(req:Request){
 const url=new URL(req.url),op=url.searchParams.get("op")??"";
 if(!OPS.has(op))return new Response("Not found.",{status:404,headers:common});
 if(!await authorizedAdmin(req))return new Response("Administrator access is required.",{status:403,headers:common});
 const origin=req.headers.get("origin"),site=req.headers.get("sec-fetch-site");
 if(site==="cross-site"||(origin!==url.origin&&((origin!==null&&origin!=="null")||site!=="same-origin"))){
  return new Response("Invalid request origin.",{status:403,headers:common});
 }
 const type=req.headers.get("content-type")?.toLowerCase()??"";
 const isForm=type.startsWith("application/x-www-form-urlencoded"),isJson=type.includes("application/json");
 if(!isForm&&!isJson)return new Response("Unsupported content type.",{status:415,headers:common});
 if(Number(req.headers.get("content-length")??0)>8192)return new Response("Request too large.",{status:413,headers:common});
 const raw=await req.text();
 if(raw.length>8192)return new Response("Request too large.",{status:413,headers:common});
 let values:Record<string,string>={};
 if(isJson){
  try{const parsed=JSON.parse(raw) as unknown;if(parsed&&typeof parsed==="object"&&!Array.isArray(parsed))values=Object.fromEntries(Object.entries(parsed).filter(([,v])=>typeof v==="string"||typeof v==="number").map(([k,v])=>[k,String(v)]));}
  catch{return Response.json({error:"Invalid JSON request."},{status:400,headers:common});}
 }else values=Object.fromEntries(new URLSearchParams(raw));
 const val=(key:string)=>(values[key]??"").slice(0,600);
 const actor=actorFor(req);
 const result=
  op==="refund-request"?await requestRefund(actor,{id:val("id"),paymentId:val("paymentId"),amount:val("amount"),kind:val("kind"),reason:val("reason"),requestKey:val("requestKey")}):
  op.startsWith("refund-")?await decideRefund(actor,val("refund"),op.slice(7)):
  op==="late-move"?await resolveLatePayment(actor,val("late"),"move",val("batch")):
  op==="late-refund"?await resolveLatePayment(actor,val("late"),"refund",""):
  await addDisputeNote(actor,val("dispute"),val("note"),val("status"));
 if(isJson)return Response.json(result,{status:result.ok?200:result.status,headers:common});
 const filters=financeFilters({financeCourse:val("financeCourse"),financeBatch:val("financeBatch"),financeState:val("financeState"),financeChannel:val("financeChannel"),financeCheck:val("financeCheck"),financeQ:val("financeQ"),financePage:val("financePage")});
 const financeMessage=result.ok?"case-saved":"case-invalid";
 const returnTo=val("returnTo");
 const allowedReturn=new Set(["/admin/payments/refunds","/admin/payments/chargebacks"]);
 const location=allowedReturn.has(returnTo)?`${returnTo}?financeMessage=${financeMessage}`
  :returnTo==="refunds"||returnTo==="chargebacks"?adminUrl("finance",{...filters,view:returnTo,financeMessage},"finance-workspace")
  :adminUrl("finance",{...filters,view:"finance-overview",financeMessage},"finance-workspace");
 return new Response(null,{status:303,headers:{...common,Location:location}});
}
