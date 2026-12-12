// Swarm 4: Staff shift handover notes (06_StaffToday).
// Gated behind the `staff_handover` feature flag (defaults OFF).
import {db,isAdminIdentity,isPortalAdmin} from "./enrollment";
import {portalRoleHeader} from "./portal-session";
import {staffRole} from "./staff";

export type HandoverNote={
 id:string;
 shift_label:string;
 note:string;
 author_email:string;
 author_role:string;
 created_at:string;
};

export type HandoverActor={email:string;role:string;isAdmin:boolean};

const clip=(v:string,max:number)=>v.replace(/\s+/g," ").trim().slice(0,max);

export function defaultShiftLabel(now=new Date()){
 const istHour=Number(new Intl.DateTimeFormat("en-IN",{hour:"numeric",hour12:false,timeZone:"Asia/Kolkata"}).format(now));
 const day=new Intl.DateTimeFormat("en-IN",{weekday:"long",day:"numeric",month:"long",timeZone:"Asia/Kolkata"}).format(now);
 const slot=istHour<13?"morning shift":istHour<18?"afternoon shift":"evening shift";
 return `${day} · ${slot}`;
}

export async function handoverActor(h:Pick<Headers,"get">):Promise<HandoverActor|null>{
 if(isPortalAdmin(h)||(h.get(portalRoleHeader)==="staff"&&isAdminIdentity(h))){
  return {email:h.get("oai-authenticated-user-email")?.trim().toLowerCase()||"admin",role:"admin",isAdmin:true};
 }
 if(h.get(portalRoleHeader)!=="staff")return null;
 const role=await staffRole(h);
 if(!role)return null;
 const email=h.get("oai-authenticated-user-email")?.trim().toLowerCase()||"staff";
 return {email,role,isAdmin:false};
}

export async function listHandoverNotes(limit=20):Promise<HandoverNote[]>{
 const safeLimit=Math.max(1,Math.min(50,limit));
 return (await db().prepare("SELECT id,shift_label,note,author_email,author_role,created_at FROM staff_handover_notes ORDER BY created_at DESC, id DESC LIMIT ?").bind(safeLimit).all<HandoverNote>()).results;
}

export async function addHandoverNote(actor:HandoverActor,rawNote:string,rawShiftLabel=""):Promise<{ok:true;id:string;deduplicated?:boolean}|{ok:false;error:string}>{
 const note=clip(rawNote,1000);
 if(note.length<3)return {ok:false,error:"Handover note must be at least 3 characters."};
 const shiftLabel=clip(rawShiftLabel,80)||defaultShiftLabel();
 const id="ho_"+crypto.randomUUID().replace(/-/g,"").slice(0,20);
 const now=new Date().toISOString();
 const cutoff=new Date(Date.now()-60_000).toISOString();
 const d=db();
 const inserted=await d.prepare(
  "INSERT INTO staff_handover_notes(id,shift_label,note,author_email,author_role,created_at) " +
  "SELECT ?,?,?,?,?,? WHERE NOT EXISTS (" +
  "SELECT 1 FROM staff_handover_notes WHERE author_email=? AND shift_label=? AND note=? AND created_at>=?" +
  ")"
 ).bind(id,shiftLabel,note,actor.email,actor.role,now,actor.email,shiftLabel,note,cutoff).run();
 if((inserted.meta?.changes??0)===0){
  const existing=await d.prepare(
   "SELECT id FROM staff_handover_notes WHERE author_email=? AND shift_label=? AND note=? AND created_at>=? ORDER BY created_at DESC LIMIT 1"
  ).bind(actor.email,shiftLabel,note,cutoff).first<{id:string}>();
  return {ok:true,id:existing?.id??id,deduplicated:true};
 }
 await d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,next) VALUES(?,?,?,?,?)")
  .bind(actor.email,"add shift handover note","staff-handover:"+id,now,note.slice(0,160)).run();
 return {ok:true,id};
}
