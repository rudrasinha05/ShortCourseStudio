// Shared request checks for the G4 support and data routes.
import {requestIdentity} from "./portals";
import {portalRoleHeader} from "./portal-session";
import {approvedFormOrigin} from "./same-origin-form";
import {authorizedAdmin,db,isPortalAdmin} from "./enrollment";
import {staffRole} from "./staff";
import {flagEnabled,type FlagName} from "./feature-flags";
import {checkRateLimit} from "./rate-limit";
import {actorFor} from "./admin-controls";

export const noStore={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
export const text=(body:string,status:number)=>new Response(body,{status,headers:noStore});
export const redirectTo=(path:string)=>new Response(null,{status:303,headers:{...noStore,Location:path}});

export const flagOn=(name:FlagName)=>flagEnabled(db(),name);

export function studentFrom(h:Pick<Headers,"get">){
 return h.get(portalRoleHeader)==="student"?requestIdentity(h):null;
}

// Admin, or admissions staff. Checked on the server for every request.
export async function supportActor(req:Request):Promise<{actor:string;role:"admin"|"staff"}|null>{
 if(isPortalAdmin(req.headers)||await authorizedAdmin(req))return {actor:actorFor(req),role:"admin"};
 if(await staffRole(req.headers)==="admissions")return {actor:actorFor(req),role:"staff"};
 return null;
}

export const adminOnly=async(req:Request)=>isPortalAdmin(req.headers)||await authorizedAdmin(req);

export async function readForm(req:Request){
 if(!approvedFormOrigin(req))return {error:text("Invalid request origin.",403)};
 if(!(req.headers.get("content-type")?.toLowerCase().startsWith("application/x-www-form-urlencoded")))return {error:text("Unsupported content type.",415)};
 const raw=await req.text();
 if(raw.length>8192)return {error:text("Request too large.",413)};
 return {form:new URLSearchParams(raw)};
}

export const limited=(req:Request,action:string,subject:string)=>checkRateLimit(req.headers,{action,subject,limit:10,ipLimit:60});
