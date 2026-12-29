// Swarm 4 faculty screens: batch invites (41_F_Invite) and agreement e-sign (39_F_Agreement).
// Every entry point is checked against a default-OFF feature flag by the caller.
import {db} from "./enrollment";
import {deskFor,type Desk} from "./academic-extensions";

const iso=()=>new Date().toISOString();
const clip=(v:string,max:number)=>v.replace(/\s+/g," ").trim().slice(0,max);
const refOk=(v:string)=>/^[A-Za-z0-9_-]{4,80}$/.test(v);
const hex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b),i=>i.toString(16).padStart(2,"0")).join("");
export const sha256=async(s:string)=>hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));

export const facultyDesk=(h:Pick<Headers,"get">)=>deskFor(h,"faculty");

// ---------- invites ----------
export type Invite={id:string;slug:string;batch:string;status:string;note:string;created_at:string;decided_at:string|null};
export async function listInvites(desk:Desk):Promise<Invite[]>{
 if(!desk.faculty)return [];
 return (await db().prepare("SELECT id,slug,batch,status,note,created_at,decided_at FROM faculty_batch_invites WHERE faculty_id=? ORDER BY created_at DESC LIMIT 50").bind(desk.faculty.id).all<Invite>()).results;
}
// Called by admin tooling. Idempotent: one invite per faculty and batch.
export async function createInvite(facultyId:string,slug:string,batch:string){
 const r=await db().prepare("INSERT OR IGNORE INTO faculty_batch_invites(id,faculty_id,slug,batch,status,created_at) VALUES(?,?,?,?,'pending',?)").bind(crypto.randomUUID(),facultyId,slug,batch,iso()).run();
 return r.meta.changes?"created" as const:"exists" as const;
}
// Accept or decline. Only the invited faculty may decide, only while pending. A second click changes nothing.
export async function decideInvite(desk:Desk,id:string,decision:string,noteText:string){
 if(!desk.faculty)return "denied" as const;
 if(!refOk(id)||!["accepted","declined"].includes(decision))return "invalid" as const;
 const d=db(),row=await d.prepare("SELECT slug,batch,status FROM faculty_batch_invites WHERE id=? AND faculty_id=?").bind(id,desk.faculty.id).first<{slug:string;batch:string;status:string}>();
 if(!row)return "denied" as const;
 if(row.status!=="pending")return "already" as const;
 const now=iso(),note=clip(noteText,500);
 if(decision==="accepted"){
  const held=await d.prepare("SELECT faculty_id FROM faculty_assignments WHERE slug=? AND batch=?").bind(row.slug,row.batch).first<{faculty_id:string}>();
  if(held&&held.faculty_id!==desk.faculty.id)return "unavailable" as const;
  if(await d.prepare("SELECT 1 x FROM expert_profiles WHERE faculty_id=? AND review_status<>'approved'").bind(desk.faculty.id).first())return "unavailable" as const;
 }
 const upd=await d.prepare("UPDATE faculty_batch_invites SET status=?,note=?,decided_at=? WHERE id=? AND faculty_id=? AND status='pending'").bind(decision,note,now,id,desk.faculty.id).run();
 if(!upd.meta.changes)return "already" as const;
 const stmts=[d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) VALUES(?,?,?,?,?,?)").bind(desk.actor,decision==="accepted"?"accept batch invite":"decline batch invite",row.slug+"/"+row.batch+"/"+id,now,"pending",decision)];
 if(decision==="accepted")stmts.push(d.prepare("INSERT OR IGNORE INTO faculty_assignments(slug,batch,faculty_id) VALUES(?,?,?)").bind(row.slug,row.batch,desk.faculty.id));
 await d.batch(stmts);
 return "saved" as const;
}

