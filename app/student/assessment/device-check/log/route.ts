import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {requestIdentity} from "@/lib/portals";
import {portalRoleHeader} from "@/lib/portal-session";
import {logDeviceCheck,sameOrigin,studentOwns} from "@/lib/academic-extensions";
import {studentAccountId} from "@/lib/onboarding";
import {checkRateLimit} from "@/lib/rate-limit";
export const dynamic="force-dynamic";
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Cache-Control":"private, no-store","Content-Type":"application/json"}});

// Advisory only. Saves what the student's own browser reported. Nothing here blocks a test.
export async function POST(req:Request){
 if(!await flagEnabled(db(),"device_check"))return json({error:"not-found"},404);
 if(!sameOrigin(req))return json({error:"forbidden"},403);
 const user=req.headers.get(portalRoleHeader)==="student"?requestIdentity(req.headers):null;
 if(!user)return json({error:"sign-in"},401);
 const studentId=studentAccountId(user.id)||user.id;
 if(!await checkRateLimit(req.headers,{action:"device-check-log",subject:studentId,limit:15,ipLimit:30,unknownIpLimit:120})){
  return new Response(JSON.stringify({error:"rate-limit"}),{status:429,headers:{"Cache-Control":"private, no-store","Content-Type":"application/json","Retry-After":"900"}});
 }
 const raw=await req.text();if(raw.length>2000)return json({error:"too-large"},413);
 let body:Record<string,unknown>;try{body=JSON.parse(raw) as Record<string,unknown>;}catch{return json({error:"bad-request"},400);}
 const course=typeof body.course==="string"?body.course:"";
 if(course&&!await studentOwns(req,course))return json({error:"forbidden"},403);
 const saved=await logDeviceCheck(studentId,course||null,{camera:body.camera===true,mic:body.mic===true,fullscreen:body.fullscreen===true,network:body.network===true});
 return json({saved});
}
