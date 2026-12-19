import {authorizedAdmin} from "@/lib/enrollment";
import {closeCourseApplications,openCourseApplications,saveCatalogueCourse} from "@/lib/admin-controls";
export const dynamic="force-dynamic";
const common={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const MAX=60,slugPattern=/^[a-z0-9-]{1,90}$/;
export async function POST(req:Request){
 if(!await authorizedAdmin(req))return new Response("Administrator access is required.",{status:403,headers:common});
 const origin=req.headers.get("origin"),site=req.headers.get("sec-fetch-site"),url=new URL(req.url);
 if(site==="cross-site"||(origin!==url.origin&&((origin!==null&&origin!=="null")||site!=="same-origin")))return new Response("Invalid request origin.",{status:403,headers:common});
 if(!req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))return new Response("Invalid form.",{status:415,headers:common});
 const body=await req.text();if(body.length>8192)return new Response("Form too large.",{status:413,headers:common});
 const form=new URLSearchParams(body),action=form.get("action")??"";
 const slugs=Array.from(new Set(form.getAll("slug").filter(s=>slugPattern.test(s)))).slice(0,MAX);
 const actor=req.headers.get("oai-authenticated-user-email")?.trim().toLowerCase()??"admin";
 let ok=0;
 if(slugs.length&&(["published","draft","archived","deleted","restore","close-applications","open-applications"].includes(action)))
  for(const slug of slugs){
   const done=action==="close-applications"?await closeCourseApplications(actor,slug):action==="open-applications"?await openCourseApplications(actor,slug):await saveCatalogueCourse(actor,k=>({slug,visibility:action==="restore"?"draft":action} as Record<string,string>)[k]??"");
   if(done)ok++;
  }
 const message=ok?(action==="deleted"?"courses-bulk-deleted":action==="restore"?"courses-bulk-restored":"courses-bulk-saved"):"courses-bulk-invalid";
 return new Response(null,{status:303,headers:{...common,Location:"/admin?section=courses&view=catalogue&message="+message+"&count="+ok}});
}
