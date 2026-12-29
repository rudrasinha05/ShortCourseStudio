import {authorizedAdmin} from "@/lib/enrollment";
import {actorFor} from "@/lib/admin-controls";
import {approvedFormOrigin} from "@/lib/same-origin-form";
import {back,text} from "@/lib/batch-ops-route";
import {canAdminProgramme,isProgrammeOwner} from "@/lib/programme-access";
import {createProgramme,policyFromForm,savePolicyChecked,setProgrammeStatus,updateProgramme,type ProgrammeInput,type Res} from "@/lib/programme-admin";
import {setProgrammeStaff} from "@/lib/programme-core";
import {getProgram} from "@/lib/programs";

export const dynamic="force-dynamic";

// One endpoint for the Manage programmes page. Authorisation is decided here, per action:
// create / status: full administrators; profile / policy: administrators or the programme's own coordinator; staff: owner only.
export async function POST(req:Request){
  if(!approvedFormOrigin(req))return text("Invalid request origin.",403);
  if(!(req.headers.get("content-type")?.toLowerCase()??"").startsWith("application/x-www-form-urlencoded"))return text("Unsupported content type.",415);
  const raw=await req.text();
  if(raw.length>32768)return text("Request too large.",413);
  const f=new URLSearchParams(raw),v=(k:string)=>f.get(k)?.trim()??"";
  const op=v("op"),slug=v("slug").toLowerCase(),actor=actorFor(req);
  const base=new URL(req.url).pathname.startsWith("/staff/")?"/staff/programmes":"/admin/programmes";
  const input=(s:string):ProgrammeInput=>({name:v("name"),slug:s,code:v("code").toUpperCase(),kind:v("kind"),tagline:v("tagline"),description:v("description"),objectives:v("objectives"),institution:v("institution"),audience:v("audience"),logoUrl:v("logoUrl"),ownership:v("ownership"),coordinatorEmail:v("coordinatorEmail").toLowerCase(),certificateAuthority:v("certificateAuthority"),colour:v("colour")||"#1d4ed8",visible:v("visible")==="yes"});
  let r:Res;
  switch(op){
    case "create":
      if(!await authorizedAdmin(req))return text("Administrator access is required.",403);
      r=await createProgramme(actor,input(slug));break;
    case "status":
      if(!await authorizedAdmin(req))return text("Administrator access is required.",403);
      r=await setProgrammeStatus(actor,slug,v("status"));break;
    case "profile":{
      if(!await canAdminProgramme(req,slug))return text("You cannot manage this programme.",403);
      r=await updateProgramme(actor,slug,input(slug),await authorizedAdmin(req)?"admin":"coordinator");break;}
    case "policy":{
      if(!await canAdminProgramme(req,slug))return text("You cannot manage this programme.",403);
      const parsed=policyFromForm(f);
      r="error" in parsed?{ok:false,error:parsed.error}:await savePolicyChecked(actor,slug,parsed.policy);break;}
    case "staff":{
      if(!isProgrammeOwner(req))return text("Only the owner can manage programme staff.",403);
      const active=v("active")==="yes";
      r=slug==="step"?{ok:false,error:"STEP is managed from the existing catalogue controls and is not changed here."}
       :!await getProgram(slug)?{ok:false,error:"Programme not found."}
       :await setProgrammeStaff(actor,v("email"),slug,v("role"),active)?{ok:true,message:"Programme staff saved."}:{ok:false,error:"Check the email and role."};break;}
    default:return text("Unknown action.",400);
  }
  const q=new URLSearchParams({ok:r.ok?"1":"0",msg:(r.ok?r.message:r.error).slice(0,240)});
  if(slug)q.set("p",slug);
  return back(base+"?"+q.toString());
}
