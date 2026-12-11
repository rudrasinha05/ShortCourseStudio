// Access checks shared by the G5 report and statement routes. Role checks always run on the server.
import {authorizedAdmin,db,isPortalAdmin} from "./enrollment";
import {flagEnabled,type FlagName} from "./feature-flags";
import {staffRole} from "./staff";
import {approvedFormOrigin} from "./same-origin-form";

export const noStore={"cache-control":"private, no-store","x-content-type-options":"nosniff"};
export const reply=(status:number,body:string|null=null)=>new Response(body,{status,headers:noStore});
export const flagOn=(name:FlagName)=>flagEnabled(db(),name);

// Read access: administrators plus active reports or finance staff.
export async function canViewReports(req:Request){
 if(await authorizedAdmin(req))return true;
 const role=await staffRole(req.headers);
 return role==="reports"||role==="finance";
}
export async function canViewReportsHeaders(h:Pick<Headers,"get">){
 if(isPortalAdmin(h))return true;
 const role=await staffRole(h);
 return role==="reports"||role==="finance";
}
// Write access: administrators only, from the same site.
export async function canWriteReports(req:Request){
 return approvedFormOrigin(req)&&await authorizedAdmin(req);
}
