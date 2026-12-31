import {actorFor} from "@/lib/admin-controls";
import {ownerOnlyAdmin} from "@/lib/owner-gate";
import {db} from "@/lib/enrollment";
import {flagUpdateFromForm,saveFlags,type FlagUpdate,FLAG_NAMES} from "@/lib/feature-flags";

export const dynamic="force-dynamic";
const common={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};

// Admin-only. Staff, students and faculty get 403. Same-origin checks match /admin/payments/reset.
export async function POST(req:Request){
 if(!await ownerOnlyAdmin(req))return new Response("Administrator access is required.",{status:403,headers:common});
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
  if(!payload||typeof payload!=="object"||Array.isArray(payload))return Response.json({error:"Invalid flags."},{status:400,headers:common});
  const source=payload as Record<string,unknown>,update:FlagUpdate={};
  for(const name of FLAG_NAMES)if(typeof source[name]==="boolean")update[name]=source[name] as boolean;
  if(typeof source.seat_hold_minutes==="number")update.seat_hold_minutes=source.seat_hold_minutes;
  const result=await saveFlags(db(),actor,update);
  return Response.json(result,{status:200,headers:common});
 }
 const result=await saveFlags(db(),actor,flagUpdateFromForm(new URLSearchParams(raw)));
 return new Response(null,{status:303,headers:{...common,Location:"/admin/payments/flags?status="+(result.changed.length?"saved":"unchanged")}});
}
