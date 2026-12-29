import {authorizedAdmin} from "@/lib/enrollment";
import {actorFor} from "@/lib/admin-controls";
import {approvedFormOrigin} from "@/lib/same-origin-form";
import {launchBatch,cloneBatch,issueLatePass,markCompleted,reopenCompleted,rollWaitlist,createBatchFromApplicants,saveBatchSettings,transferApplication,type Result} from "@/lib/batch-plus";
import {back,text} from "@/lib/batch-ops-route";

export const dynamic="force-dynamic";

// Administrators only. One endpoint for the Batches page; every action returns to the page with a message.
export async function POST(req:Request){
  if(!await authorizedAdmin(req))return text("Administrator access is required.",403);
  if(!approvedFormOrigin(req))return text("Invalid request origin.",403);
  if(!(req.headers.get("content-type")?.toLowerCase()??"").startsWith("application/x-www-form-urlencoded"))return text("Unsupported content type.",415);
  const raw=await req.text();
  if(raw.length>65536)return text("Request too large.",413);
  const f=new URLSearchParams(raw),v=(k:string)=>f.get(k)??"";
  const actor=actorFor(req),slug=v("slug"),batch=v("batch"),op=v("op");
  if(!/^[a-z0-9-]{1,90}$/.test(slug)||(batch&&!/^[A-Za-z0-9_-]{1,30}$/.test(batch)))return text("Invalid batch.",400);
  const origin=new URL(req.url).origin;
  let r:Result;
  switch(op){
    case "settings":r=await saveBatchSettings(actor,slug,batch,{opensAt:v("opensAt"),minStudents:v("minStudents"),attendanceMin:v("attendanceMin"),autoClose:v("autoClose"),autoComplete:v("autoComplete")});break;
    case "complete":r=await markCompleted(actor,slug,batch);break;
    case "reopen":r=await reopenCompleted(actor,slug,batch,v("reason"));break;
    case "pass":r=await issueLatePass(actor,slug,batch,v("email"),origin,v("seat")==="1");break;
    case "transfer":r=await transferApplication(actor,v("application").trim(),v("target"),v("reason"));break;
    case "waitlist":r=await rollWaitlist(actor,slug,batch);break;
    case "createBatch":r=await createBatchFromApplicants(actor,slug,f.getAll("application"),{start:v("start"),faculty:v("faculty")});break;
    case "launch":r=await launchBatch(actor,slug,v);break;
    case "clone":r=await cloneBatch(actor,slug,{start:v("start"),closesAt:v("closesAt"),limit:v("limit"),opensAt:v("opensAt")});break;
    default:return text("Unknown action.",400);
  }
  const q=new URLSearchParams({course:slug,ok:r.ok?"1":"0",msg:(r.ok?r.message:r.error).slice(0,240)});
  return back("/admin/batches?"+q.toString());
}
