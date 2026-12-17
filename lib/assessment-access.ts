import {MAX_COURSE_DAYS} from "@/lib/course-days";
import {requestIdentity,studentApplications} from "./portals";
import {portalRoleHeader} from "./portal-session";
import {hasClassAccess,getClassSessions} from "./class-sessions";
import {completedDays,sessionState} from "./class-slides";
import {studentAccountId} from "./onboarding";

const noStore={"Cache-Control":"private, no-store"};
export const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...noStore,"Content-Type":"application/json"}});
// Same-origin JSON request from a signed-in student for one of their own enrolled courses. The day's test is open only after its class ended.
export async function testRequest(req:Request){
 const origin=req.headers.get("origin"),site=req.headers.get("sec-fetch-site"),own=new URL(req.url).origin;
 if(site==="cross-site"||(origin!==own&&((origin!==null&&origin!=="null")||site!=="same-origin")))return {error:json({error:"forbidden"},403)};
 const user=req.headers.get(portalRoleHeader)==="student"?requestIdentity(req.headers):null;
 if(!user)return {error:json({error:"sign-in"},401)};
 let body:Record<string,unknown>;try{body=await req.json() as Record<string,unknown>;}catch{return {error:json({error:"bad-request"},400)};}
 const course=String(body.course??""),day=Number(body.day);
 const app=(await studentApplications(user)).find(r=>r.id===course&&hasClassAccess(r));
 if(!app||!Number.isInteger(day)||day<1||day>MAX_COURSE_DAYS)return {error:json({error:"not-found"},404)};
 const [sessions,done]=await Promise.all([getClassSessions(app.slug,app.batch),completedDays(app.slug,app.batch)]);
 const slot=sessions.find(s=>s.day===day);
 if(!slot||sessionState(slot,done.has(day))!=="completed")return {error:json({error:"locked"},403)};
 return {app,day,body,studentId:studentAccountId(user.id)||user.id};
}
