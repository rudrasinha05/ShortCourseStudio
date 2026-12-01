import {requestIdentity} from "@/lib/portals";
import {portalRoleHeader} from "@/lib/portal-session";
import {studentAccountId} from "@/lib/onboarding";
import {markAllRead} from "@/lib/student-notifications";
export const dynamic="force-dynamic";
export async function POST(req:Request){
 const origin=req.headers.get("origin"),site=req.headers.get("sec-fetch-site"),own=new URL(req.url).origin;
 if(site==="cross-site"||(origin!==own&&((origin!==null&&origin!=="null")||site!=="same-origin")))return new Response(null,{status:403});
 const id=req.headers.get(portalRoleHeader)==="student"?studentAccountId(requestIdentity(req.headers)?.id??""):"";
 if(!id)return new Response(null,{status:401});
 await markAllRead(id);
 return new Response(null,{status:303,headers:{location:"/student/notifications","cache-control":"private, no-store"}});
}
