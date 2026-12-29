import {env} from "cloudflare:workers";
import {programmeOfSlug,isIndependent} from "./programme-core";

const db=()=>{const d=(env as Cloudflare.Env).DB;if(!d)throw new Error("Missing data binding");return d;};

export const owners=["scs","expert","joint"] as const;
export type Owner=typeof owners[number];
export type OwnershipRow={id:number;slug:string;batch:string;item:string;origin:string;owner:string;creator:string;uploader:string;usage:string;recording_allowed:number;reuse_allowed:number;agreement_ref:string;created_at:string};
export type MaterialItem={kind:"resource"|"slides"|"assignment"|"recording";day:number;url:string};
const keyOf=(i:MaterialItem)=>i.kind+":"+i.day+":"+i.url;
const urlOf=(item:string)=>{const a=item.indexOf(":"),b=item.indexOf(":",a+1);return b<0?"":item.slice(b+1);};

/** True when the person is an approved-pipeline external expert: a faculty profile that also has an expert profile. */
export async function isExternalExpert(email:string){
 try{return !!await db().prepare("SELECT 1 x FROM faculty_profiles f JOIN expert_profiles e ON e.faculty_id=f.id WHERE f.email=?").bind(email.trim().toLowerCase()).first();}catch{return false;}
}
async function batchExpertEmail(slug:string,batch:string){
 try{return await db().prepare("SELECT f.email FROM faculty_assignments a JOIN faculty_profiles f ON f.id=a.faculty_id WHERE a.slug=? AND a.batch=?").bind(slug,batch).first<string>("email");}catch{return null;}
}
/** Materials of independent courses are tracked; STEP materials are never recorded or blocked here. */
export const tracked=async(slug:string)=>isIndependent(await programmeOfSlug(slug));

/** Backend rule: an expert's material may not be reused in a different expert's batch unless that item has reuse_allowed=1. */
export async function reuseBlocked(slug:string,batch:string,actor:string,items:MaterialItem[]):Promise<MaterialItem[]>{
 const used=items.filter(i=>i.url);
 if(!used.length||!await tracked(slug))return [];
 try{
  const me=(await batchExpertEmail(slug,batch))??actor.toLowerCase(),blocked:MaterialItem[]=[];
  for(const i of used){
   const rows=(await db().prepare("SELECT item,creator,owner,reuse_allowed FROM content_ownership WHERE NOT (slug=? AND batch=?) AND instr(item,?)>0").bind(slug,batch,":"+i.url).all<{item:string;creator:string;owner:string;reuse_allowed:number}>()).results.filter(r=>urlOf(r.item)===i.url);
   // Permission is per material, not per copy: one row that allows reuse (or is SCS-owned) frees every copy by the same creator.
   const holders=new Set(rows.filter(r=>r.owner==="expert").map(r=>r.creator.toLowerCase()));
   const freed=(c:string)=>rows.some(r=>r.creator.toLowerCase()===c&&(r.reuse_allowed===1||r.owner==="scs"));
   if([...holders].some(c=>c!==me&&!freed(c)))blocked.push(i);
  }
  return blocked;
 }catch{return [];}
}
/** Writes one ownership row per saved item of an independent course. Existing rows keep any permissions an admin already set. */
export async function recordUploads(actor:string,slug:string,batch:string,items:MaterialItem[]){
 const used=items.filter(i=>i.url);
 if(!used.length||!await tracked(slug))return;
 try{
  const uploader=actor.toLowerCase(),expert=await isExternalExpert(uploader),creator=(await batchExpertEmail(slug,batch))??uploader;
  const origin=(await db().prepare("SELECT origin FROM course_approvals WHERE slug=?").bind(slug).first<string>("origin"))??"scs";
  const now=new Date().toISOString();
  await db().batch(used.map(i=>db().prepare("INSERT INTO content_ownership(slug,batch,item,origin,owner,creator,uploader,created_at) SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM content_ownership WHERE slug=? AND batch=? AND item=?)")
   .bind(slug,batch,keyOf(i),origin,expert?"expert":"scs",creator,uploader,now,slug,batch,keyOf(i))));
 }catch{/* ownership tracking must never break saving materials */}
}
export async function listOwnership(slug:string,batch:string){
 const where=[],binds:string[]=[];
 if(slug){where.push("slug=?");binds.push(slug);}
 if(batch){where.push("batch=?");binds.push(batch);}
 return (await db().prepare("SELECT * FROM content_ownership"+(where.length?" WHERE "+where.join(" AND "):"")+" ORDER BY slug,batch,id LIMIT 300").bind(...binds).all<OwnershipRow>()).results;
}
export async function blockedAttempts(){
 return (await db().prepare("SELECT actor,target,created_at,next FROM admin_audit WHERE action='blocked material reuse' ORDER BY id DESC LIMIT 20").all<{actor:string;target:string;created_at:string;next:string|null}>().catch(()=>({results:[]}))).results;
}
export async function logBlockedReuse(actor:string,slug:string,batch:string,items:MaterialItem[]){
 try{await db().prepare("INSERT INTO admin_audit(actor,action,target,created_at,next) VALUES(?,?,?,?,?)").bind(actor,"blocked material reuse",slug+"/"+batch,new Date().toISOString(),items.map(i=>i.kind+" day "+i.day).join(", ")).run();}catch{/* best effort */}
}
export async function updateOwnership(actor:string,id:number,v:{owner:string;usage:string;recordingAllowed:boolean;reuseAllowed:boolean;agreementRef:string}){
 const usage=v.usage.trim(),ref=v.agreementRef.trim();
 if(!Number.isInteger(id)||!owners.includes(v.owner as Owner)||usage.length>300||ref.length>160)return false;
 const now=new Date().toISOString();
 const r=await db().batch([
  db().prepare("UPDATE content_ownership SET owner=?,usage=?,recording_allowed=?,reuse_allowed=?,agreement_ref=? WHERE id=?").bind(v.owner,usage,v.recordingAllowed?1:0,v.reuseAllowed?1:0,ref,id),
  db().prepare("INSERT INTO admin_audit(actor,action,target,created_at,next) SELECT ?,?,slug||'/'||batch,?,? FROM content_ownership WHERE id=?").bind(actor,"update content ownership",now,v.owner+"|reuse="+(v.reuseAllowed?1:0)+"|recording="+(v.recordingAllowed?1:0),id),
 ]);
 return r[0].meta.changes===1;
}
