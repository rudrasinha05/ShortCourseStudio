import {authorizedAdmin} from "@/lib/enrollment";
import {actorFor} from "@/lib/admin-controls";
import {approvedFormOrigin} from "@/lib/same-origin-form";
import {updateOwnership} from "@/lib/content-ownership";
import {back,text} from "@/lib/batch-ops-route";

export const dynamic="force-dynamic";

// Administrators only (backend check).
export async function POST(req:Request){
 if(!await authorizedAdmin(req))return text("Administrator access is required.",403);
 if(!approvedFormOrigin(req))return text("Invalid request origin.",403);
 const f=await req.formData();
 const val=(k:string)=>{const v=f.get(k);return typeof v==="string"?v:"";};
 const ok=await updateOwnership(actorFor(req),Number(val("id")),{owner:val("owner"),usage:val("usage"),recordingAllowed:val("recordingAllowed")==="yes",reuseAllowed:val("reuseAllowed")==="yes",agreementRef:val("agreementRef")});
 const keep=new URLSearchParams();for(const k of ["course","batch"])if(/^[A-Za-z0-9_-]{1,100}$/.test(val(k)))keep.set(k,val(k));
 keep.set("ok",ok?"1":"0");keep.set("msg",ok?"Ownership saved.":"Ownership was not saved.");
 return back("/admin/content-ownership?"+keep.toString());
}
