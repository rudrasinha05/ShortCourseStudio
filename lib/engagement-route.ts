// Shared by /admin/engagements/action (owner) and /staff/engagements/action (finance staff, whose portal session cannot reach /admin).
import {ownerOnlyAdmin} from "./owner-gate";
import {staffRole} from "./staff";
import {actorFor} from "./admin-controls";
import {approvedFormOrigin} from "./same-origin-form";
import {back,text} from "./batch-ops-route";
import {coordinatesProgramme} from "./programme-core";
import {addAdjustment,approveTerms,createEngagement,createTermsVersion,decideAdjustment,decidePayout,getEngagement,markPayoutPaid,rejectTerms,requestPayout,setEngagementStatus,type Auth,type Fail,type Role} from "./engagements";
import {rescheduleBatch} from "./batch-reschedule";
import {parseBps,parseRupees} from "./engagement-input";

// Backend authorisation lives here and in lib/engagements.ts, never in the page.
//  - owner (administrator): everything, and the only role that can approve or reject terms.
//  - finance staff: adjustments and payout records only.
//  - programme coordinator: create engagements and propose terms for their own programme.
// Nothing here moves money. Payouts are records with an external payment reference.
export async function engagementAction(req:Request){
  const owner=await ownerOnlyAdmin(req),finance=!owner&&await staffRole(req.headers)==="finance";
  const email=req.headers.get("oai-authenticated-user-email")?.trim().toLowerCase()??"";
  if(!owner&&!finance&&!email)return text("Sign in to continue.",403);
  if(!approvedFormOrigin(req))return text("Invalid request origin.",403);
  const type=req.headers.get("content-type")?.toLowerCase()??"";
  if(!type.startsWith("application/x-www-form-urlencoded"))return text("Unsupported content type.",415);
  const raw=await req.text();
  if(raw.length>16384)return text("Request too large.",413);
  const f=new URLSearchParams(raw);
  const val=(k:string)=>f.get(k)??"",op=val("op"),actor=actorFor(req);
  let role:Role|null=owner?"owner":finance?"finance":null;
  const base=new URL(req.url).pathname.startsWith("/staff/")?"/staff/engagements?":"/admin/engagements?";
  const dest=val("to")==="room"?"/admin/batches/room?"+new URLSearchParams({course:val("slug"),batch:val("batch")}).toString()+"&":base;
  const done=(ok:boolean,msg:string,extra="")=>back(dest+"ok="+(ok?"1":"0")+"&msg="+encodeURIComponent(msg.slice(0,240))+extra);
  const res=(r:{ok:true}|Fail,msg:string,extra="")=>r.ok?done(true,msg,extra):r.status===403||r.status===404?text(r.error,r.status):done(false,r.error);
  const coordinator=async(programme:string)=>{if(!role&&email&&await coordinatesProgramme(email,programme))role="coordinator";};
  const eng=val("engagement");

  if(op==="reschedule"){
    if(!owner)return text("Administrator access is required.",403);
    const sessions=[];
    for(let day=1;day<=60;day++){const s=val("start"+day).trim(),e=val("end"+day).trim();if(s||e)sessions.push({day,starts_at:s,ends_at:e});}
    const r=await rescheduleBatch(actor,val("slug"),val("batch"),{start:val("start"),sessions},val("reason"));
    return r.ok?done(true,"Rescheduled. "+r.students+" students and "+r.instructors+" instructors notified.")
     :r.status===403||r.status===404?text(r.error,r.status):done(false,r.error);
  }
  if(op==="create"){
    await coordinator(val("programme"));
    if(!role)return text("Not allowed.",403);
    const a:Auth={actor,role};
    const r=await createEngagement(a,{programme:val("programme"),slug:val("slug"),batch:val("batch"),facultyId:val("faculty")});
    return res(r,"Engagement created.");
  }
  const e=eng?await getEngagement(eng):null;
  if(["terms","status"].includes(op)&&e)await coordinator(e.programme);
  if(!role)return text("Not allowed.",403);
  const a:Auth={actor,role};
  switch(op){
    case "terms":{
      const method=val("method"),amount=method==="percent_per_student"?parseBps(val("amount")):parseRupees(val("amount"));
      if(amount===null)return done(false,"Enter the amount as a number, for example 800 or 800.50 (percent: 40 or 12.5).");
      return res(await createTermsVersion(a,eng,{method,amount,refundTreatment:val("refundTreatment"),payoutTerms:val("payoutTerms"),validFrom:val("validFrom")},val("reason")),"New terms version saved as a draft. The owner must approve it.");
    }
    case "approveTerms":return res(await approveTerms(a,eng,Number(val("version"))),"Terms approved.");
    case "rejectTerms":return res(await rejectTerms(a,eng,Number(val("version"))),"Terms rejected.");
    case "status":return res(await setEngagementStatus(a,eng,val("status")),"Engagement updated.");
    case "adjust":{
      const amount=parseRupees(val("amount"));
      if(amount===null)return done(false,"Enter the adjustment amount in rupees.");
      return res(await addAdjustment(a,eng,{kind:val("kind"),amount,reference:val("reference"),note:val("note")}),"Adjustment added. It counts after it is approved.");
    }
    case "adjustDecide":return res(await decideAdjustment(a,Number(val("adjustment")),val("decision")),"Adjustment decided.");
    case "payoutRequest":{
      const amount=parseRupees(val("amount"));
      if(amount===null)return done(false,"Enter the payout amount in rupees.");
      return res(await requestPayout(a,eng,amount,val("note")),"Payout recorded as pending. No money was sent.");
    }
    case "payoutDecide":return res(await decidePayout(a,val("payout"),val("decision")),"Payout decided.");
    case "payoutPaid":return res(await markPayoutPaid(a,val("payout"),val("reference")),"Payment reference recorded. Nothing was sent from this site.");
    default:return text("Unknown action.",400);
  }
}
