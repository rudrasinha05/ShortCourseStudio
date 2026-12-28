import {db} from "@/lib/enrollment";
import {requestIdentity} from "@/lib/portals";
import {studentAccountId} from "@/lib/onboarding";
import {portalRoleHeader} from "@/lib/portal-session";
export const dynamic="force-dynamic";
export async function GET(req:Request){
 const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
 const id=req.headers.get(portalRoleHeader)==="student"?studentAccountId(requestIdentity(req.headers)?.id||""):"";
 if(!id)return new Response(null,{status:401,headers});
 const row=await db().prepare("SELECT content FROM student_profile_resumes WHERE student_id=?").bind(id).first<{content:number[]|ArrayBuffer}>();
 if(!row)return new Response(null,{status:404,headers});
 const body=Array.isArray(row.content)?Uint8Array.from(row.content):new Uint8Array(row.content);
 return new Response(body,{headers:{...headers,"Content-Type":"application/pdf","Content-Disposition":"attachment; filename=\"resume.pdf\""}});
}
