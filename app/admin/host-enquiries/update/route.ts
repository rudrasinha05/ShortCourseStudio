import {actorFor,audit} from "@/lib/admin-controls";
import {authorizedAdmin} from "@/lib/enrollment";
import {setEnquiryStatus} from "@/lib/institution-enquiries";
import {approvedFormOrigin} from "@/lib/same-origin-form";

export const dynamic="force-dynamic";
const go=(path:string)=>new Response(null,{status:303,headers:{location:path,"cache-control":"private, no-store"}});
export async function POST(req:Request){
 if(!approvedFormOrigin(req)||!await authorizedAdmin(req))return new Response("Administrator access is required.",{status:403});
 let f:FormData;
 try{f=await req.formData();}catch{return go("/admin/host-enquiries");}
 const id=String(f.get("id")??""),status=String(f.get("status")??"");
 if(/^[0-9a-f-]{36}$/.test(id)&&await setEnquiryStatus(id,status))await audit(actorFor(req),"institution enquiry status",id+" → "+status);
 return go("/admin/host-enquiries");
}
