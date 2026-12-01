import {authorizedAdmin} from "@/lib/enrollment";
import {deleteStudent} from "@/lib/student-deletion";
export const dynamic="force-dynamic";
const common={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
export async function POST(req:Request){
 if(!await authorizedAdmin(req))return new Response("Administrator access is required.",{status:403,headers:common});
 const origin=req.headers.get("origin"),site=req.headers.get("sec-fetch-site"),url=new URL(req.url);
 if(site==="cross-site"||(origin!==url.origin&&((origin!==null&&origin!=="null")||site!=="same-origin")))return new Response("Invalid request origin.",{status:403,headers:common});
 if(!req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))return new Response("Invalid form.",{status:415,headers:common});
 if(Number(req.headers.get("content-length")??0)>4096)return new Response("Form too large.",{status:413,headers:common});
 const body=await req.text();if(body.length>4096)return new Response("Form too large.",{status:413,headers:common});
 const form=new URLSearchParams(body),account=form.get("account")??"",application=form.get("application")??"";
 const result=await deleteStudent({
  account,application,email:form.get("confirm_email")??"",confirm:form.get("confirm_word")??"",
  actor:req.headers.get("oai-authenticated-user-email")?.trim().toLowerCase()??"admin"
 });
 if(result==="not-found")return new Response("Student not found.",{status:404,headers:common});
 if(result==="invalid")return new Response("Enter the exact student email and DELETE to confirm.",{status:400,headers:common});
 const target=result==="deleted"||result==="storage-warning"
  ?"/admin?section=students&view=roster&message="+(result==="deleted"?"student-deleted":"student-deleted-storage")
  :"/admin/students/delete?"+new URLSearchParams({...account?{account}:{},...application?{application}:{},error:result});
 return new Response(null,{status:303,headers:{...common,Location:target}});
}
