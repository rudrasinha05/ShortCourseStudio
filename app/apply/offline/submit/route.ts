import {MAX_PROOF_BYTES,refPattern,submitOfflineProof} from "@/lib/student-missing";
import {approvedFormOrigin} from "@/lib/same-origin-form";
import {flagOn,limited,redirectTo,studentFrom,text} from "@/lib/support-data-http";
export const dynamic="force-dynamic";

export async function POST(req:Request){
 if(!await flagOn("offline_payment"))return text("Not found.",404);
 if(!approvedFormOrigin(req))return text("Invalid request origin.",403);
 const user=studentFrom(req.headers);
 if(!user)return text("Sign in as a student.",401);
 if(!(req.headers.get("content-type")??"").toLowerCase().startsWith("multipart/form-data;"))return text("Unsupported content type.",415);
 if(Number(req.headers.get("content-length")??0)>MAX_PROOF_BYTES+32768)return text("The slip must be 4 MB or smaller.",413);
 if(!await limited(req,"offline-proof",user.id))return text("Too many requests. Try again later.",429);
 let form:FormData;
 try{form=await req.formData();}catch{return text("Invalid upload.",400);}
 const ref=String(form.get("ref")??"");
 if(!refPattern.test(ref))return text("Not found.",404);
 const file=form.get("proof");
 const out=await submitOfflineProof(user.id,ref,String(form.get("reference")??""),file instanceof File?file:null);
 if(!out.ok){
  if(out.status===404)return text("Not found.",404);
  if(out.status===413||out.status===415||out.status===503)return text(out.error,out.status);
  return redirectTo("/apply/offline?ref="+encodeURIComponent(ref)+"&notice=invalid");
 }
 return redirectTo("/apply/offline?ref="+encodeURIComponent(ref)+"&notice="+out.message);
}
