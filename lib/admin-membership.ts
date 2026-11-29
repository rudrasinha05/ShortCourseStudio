import {z} from "zod";
import {ownerEmail} from "./admin-login";
import {db,isAdminIdentity,isPortalAdmin} from "./enrollment";
import {delegatedAdminRecord} from "./portal-session";

type Member={id:string;email:string;added_by:string;signed_in:number};
const emailAddress=z.string().trim().max(254).email().toLowerCase();
const memberId=z.string().uuid();

export async function listAdminMembers(){
 return (await db().prepare("SELECT id,email,added_by,google_subject IS NOT NULL AS signed_in FROM delegated_admins WHERE email<>? ORDER BY created_at DESC,email").bind(ownerEmail()).all<Member>()).results;
}

export async function addAdminMember(h:Headers,rawEmail:string){
 if(!isPortalAdmin(h))return "denied";
 const owner=ownerEmail(),actor=h.get("oai-authenticated-user-email")?.trim().toLowerCase()??"";
 const identity=h.get("oai-authenticated-user-id")??"",isOwner=isAdminIdentity(h);
 const actorId=identity.startsWith("admin:")?memberId.safeParse(identity.slice(6)):null;
 if(!owner||!actor||(!isOwner&&!actorId?.success))return "denied";
 const parsed=emailAddress.safeParse(rawEmail);
 if(!parsed.success)return "invalid";
 const email=parsed.data;
 if(email===owner)return "existing";
 const d=db(),id=crypto.randomUUID(),now=new Date().toISOString();
 const [write]=await d.batch([
  d.prepare(`INSERT INTO delegated_admins (id,email,added_by,created_at)
   SELECT ?,?,?,? WHERE ?=1 OR EXISTS (SELECT 1 FROM delegated_admins WHERE id=? AND email=? AND google_subject IS NOT NULL)
   ON CONFLICT(email) DO NOTHING`).bind(id,email,actor,now,Number(isOwner),actorId?.success?actorId.data:"",actor),
  d.prepare(`INSERT INTO admin_audit (actor,action,target,created_at)
   SELECT ?,'add administrator',email,? FROM delegated_admins WHERE id=?`).bind(actor,now,id),
 ]);
 return write.meta.changes?"added":"existing";
}

export async function removeAdminMember(h:Headers,id:string){
 if(!isPortalAdmin(h)||!isAdminIdentity(h))return "denied";
 if(!memberId.safeParse(id).success)return "invalid";
 const owner=ownerEmail(),d=db(),now=new Date().toISOString();
 const [,,write]=await d.batch([
  d.prepare(`INSERT INTO admin_audit (actor,action,target,created_at)
   SELECT ?,'remove administrator',email,? FROM delegated_admins WHERE id=? AND email<>?`).bind(owner,now,id,owner),
  d.prepare(`DELETE FROM portal_sessions WHERE role='admin' AND account=?
   AND EXISTS (SELECT 1 FROM delegated_admins WHERE id=? AND email<>?)`).bind(delegatedAdminRecord(id),id,owner),
  d.prepare("DELETE FROM delegated_admins WHERE id=? AND email<>?").bind(id,owner),
 ]);
 return write.meta.changes?"removed":"missing";
}
