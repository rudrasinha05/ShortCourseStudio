import {makeCookie,sessionName} from "@/lib/faculty-auth";
import {confirmPasswordReset,forgotPasswordAvailable} from "@/lib/password-reset";
import {clearPortalCookie} from "@/lib/portal-session";
import {approvedFormOrigin} from "@/lib/same-origin-form";

export const dynamic="force-dynamic";

const baseHeaders={"cache-control":"private, no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff"};
const text=(body:string,status:number)=>new Response(body,{status,headers:baseHeaders});
const tokenPattern=/^[a-f0-9]{64}$/;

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

function redirectTo(location:string,cookies:string[]=[]){
 const headers=new Headers({...baseHeaders,location});
 for(const value of cookies)headers.append("set-cookie",value);
 return new Response(null,{status:303,headers});
}

export async function POST(req:Request){
 if(!approvedFormOrigin(req))return text("Invalid request origin.",403);
 if(!await forgotPasswordAvailable())return text("Not found.",404);
 const form=await readForm(req);
 if(form==="too-large")return text("Request too large.",413);
 if(!form)return text("Unsupported content type.",415);
 const token=form.get("token")??"";
 const password=form.get("password")??"";
 const confirm=form.get("confirm")??"";
 try{
  const result=await confirmPasswordReset(req.headers,token,password,confirm);
  if(!result.ok){
   if(result.reason==="unavailable")return text("Not found.",404);
   const params=new URLSearchParams({error:result.reason});
   if(result.reason!=="invalid-token"&&tokenPattern.test(token))params.set("token",token);
   return redirectTo("/reset-password?"+params);
  }
  const params=new URLSearchParams({status:"done",role:result.role});
  return redirectTo("/reset-password?"+params,[clearPortalCookie(),makeCookie(sessionName,"",0)]);
 }catch{
  const params=new URLSearchParams({error:"unavailable"});
  if(tokenPattern.test(token))params.set("token",token);
  return redirectTo("/reset-password?"+params);
 }
}