// ---------- agreement ----------
export const AGREEMENT_VERSION="2026-12-v1";
export const AGREEMENT_CLAUSES=[
 "I will teach only the batches assigned to me and keep class timings and meeting links accurate.",
 "I will keep student information private and use it only for teaching and grading.",
 "I understand that payouts follow the amounts recorded for my completed batches, with any tax deducted as the law requires.",
 "I will not share assessment questions or answers outside my batch.",
];
export const agreementText=()=>"Short Course Studio faculty agreement "+AGREEMENT_VERSION+"\n"+AGREEMENT_CLAUSES.map((c,i)=>(i+1)+". "+c).join("\n");
export type Signature={version:string;signed_name:string;text_hash:string;signed_at:string};
export async function signedAgreement(desk:Desk):Promise<Signature|null>{
 if(!desk.faculty)return null;
 return await db().prepare("SELECT version,signed_name,text_hash,signed_at FROM faculty_agreements WHERE faculty_id=? AND version=?").bind(desk.faculty.id,AGREEMENT_VERSION).first<Signature>();
}
export async function signAgreement(desk:Desk,nameText:string,consent:string){
 if(!desk.faculty)return "denied" as const;
 const name=clip(nameText,80);
 if(consent!=="yes"||name.length<2||/[\u0000-\u001f\u007f]/.test(name))return "invalid" as const;
 if(name.toLowerCase()!==desk.faculty.name.trim().toLowerCase())return "name-mismatch" as const;
 const d=db(),now=iso(),hash=await sha256(agreementText());
 const r=await d.prepare("INSERT OR IGNORE INTO faculty_agreements(id,faculty_id,version,signed_name,text_hash,signed_at) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),desk.faculty.id,AGREEMENT_VERSION,name,hash,now).run();
 if(!r.meta.changes)return "already" as const;
 await d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) VALUES(?,?,?,?,?,?)").bind(desk.actor,"sign faculty agreement",desk.faculty.id+"/"+AGREEMENT_VERSION,now,null,hash).run();
 return "saved" as const;
}

// ---------- live class panel (read only, real data) ----------
export type LiveRow={slug:string;batch:string;day:number;starts_at:string;ends_at:string;has_link:boolean;has_replay:boolean;marked_done:boolean;attended:number;enrolled:number};
export async function liveClassRows(desk:Desk):Promise<LiveRow[]>{
 if(!desk.faculty)return [];
 const d=db(),batches=(await d.prepare("SELECT slug,batch FROM faculty_assignments WHERE faculty_id=? ORDER BY slug,batch").bind(desk.faculty.id).all<{slug:string;batch:string}>()).results;
 const out:LiveRow[]=[];
 for(const b of batches){
  const [sessions,done,att]=await Promise.all([
   d.prepare("SELECT day,starts_at,ends_at,live_url,replay_url FROM class_sessions WHERE slug=? AND batch=? ORDER BY day").bind(b.slug,b.batch).all<{day:number;starts_at:string;ends_at:string;live_url:string;replay_url:string}>(),
   d.prepare("SELECT day FROM faculty_progress WHERE slug=? AND batch=?").bind(b.slug,b.batch).all<{day:number}>(),
   d.prepare("SELECT l.attendance FROM applications a LEFT JOIN learning_records l ON l.application_id=a.id WHERE a.slug=? AND a.batch=? AND a.review_state='accepted' AND a.class_access=1").bind(b.slug,b.batch).all<{attendance:string|null}>(),
  ]);
  const marks=att.results.map(r=>{try{const v=JSON.parse(r.attendance??"[]");return Array.isArray(v)?v.map(Number):[];}catch{return [] as number[];}});
  const doneSet=new Set(done.results.map(r=>r.day));
  for(const s of sessions.results)out.push({slug:b.slug,batch:b.batch,day:s.day,starts_at:s.starts_at,ends_at:s.ends_at,has_link:!!s.live_url,has_replay:!!s.replay_url,marked_done:doneSet.has(s.day),attended:marks.filter(m=>m.includes(s.day)).length,enrolled:marks.length});
 }
 return out;
}
export const liveNow=()=>Date.now();
