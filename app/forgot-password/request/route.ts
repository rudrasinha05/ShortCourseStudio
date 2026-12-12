import {approvedFormOrigin} from "@/lib/same-origin-form";
import {forgotPasswordAvailable,parseForgotRole,requestPasswordReset} from "@/lib/password-reset";

export const dynamic="force-dynamic";

const baseHeaders={"cache-control":"private, no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff"};
const text=(body:string,status:number)=>new Response(body,{status,headers:baseHeaders});

async function readForm(req:Request){
 if(!req.body||req.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase()!=="application/x-www-form-urlencoded")return null;
 const reader=req.body.getReader(),decoder=new TextDecoder();
 let size=0,raw="";
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.length;
   if(size>4096){await reader.cancel();return "too-large" as const;}
   raw+=decoder.decode(value,{stream:true});
  }
  return new URLSearchParams(raw+decoder.decode());
 }finally{reader.releaseLock();}
}

export async function POST(req:Request){
 if(!approvedFormOrigin(req))return text("Invalid request origin.",403);
 if(!await forgotPasswordAvailable())return text("Not found.",404);
 const form=await readForm(req);
 if(form==="too-large")return text("Request too large.",413);
 if(!form)return text("Unsupported content type.",415);
 const role=parseForgotRole(form.get("role"));
 const email=form.get("email")??"";
 try{
  const result=await requestPasswordReset(req.headers,new URL(req.url).origin,role,email);
  if(result==="unavailable")return text("Not found.",404);
  const location="/forgot-password?"+new URLSearchParams({role,status:result});
  return new Response(null,{status:303,headers:{...baseHeaders,location}});
 }catch{
  const location="/forgot-password?"+new URLSearchParams({role,status:"unavailable"});
  return new Response(null,{status:303,headers:{...baseHeaders,location}});
 }
}
