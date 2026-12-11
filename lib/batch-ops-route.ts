import {authorizedAdmin} from "./enrollment";
import {isAllowed,type StaffRole} from "./staff";
import {actorFor} from "./admin-controls";
import {approvedFormOrigin} from "./same-origin-form";
import {flagOn} from "./batch-operations";
import type {FlagName} from "./feature-flags";

export const common={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
export const text=(body:string,status:number)=>new Response(body,{status,headers:common});
export const back=(location:string)=>new Response(null,{status:303,headers:{...common,Location:location}});

// Shared checks for the admin batch-ops form posts: flag, role, same origin, size, form type.
// `roles` empty means administrator only. Returns the actor and the parsed form, or a refusal response.
export async function guardForm(req:Request,flag:FlagName,roles:StaffRole[]):Promise<Response|{actor:string;form:URLSearchParams}>{
  if(!await flagOn(flag))return text("Not found.",404);
  const allowed=roles.length?await isAllowed(req,roles):await authorizedAdmin(req);
  if(!allowed)return text(roles.length?"Staff access is required.":"Administrator access is required.",403);
  if(!approvedFormOrigin(req))return text("Invalid request origin.",403);
  if(!(req.headers.get("content-type")?.toLowerCase()??"").startsWith("application/x-www-form-urlencoded"))return text("Unsupported content type.",415);
  const raw=await req.text();
  if(raw.length>8192)return text("Request too large.",413);
  return {actor:actorFor(req),form:new URLSearchParams(raw)};
}
export const basePath=(req:Request)=>new URL(req.url).pathname.startsWith("/staff/")?"/staff/batch-ops":"/admin/batch-ops";
