import {actorFor} from "@/lib/admin-controls";
import {db} from "@/lib/enrollment";
import {canWriteReports,flagOn,noStore,reply} from "@/lib/reports-access";
import {setChecklistSign} from "@/lib/reports-insights";

export const dynamic="force-dynamic";
const safe=/^[a-z0-9_.-]{1,100}$/i;

export async function POST(req:Request){
 if(!await flagOn("reports_insights"))return reply(404);
 if(!await canWriteReports(req))return reply(403,"Administrator access is required.");
 const text=await req.text();
 if(text.length>2048)return reply(413);
 const form=new URLSearchParams(text),slug=form.get("slug")??"",batch=form.get("batch")??"",key=form.get("key")??"";
 const ok=safe.test(slug)&&safe.test(batch)&&await setChecklistSign(db(),actorFor(req),slug,batch,key,form.get("sign")!=="off");
 return new Response(null,{status:303,headers:{...noStore,location:"/admin/reports?status="+(ok?"checklist-saved":"checklist-invalid")+(ok?"&slug="+encodeURIComponent(slug)+"&batch="+encodeURIComponent(batch):"")+"#checklist"}});
}
