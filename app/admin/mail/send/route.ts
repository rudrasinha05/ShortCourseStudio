import {flagOn,limited,redirectTo,supportActor,text} from "@/lib/support-data-http";
import {approvedFormOrigin} from "@/lib/same-origin-form";
import {audit} from "@/lib/admin-controls";
import {findRecipients,sendMail,templateById,type Audience} from "@/lib/mail-center";
export const dynamic="force-dynamic";

const aud=new Set(["all","accepted","paid","unpaid"]);
export async function POST(req:Request){
 if(!await flagOn("mail_center"))return text("Not found.",404);
 const who=await supportActor(req);
 if(!who)return text("Administrator or support staff sign-in is required.",403);
 if(!approvedFormOrigin(req))return text("Invalid request origin.",403);
 if(!(req.headers.get("content-type")?.toLowerCase().startsWith("application/x-www-form-urlencoded")))return text("Unsupported content type.",415);
 const raw=await req.text();
 if(raw.length>40000)return text("Request too large.",413);
 const f=new URLSearchParams(raw);
 const base=who.role==="staff"?"/staff/mail":"/admin/mail";
 const back=(n:string)=>redirectTo(base+"?notice="+n);
 if(!await limited(req,"mail-send",who.actor))return text("Too many requests. Wait a few minutes.",429);
 const tpl=templateById(f.get("template")??"");
 const message=(f.get("message")??"").trim().slice(0,1500);
 const subject=(f.get("subject")??"").trim().slice(0,150)||tpl?.subject||"";
 if(!tpl||!message||!subject)return back("invalid");
 const slug=(f.get("course")??"").trim().slice(0,80),batch=(f.get("batch")??"").trim().slice(0,40);
 const audience=(aud.has(f.get("audience")??"")?f.get("audience"):"all") as Audience;
 const extra=(f.get("emails")??"").split(/[\s,;]+/).filter(Boolean).slice(0,500);
 const recipients=await findRecipients(slug,batch,audience,extra);
 if(!recipients.length)return back("none");
 // The page shows the count of matching students; pasted extra emails are added on top of that.
 const matched=extra.length?(await findRecipients(slug,batch,audience,[])).length:recipients.length;
 if(f.get("confirm")!=="yes"||String(matched)!==(f.get("count")??""))return back("confirm");
 const replyTo=(f.get("reply_to")??"").trim().slice(0,120)||(who.actor.includes("@")?who.actor:"");
 const r=await sendMail({sender:who.actor,fromName:(f.get("from_name")??"").trim(),replyTo,template:tpl,subject,message,slug,batch,audience:audience+(extra.length?"+list":""),recipients});
 if(r.error)return back(r.error);
 await audit(who.actor,"mail.send",tpl.id+":"+slug+":"+r.sent+"/"+recipients.length).catch(()=>{});
 return back(r.failed?"partial":"sent");
}
