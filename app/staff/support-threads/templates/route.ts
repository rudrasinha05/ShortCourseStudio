import {archiveTemplate,saveTemplate} from "@/lib/scenarios-staff";
import {flagOn,limited,readForm,redirectTo,supportActor,text} from "@/lib/support-data-http";
export const dynamic="force-dynamic";

export async function POST(req:Request){
 if(!await flagOn("support_threads")||!await flagOn("support_templates"))return text("Not found.",404);
 const who=await supportActor(req);
 if(!who)return text("Administrator or support staff sign-in is required.",403);
 const checked=await readForm(req);
 if(checked.error)return checked.error;
 if(!await limited(req,"support-templates",who.actor))return text("Too many requests. Wait a few minutes.",429);
 const f=checked.form,back=f.get("id")?.match(/^[0-9a-f-]{36}$/i)?f.get("id"):"";
 const base=who.role==="staff"?"/staff/support-threads":"/admin/support-threads";
 const result=f.get("intent")==="archive"?await archiveTemplate(who.actor,f.get("template")??""):await saveTemplate(who.actor,f.get("title")??"",f.get("body")??"");
 return redirectTo(base+(back?"?id="+back+"&":"?")+"tpl_notice="+result);
}
