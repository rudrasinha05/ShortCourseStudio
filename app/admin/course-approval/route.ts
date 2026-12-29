import {actorFor} from "@/lib/admin-controls";
import {adminTarget} from "@/lib/admin-navigation";
import {authorizedAdmin,isAdminIdentity} from "@/lib/enrollment";
import {advanceStage,ensureApproval,regressStage} from "@/lib/course-approval";
import {approvedFormOrigin} from "@/lib/same-origin-form";

export const dynamic="force-dynamic";
const go=(path:string)=>new Response(null,{status:303,headers:{location:path,"cache-control":"private, no-store"}});

// Admin only. The owner, or the programme's coordinator, moves a course through the approval workflow. Every rule is enforced in lib/course-approval.
export async function POST(req:Request){
 if(!approvedFormOrigin(req)||!await authorizedAdmin(req))return new Response("Administrator access is required.",{status:403});
 let f:FormData;
 try{f=await req.formData();}catch{return new Response("Invalid form.",{status:400});}
 const val=(k:string)=>{const v=f.get(k);return typeof v==="string"?v:"";};
 const slug=val("slug"),op=val("op"),actor=actorFor(req);
 const who={owner:isAdminIdentity(req.headers),email:req.headers.get("oai-authenticated-user-email")};
 const back=(message:string)=>go(adminTarget("catalogue-controls",{course:slug,controlMessage:message}));
 if(!/^[a-z0-9-]{1,90}$/.test(slug))return new Response("Invalid course.",{status:400});
 if(op==="start"){
  if(!who.owner)return back("approval-blocked");
  await ensureApproval(actor,slug);
  return back("approval-saved");
 }
 const feeText=val("fee").trim();
 const r=op==="advance"?await advanceStage(actor,slug,who,{faculty:val("faculty"),fee:feeText?Number(feeText):undefined,note:val("note")})
  :op==="back"?await regressStage(actor,slug,who,val("note"))
  :null;
 if(!r)return new Response("Unknown action.",{status:400});
 return back(r.ok?"approval-saved":"approval-blocked");
}
