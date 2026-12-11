import {approvedFormOrigin} from "@/lib/same-origin-form";
import {joinWaitlist} from "@/lib/batch-operations";
import {back,text} from "@/lib/batch-ops-route";

export const dynamic="force-dynamic";

// Public form post: same-origin only, rate limited, one row per course, batch and email.
export async function POST(req:Request){
  if(!approvedFormOrigin(req))return text("Invalid request origin.",403);
  if(!(req.headers.get("content-type")?.toLowerCase()??"").startsWith("application/x-www-form-urlencoded"))return text("Unsupported content type.",415);
  const raw=await req.text();
  if(raw.length>2048)return text("Request too large.",413);
  const form=new URLSearchParams(raw),slug=form.get("slug")??"";
  const result=await joinWaitlist(req.headers,{slug,email:form.get("email")??"",name:form.get("name")??""});
  if(result==="unavailable")return text("Not found.",404);
  if(result==="limited")return new Response("Too many requests. Try again later.",{status:429,headers:{"Cache-Control":"private, no-store","Retry-After":"900"}});
  const safe=/^[a-z0-9-]{1,90}$/.test(slug)?slug:"";
  return back((safe?"/courses/"+safe:"/courses")+"?waitlist="+result+"#waitlist");
}
