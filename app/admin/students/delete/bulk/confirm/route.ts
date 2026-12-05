import {authorizedAdmin} from "@/lib/enrollment";
import {deleteStudent,getStudentDeletionTarget} from "@/lib/student-deletion";
export const dynamic="force-dynamic";
const common={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const MAX=50,ids=/^[A-Za-z0-9-]{1,64}$/;
export async function POST(req:Request){
 if(!await authorizedAdmin(req))return new Response("Administrator access is required.",{status:403,headers:common});
 const origin=req.headers.get("origin"),site=req.headers.get("sec-fetch-site"),url=new URL(req.url);
 if(site==="cross-site"||(origin!==url.origin&&((origin!==null&&origin!=="null")||site!=="same-origin")))return new Response("Invalid request origin.",{status:403,headers:common});
 if(!req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))return new Response("Invalid form.",{status:415,headers:common});
 const body=await req.text();if(body.length>8192)return new Response("Form too large.",{status:413,headers:common});
 const form=new URLSearchParams(body);
 if(form.get("confirm_word")!=="DELETE")return new Response("Type DELETE to confirm.",{status:400,headers:common});
 const actor=req.headers.get("oai-authenticated-user-email")?.trim().toLowerCase()??"admin";
 const seen=new Set<string>();let done=0,skipped=0;
 for(const value of form.getAll("item").slice(0,MAX)){
  const [kind,id=""]=value.split(":");
  if((kind!=="application"&&kind!=="account")||!ids.test(id))continue;
  const key=kind+":"+id;if(seen.has(key))continue;seen.add(key);
  const input=kind==="account"?{account:id}:{application:id};
  const target=await getStudentDeletionTarget(input);
  // Already removed together with another selected row of the same student.
  if(!target)continue;
  if(target.protectedRecords>0){skipped++;continue;}
  const result=await deleteStudent({...input,email:target.email,confirm:"DELETE",actor});
  if(result==="deleted"||result==="storage-warning")done++;else skipped++;
 }
 return new Response(null,{status:303,headers:{...common,Location:"/admin/students/delete/bulk?done="+done+"&skipped="+skipped}});
}
