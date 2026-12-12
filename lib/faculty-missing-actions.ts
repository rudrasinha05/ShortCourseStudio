// Shared POST wrapper for the Swarm 4 faculty routes: origin check, flag (OFF = 404), faculty-only, rate limit, redirect.
import {db} from "./enrollment";
import {flagEnabled,type FlagName} from "./feature-flags";
import {checkRateLimit} from "./rate-limit";
import {moved,plain,readFormBody} from "./academic-actions";
import {facultyDesk} from "./faculty-missing";
import type {Desk} from "./academic-extensions";

export async function facultyPost(req:Request,o:{flag:FlagName;back:string;run:(desk:Desk,f:URLSearchParams)=>Promise<string>}){
 const body=await readFormBody(req);if(body.error)return body.error;
 if(!await flagEnabled(db(),o.flag))return plain("Not found.",404);
 const desk=await facultyDesk(req.headers);
 if(!desk||!desk.faculty)return plain("Not allowed.",403);
 if(!await checkRateLimit(req.headers,{action:"faculty-missing",subject:desk.faculty.id,limit:30,ipLimit:60,unknownIpLimit:120})){
  return new Response("Too many requests. Wait a few minutes before trying again.",{status:429,headers:{"Cache-Control":"private, no-store","Content-Type":"text/plain; charset=utf-8","Retry-After":"900"}});
 }
 const result=await o.run(desk,body.form);
 if(result==="denied")return plain("Not allowed.",403);
 return moved(o.back+"?notice="+encodeURIComponent(result));
}
