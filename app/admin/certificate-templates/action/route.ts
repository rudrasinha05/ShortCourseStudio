import {authorizedAdmin,isAdminIdentity} from "@/lib/enrollment";
import {actorFor} from "@/lib/admin-controls";
import {approvedFormOrigin} from "@/lib/same-origin-form";
import {saveCertificateTemplate} from "@/lib/certificate-templates";
import {back,text} from "@/lib/batch-ops-route";

export const dynamic="force-dynamic";

// Owner only. Backend check, so hiding the page is not what protects it.
export async function POST(req:Request){
 if(!(await authorizedAdmin(req))||!isAdminIdentity(req.headers))return text("Owner access is required.",403);
 if(!approvedFormOrigin(req))return text("Invalid request origin.",403);
 const f=await req.formData();
 const val=(k:string)=>{const v=f.get(k);return typeof v==="string"?v:"";};
 const ok=await saveCertificateTemplate(actorFor(req),{programme:val("programme"),authority:val("authority"),signatory:val("signatory"),showLogo:val("showLogo")==="yes",showQr:val("showQr")==="yes"});
 return back("/admin/certificate-templates?"+new URLSearchParams({ok:ok?"1":"0",msg:ok?"Certificate template saved.":"Template was not saved. Check the programme and field lengths."}).toString());
}
