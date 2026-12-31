import {decideDataRequest} from "@/lib/support-and-data";
import {actorFor} from "@/lib/admin-controls";
import {flagOn,readForm,redirectTo,text} from "@/lib/support-data-http";
import {ownerOnlyAdmin} from "@/lib/owner-gate";
export const dynamic="force-dynamic";

// Administrator only. Staff get 403.
export async function POST(req:Request){
 if(!await flagOn("student_data_requests"))return text("Not found.",404);
 if(!await ownerOnlyAdmin(req))return text("Administrator access is required.",403);
 const checked=await readForm(req);
 if(checked.error)return checked.error;
 const result=await decideDataRequest(actorFor(req),checked.form.get("id")??"",checked.form.get("decision")??"",checked.form.get("note"));
 return redirectTo("/admin/data-requests?message="+result);
}
