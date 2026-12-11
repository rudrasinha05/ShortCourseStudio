import {staffReply} from "@/lib/support-and-data";
import {flagOn,readForm,redirectTo,supportActor,text} from "@/lib/support-data-http";
export const dynamic="force-dynamic";

export async function POST(req:Request){
 if(!await flagOn("support_threads"))return text("Not found.",404);
 const who=await supportActor(req);
 if(!who)return text("Administrator or support staff sign-in is required.",403);
 const checked=await readForm(req);
 if(checked.error)return checked.error;
 const id=checked.form.get("id")??"";
 const result=await staffReply(who.actor,who.role,id,checked.form.get("body"),checked.form.get("mode")??"reply");
 if(result==="not-found")return text("Not found.",404);
 return redirectTo((who.role==="staff"?"/staff/support-threads":"/admin/support-threads")+"?id="+encodeURIComponent(id)+"&message="+result);
}

