import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {checkRateLimit} from "@/lib/rate-limit";
import {approvedFormOrigin} from "@/lib/same-origin-form";
import {addHandoverNote,handoverActor} from "@/lib/staff-handover";

export const dynamic="force-dynamic";
const common={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};

export async function POST(req:Request){
 if(!await flagEnabled(db(),"staff_handover")){
  return new Response("Not found.",{status:404,headers:common});
 }
 if(!approvedFormOrigin(req)){
  return new Response("Invalid request origin.",{status:403,headers:common});
 }
 const actor=await handoverActor(req.headers);
 if(!actor){
  return new Response("Staff or administrator access is required.",{status:403,headers:common});
 }
 const type=req.headers.get("content-type")?.toLowerCase()??"";
 const isForm=type.startsWith("application/x-www-form-urlencoded"),isJson=type.includes("application/json");
 if(!isForm&&!isJson)return new Response("Unsupported content type.",{status:415,headers:common});
 if(!await checkRateLimit(req.headers,{action:"staff-handover",subject:actor.email,limit:20,ipLimit:30,unknownIpLimit:120})){
  return isJson
   ?Response.json({ok:false,error:"Too many handover updates. Please wait a few minutes."},{status:429,headers:{...common,"Retry-After":"900"}})
   :new Response("Too many handover updates. Please wait a few minutes.",{status:429,headers:{...common,"Retry-After":"900"}});
 }
 if(Number(req.headers.get("content-length")??0)>8192)return new Response("Request too large.",{status:413,headers:common});
 const raw=await req.text();
 if(raw.length>8192)return new Response("Request too large.",{status:413,headers:common});

 let note="",shiftLabel="",returnTo="/staff/handover";
 if(isJson){
  try{
   const parsed=JSON.parse(raw) as Record<string,unknown>;
   if(parsed&&typeof parsed==="object"&&!Array.isArray(parsed)){
    note=typeof parsed.note==="string"?parsed.note:"";
    shiftLabel=typeof parsed.shiftLabel==="string"?parsed.shiftLabel:"";
   }
  }catch{
   return Response.json({error:"Invalid JSON request."},{status:400,headers:common});
  }
 }else{
  const form=new URLSearchParams(raw);
  note=form.get("note")??"";
  shiftLabel=form.get("shiftLabel")??"";
  const next=form.get("returnTo");
  if(next==="/staff"||next==="/staff/handover")returnTo=next;
 }

 const result=await addHandoverNote(actor,note,shiftLabel);
 if(isJson){
  return Response.json(result,{status:result.ok?200:400,headers:common});
 }
 const status=result.ok?"saved":"invalid";
 return new Response(null,{status:303,headers:{...common,Location:`${returnTo}?handover=${status}`}});
}
