import {decideConcern} from "@/lib/scenarios-staff";
import {adminOnly,flagOn,limited,readForm,redirectTo,text} from "@/lib/support-data-http";
import {actorFor} from "@/lib/admin-controls";
export const dynamic="force-dynamic";

export async function POST(req:Request){
 if(!await flagOn("conduct_reports"))return text("Not found.",404);
 if(!await adminOnly(req))return text("Administrator sign-in is required.",403);
 const checked=await readForm(req);
 if(checked.error)return checked.error;
 const actor=actorFor(req);
 if(!await limited(req,"conduct-reports",actor))return text("Too many requests. Wait a few minutes.",429);
 const f=checked.form;
 const result=await decideConcern(actor,f.get("id")??"",f.get("status")??"",f.get("note")??"");
 return redirectTo("/admin/conduct-reports?notice="+result);
}
