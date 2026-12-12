import {decideFlagReview,deskFor,openFlagReview} from "@/lib/academic-extensions";
import {db,isAdminIdentity} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {portalRoleHeader} from "@/lib/portal-session";
import {approvedFormOrigin} from "@/lib/same-origin-form";

export const dynamic="force-dynamic";
const common={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};

export async function POST(req:Request){
 if(!await flagEnabled(db(),"proctoring_review")){
  return new Response("Not found.",{status:404,headers:common});
 }
 if(!approvedFormOrigin(req)){
  return new Response("Invalid request origin.",{status:403,headers:common});
 }
 const desk=(await deskFor(req.headers,"admin"))??(await deskFor(req.headers,"staff"))??(req.headers.get(portalRoleHeader)==="staff"&&isAdminIdentity(req.headers)?{kind:"admin" as const,actor:req.headers.get("oai-authenticated-user-email")?.toLowerCase()||"admin",wide:true}:null);
 if(!desk){
  return new Response("Staff or administrator access is required.",{status:403,headers:common});
 }
 const type=req.headers.get("content-type")?.toLowerCase()??"";
 const isForm=type.startsWith("application/x-www-form-urlencoded"),isJson=type.includes("application/json");
 if(!isForm&&!isJson)return new Response("Unsupported content type.",{status:415,headers:common});
 if(Number(req.headers.get("content-length")??0)>8192)return new Response("Request too large.",{status:413,headers:common});
 const raw=await req.text();
 if(raw.length>8192)return new Response("Request too large.",{status:413,headers:common});

 let values:Record<string,string>={};
 if(isJson){
  try{
   const parsed=JSON.parse(raw) as unknown;
   if(parsed&&typeof parsed==="object"&&!Array.isArray(parsed)){
    values=Object.fromEntries(Object.entries(parsed).filter(([,v])=>typeof v==="string"||typeof v==="number").map(([k,v])=>[k,String(v)]));
   }
  }catch{
   return Response.json({error:"Invalid JSON request."},{status:400,headers:common});
  }
 }else{
  values=Object.fromEntries(new URLSearchParams(raw));
 }

 const intent=values.intent??"";
 let outcome:"saved"|"already"|"invalid"|"denied"="invalid";
 if(intent==="flag-open"){
  outcome=await openFlagReview(desk,values.application??"",Number(values.day??"0"));
 }else if(intent==="flag-decide"){
  outcome=await decideFlagReview(desk,values.id??"",values.decision??"",values.note??"");
 }

 if(isJson){
  const status=outcome==="saved"?200:outcome==="denied"?403:outcome==="already"?409:400;
  return Response.json({ok:outcome==="saved",outcome},{status,headers:common});
 }
 return new Response(null,{status:303,headers:{...common,Location:`/staff/proctoring?notice=${outcome}`}});
}
