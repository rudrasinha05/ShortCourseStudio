import {actorFor} from "@/lib/admin-controls";
import {resetPaymentOrder} from "@/lib/billing";
import {adminUrl} from "@/lib/admin-navigation";
import {authorizedAdmin} from "@/lib/enrollment";
import {financeFilters} from "@/lib/finance";

export const dynamic="force-dynamic";
const common={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};

export async function POST(req:Request){
 if(!await authorizedAdmin(req))return new Response("Administrator access is required.",{status:403,headers:common});
 const origin=req.headers.get("origin"),site=req.headers.get("sec-fetch-site"),url=new URL(req.url);
 if(site==="cross-site"||(origin!==url.origin&&((origin!==null&&origin!=="null")||site!=="same-origin"))){
  return new Response("Invalid request origin.",{status:403,headers:common});
 }
 const type=req.headers.get("content-type")?.toLowerCase()??"";
 const isForm=type.startsWith("application/x-www-form-urlencoded"),isJson=type.includes("application/json");
 if(!isForm&&!isJson)return new Response("Unsupported content type.",{status:415,headers:common});
 if(Number(req.headers.get("content-length")??0)>8192)return new Response("Request too large.",{status:413,headers:common});
 const raw=await req.text();
 if(raw.length>8192)return new Response("Request too large.",{status:413,headers:common});
 const actor=actorFor(req);
 if(isJson){
  let payload:unknown;
  try{payload=JSON.parse(raw);}catch{return Response.json({error:"Invalid JSON request."},{status:400,headers:common});}
  const id=payload&&typeof payload==="object"&&"id" in payload&&typeof payload.id==="string"?payload.id:"";
  const reason=payload&&typeof payload==="object"&&"reason" in payload&&typeof payload.reason==="string"?payload.reason:"";
  const result=await resetPaymentOrder(actor,id,reason);
  if(!result.ok)return Response.json({error:result.error,code:result.code},{status:result.status,headers:common});
  return Response.json(result,{status:200,headers:common});
 }
 const form=new URLSearchParams(raw);
 const result=await resetPaymentOrder(actor,form.get("id")??"",form.get("reason")??"");
 if(!result.ok)return new Response(result.error,{status:result.status,headers:common});
 const filters=financeFilters({
  financeCourse:form.get("financeCourse")??"",
  financeBatch:form.get("financeBatch")??"",
  financeState:form.get("financeState")??"",
  financeChannel:form.get("financeChannel")??"",
  financeCheck:form.get("financeCheck")??"",
  financeQ:form.get("financeQ")??"",
  financePage:form.get("financePage")??"",
 });
 return new Response(null,{
  status:303,
  headers:{...common,Location:adminUrl("finance",{...filters,view:"finance-ledger",financeMessage:"order-reset"},"finance-workspace")},
 });
}
