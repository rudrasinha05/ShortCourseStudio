import {authorizedAdmin,db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {checkRateLimit} from "@/lib/rate-limit";
import {approvedFormOrigin} from "@/lib/same-origin-form";
import {requestMerge} from "@/lib/duplicate-review";

export const dynamic="force-dynamic";
const common={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};

export async function POST(req:Request){
 if(!await flagEnabled(db(),"duplicate_review"))return new Response("Not found.",{status:404,headers:common});
 if(!approvedFormOrigin(req))return new Response("Invalid request origin.",{status:403,headers:common});
 if(!await authorizedAdmin(req))return new Response("Administrator access is required.",{status:403,headers:common});
 const actor=req.headers.get("oai-authenticated-user-email")?.trim().toLowerCase()||"admin";
 if(!await checkRateLimit(req.headers,{action:"duplicate-merge-request",subject:actor,limit:20,ipLimit:40,unknownIpLimit:120})){
  return new Response("Too many requests. Please wait a few minutes.",{status:429,headers:{...common,"Retry-After":"900"}});
 }
 if(!req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))return new Response("Invalid form.",{status:415,headers:common});
 if(Number(req.headers.get("content-length")??0)>4096)return new Response("Form too large.",{status:413,headers:common});
 const raw=await req.text();
 if(raw.length>4096)return new Response("Form too large.",{status:413,headers:common});
 const form=new URLSearchParams(raw);
 const result=await requestMerge(actor,form.get("kind"),form.get("key"));
 const status=result.ok?(result.deduplicated?"exists":"1"):"invalid";
 return new Response(null,{status:303,headers:{...common,Location:"/admin/students/duplicates?requested="+status}});
}
