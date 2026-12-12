// Swarm 4: SAFE duplicate student review (Screen 59). Read-only detection plus an audit-only "Request merge".
// Gated behind the `duplicate_review` feature flag (defaults OFF). Nothing here merges or moves student data.
import {db} from "./enrollment";

export type DuplicateKind="email"|"phone"|"college_id";
export type DuplicateMember={id:string;name:string;email:string;source:"student_account"|"application"};
export type DuplicateGroup={kind:DuplicateKind;key:string;label:string;members:DuplicateMember[]};

export const KIND_LABELS:Record<DuplicateKind,string>={email:"Same email",phone:"Same phone",college_id:"Same college ID file"};
export const isDuplicateKind=(v:unknown):v is DuplicateKind=>v==="email"||v==="phone"||v==="college_id";

export const normalizeEmail=(v:string)=>v.trim().toLowerCase();
// Indian mobile numbers: keep the last 10 digits so +91 / 0 prefixes match. Anything shorter than 10 digits is ignored.
export function normalizePhone(v:string){
 const digits=v.replace(/\D+/g,"");
 return digits.length>=10?digits.slice(-10):"";
}
const normalizeCollegeId=(v:string)=>v.trim();

type AccountRow={id:string;name:string;email:string;phone:string|null;verified_phone:string|null;college_id_key:string|null};
type AppRow={id:string;name:string;email:string};

const MAX_ROWS=5000;

export async function findDuplicateGroups():Promise<DuplicateGroup[]>{
 const d=db();
 const accounts=(await d.prepare(
  "SELECT a.id AS id,a.full_name AS name,a.email AS email,o.phone AS phone,o.verified_phone AS verified_phone,o.college_id_key AS college_id_key "+
  "FROM student_accounts a LEFT JOIN student_onboarding o ON o.student_id=a.id ORDER BY a.created_at,a.id LIMIT ?"
 ).bind(MAX_ROWS).all<AccountRow>()).results;
 const buckets=new Map<string,DuplicateGroup>();
 const add=(kind:DuplicateKind,key:string,m:DuplicateMember)=>{
  if(!key)return;
  const id=kind+"\u0000"+key;
  let g=buckets.get(id);
  if(!g){g={kind,key,label:KIND_LABELS[kind],members:[]};buckets.set(id,g);}
  if(!g.members.some(x=>x.id===m.id&&x.source===m.source))g.members.push(m);
 };
 for(const a of accounts){
  const m:DuplicateMember={id:a.id,name:a.name,email:a.email,source:"student_account"};
  add("email",normalizeEmail(a.email),m);
  const phones=new Set([normalizePhone(a.phone??""),normalizePhone(a.verified_phone??"")].filter(Boolean));
  for(const p of phones)add("phone",p,m);
  add("college_id",normalizeCollegeId(a.college_id_key??""),m);
 }
 // Applications that share an email with one of several student accounts are shown as extra context only.
 const dupEmails=[...buckets.values()].filter(g=>g.kind==="email"&&g.members.length>1).map(g=>g.key);
 for(const email of dupEmails.slice(0,200)){
  const apps=(await d.prepare("SELECT id,name,email FROM applications WHERE lower(trim(email))=? ORDER BY created_at LIMIT 20").bind(email).all<AppRow>()).results;
  const g=buckets.get("email\u0000"+email);
  if(g)for(const r of apps)g.members.push({id:r.id,name:r.name,email:r.email,source:"application"});
 }
 return [...buckets.values()].filter(g=>g.members.filter(m=>m.source==="student_account").length>1)
  .sort((x,y)=>x.kind.localeCompare(y.kind)||x.key.localeCompare(y.key));
}

export const groupTarget=(kind:DuplicateKind,key:string)=>"duplicates:"+kind+":"+key;

export type RequestResult={ok:true;deduplicated:boolean}|{ok:false;error:"unknown-group"|"invalid"};

// Audit-only: writes one admin_audit row and (when the group has an application) one applicant note. No student data is changed.
export async function requestMerge(actor:string,rawKind:unknown,rawKey:unknown):Promise<RequestResult>{
 if(!isDuplicateKind(rawKind)||typeof rawKey!=="string"||!rawKey||rawKey.length>200)return {ok:false,error:"invalid"};
 const groups=await findDuplicateGroups();
 const group=groups.find(g=>g.kind===rawKind&&g.key===rawKey);
 if(!group)return {ok:false,error:"unknown-group"};
 const d=db(),now=new Date().toISOString(),target=groupTarget(group.kind,group.key);
 const cutoff=new Date(Date.now()-600_000).toISOString();
 const ids=group.members.filter(m=>m.source==="student_account").map(m=>m.id).join(",").slice(0,300);
 const inserted=await d.prepare(
  "INSERT INTO admin_audit(actor,action,target,created_at,next) SELECT ?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM admin_audit WHERE action=? AND target=? AND created_at>=?)"
 ).bind(actor,"duplicate_merge_requested",target,now,ids,"duplicate_merge_requested",target,cutoff).run();
 if((inserted.meta?.changes??0)===0)return {ok:true,deduplicated:true};
 const app=group.members.find(m=>m.source==="application");
 if(app){
  await d.prepare("INSERT INTO applicant_notes(application_id,note,actor,created_at) VALUES(?,?,?,?)")
   .bind(app.id,"Owner note: merge requested for duplicate accounts ("+group.label.toLowerCase()+"). No data was moved.",actor,now).run();
 }
 return {ok:true,deduplicated:false};
}
