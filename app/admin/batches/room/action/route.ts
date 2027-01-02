import {batchIsLive} from "@/lib/enrollment";
import {ownerOnlyAdmin} from "@/lib/owner-gate";
import {actorFor,audit,certificateAction,saveMaterials} from "@/lib/admin-controls";
import {saveClassSessions} from "@/lib/class-sessions";
import {approvedFormOrigin} from "@/lib/same-origin-form";
import {db,enrolledSql} from "@/lib/enrollment";
import {completeRunningBatch} from "@/lib/batch-plus";
import {assignFacultyToBatch} from "@/lib/portals";
import {back,text} from "@/lib/batch-ops-route";

export const dynamic="force-dynamic";

// Administrators only. Actions of one batch room: class schedule, resources and slides, certificates.
export async function POST(req:Request){
  if(!await ownerOnlyAdmin(req))return text("Administrator access is required.",403);
  if(!approvedFormOrigin(req))return text("Invalid request origin.",403);
  const type=req.headers.get("content-type")?.toLowerCase()??"";
  if(!type.startsWith("multipart/form-data")&&!type.startsWith("application/x-www-form-urlencoded"))return text("Unsupported content type.",415);
  const f=await req.formData();
  const val=(k:string)=>{const v=f.get(k);return typeof v==="string"?v:"";};
  const slug=val("slug"),batch=val("batch"),op=val("op"),actor=actorFor(req);
  if(!/^[a-z0-9-]{1,90}$/.test(slug)||!/^[A-Za-z0-9_-]{1,30}$/.test(batch))return text("Invalid batch.",400);
  if(!await batchIsLive(slug,batch))return text("Batch not found.",404);
  let ok=false,msg="";
  if(op==="sessions"){ok=await saveClassSessions(slug,batch,val);msg=ok?"Class schedule saved.":"Check the times (end after start) and that links start with https://.";if(ok)await audit(actor,"edit class schedule",slug+"/"+batch);}
  else if(op==="materials"){
    ok=await saveMaterials(actor,k=>k==="slug"?slug:k==="batch"?batch:val(k),name=>{const v=f.get(name);return typeof v==="object"&&v&&v.size?v:undefined;});
    msg=ok?"Resources saved.":"Resources were not saved. Links must start with https:// and each link needs a title.";
  }else if(op==="certificates"){
    const rows=(await db().prepare("SELECT a.id FROM applications a JOIN learning_records l ON l.application_id=a.id WHERE a.slug=? AND a.batch=? AND "+enrolledSql("a.")+" AND l.result='passed' AND l.certificate_id IS NULL").bind(slug,batch).all<{id:string}>()).results;
    let issued=0;for(const r of rows)if(await certificateAction(actor,r.id,"issue"))issued++;
    ok=true;msg=issued+" certificate"+(issued===1?"":"s")+" issued"+(issued<rows.length?" ("+(rows.length-issued)+" not eligible, for example attendance below the minimum).":".");
  }else if(op==="faculty"){const r=await assignFacultyToBatch(slug,batch,val("faculty"),actor);ok=r==="saved"||r==="same";msg=r==="saved"?"Instructor assigned.":r==="same"?"That instructor is already assigned.":r==="none"?"Choose an instructor.":"Instructor could not be assigned. Check that the profile is active.";if(r==="saved")await audit(actor,"assign faculty",slug+"/"+batch);
  }else if(op==="complete"){const r=await completeRunningBatch(actor,slug,batch);ok=r.ok;msg=r.ok?r.message:r.error;}
  else return text("Unknown action.",400);
  return back("/admin/batches/room?"+new URLSearchParams({course:slug,batch,ok:ok?"1":"0",msg:msg.slice(0,240)}).toString());
}
