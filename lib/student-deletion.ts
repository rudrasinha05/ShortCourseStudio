import {cfg,db,digest} from "./enrollment";
import {refPattern} from "./form-workflows";

type StudentAccount={id:string;full_name:string;email:string;created_at:number};
type StudentRecord={email:string;name:string};
export type StudentDeletionTarget={
 email:string;name:string;applications:number;accounts:number;protectedRecords:number;reasons:string[];
};
const studentIdPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const emailForDeletion=(s:string)=>s.trim().toLowerCase();
async function lookupStudent(email:string){
 const d=db(),e=emailForDeletion(email);
 const [accounts,summary,protectedRows]=await Promise.all([
  d.prepare("SELECT id,full_name,email,created_at FROM student_accounts WHERE lower(trim(email))=?").bind(e).all<StudentAccount>(),
  d.prepare("SELECT COUNT(*) AS n FROM applications WHERE lower(trim(email))=?").bind(e).first<{n:number}>(),
  d.prepare(`SELECT COUNT(*) AS n,
   COALESCE(SUM(a.payment_state<>'unpaid' OR a.payment_id IS NOT NULL OR a.order_id IS NOT NULL),0) AS paid,
   COALESCE(SUM(a.class_access<>0),0) AS enrolled,
   COALESCE(SUM(a.review_state='accepted'),0) AS accepted,
   COALESCE(SUM(EXISTS(SELECT 1 FROM learning_records l WHERE l.application_id=a.id)),0) AS learning
   FROM applications a WHERE lower(trim(a.email))=?
   AND (a.payment_state<>'unpaid' OR a.payment_id IS NOT NULL OR a.order_id IS NOT NULL
   OR a.class_access<>0 OR a.review_state='accepted'
   OR EXISTS(SELECT 1 FROM learning_records l WHERE l.application_id=a.id))`).bind(e).first<{n:number;paid:number;enrolled:number;accepted:number;learning:number}>()
 ]);
 const r=protectedRows,reasons:string[]=[];
 if(r?.paid)reasons.push(r.paid+" paid, refunded or waived payment record"+(r.paid===1?"":"s"));
 if(r?.enrolled)reasons.push(r.enrolled+" enrolled course"+(r.enrolled===1?"":"s")+" with class access");
 if(r?.accepted)reasons.push(r.accepted+" accepted application"+(r.accepted===1?"":"s"));
 if(r?.learning)reasons.push(r.learning+" with recorded learning history");
 return {accounts:accounts.results,applications:summary?.n??0,protectedRecords:r?.n??0,reasons};
}
export async function getStudentDeletionTarget(input:{application?:string;account?:string}):Promise<StudentDeletionTarget|null>{
 const application=typeof input.application==="string"?input.application:"";
 const account=typeof input.account==="string"?input.account:"";
 if(Boolean(application)===Boolean(account))return null;
 let row:StudentRecord|null=null;
 if(application&&refPattern.test(application)){
  row=await db().prepare("SELECT email,name FROM applications WHERE id=?").bind(application).first<StudentRecord>();
 }else if(account&&studentIdPattern.test(account)){
  row=await db().prepare("SELECT email,full_name AS name FROM student_accounts WHERE id=?").bind(account).first<StudentRecord>();
 }
 if(!row)return null;
 const details=await lookupStudent(row.email);
 return {email:emailForDeletion(row.email),name:row.name,applications:details.applications,accounts:details.accounts.length,protectedRecords:details.protectedRecords,reasons:details.reasons};
}
export async function getStudentDeletionScope(email:string){
 const e=emailForDeletion(email);
 const rows=(await db().prepare(`SELECT a.id,a.slug,a.batch,a.review_state,a.payment_state,a.class_access,a.order_id,a.payment_id,
  EXISTS(SELECT 1 FROM learning_records l WHERE l.application_id=a.id) AS has_learning
  FROM applications a WHERE lower(trim(a.email))=? ORDER BY a.created_at DESC,a.id DESC`).bind(e).all<{id:string;slug:string;batch:string;review_state:string;payment_state:string;class_access:number;order_id:string|null;payment_id:string|null;has_learning:number}>()).results;
 const onboarding=await db().prepare(`SELECT o.college_type,o.id_status,o.college_id_key FROM student_onboarding o
  JOIN student_accounts a ON a.id=o.student_id WHERE lower(trim(a.email))=?`).bind(e).first<{college_type:string;id_status:string;college_id_key:string}>();
 return {applications:rows,hasCollegeId:Boolean(onboarding?.college_id_key),collegeIdStatus:onboarding?.id_status??""};
}
export type DeletionResult="deleted"|"not-found"|"invalid"|"protected"|"linked"|"storage-unavailable"|"retry"|"storage-warning";
export async function deleteStudent(input:{application?:string;account?:string;email:string;confirm:string;actor:string}):Promise<DeletionResult>{
 const target=await getStudentDeletionTarget(input);
 if(!target)return "not-found";
 if(emailForDeletion(input.email)!==target.email||input.confirm!=="DELETE")return "invalid";
 const d=db(),snapshot=await lookupStudent(target.email);
 if(!snapshot.applications&&!snapshot.accounts.length)return "not-found";
 if(snapshot.protectedRecords)return "protected";
 // Do not delete an account whose enrollment records refer to another email.
 for(const account of snapshot.accounts){
  const identity="student:"+account.id;
  const other=await d.prepare(`SELECT 1 FROM applications
   WHERE (student_user_id=? OR submitted_by_user_id=?) AND lower(trim(email))<>? LIMIT 1`)
   .bind(identity,identity,target.email).first();
  if(other)return "linked";
 }
 const storedDocs=await Promise.all(snapshot.accounts.map(async account=>{
  const row=await d.prepare("SELECT college_id_key FROM student_onboarding WHERE student_id=?").bind(account.id).first<{college_id_key:string}>();
  return row?.college_id_key??"";
 }));
 if(storedDocs.some(Boolean)&&!cfg.BUCKET)return "storage-unavailable";
 // D1 batch is atomic. Application-related rows with foreign keys cascade on delete;
 // remove account-linked data explicitly, because it has no account FK.
 const tasks:D1PreparedStatement[]=[];
 for(const account of snapshot.accounts){
  const ids=[account.id,"student:"+account.id];
  tasks.push(d.prepare("DELETE FROM portal_sessions WHERE role='student' AND account=?").bind("student-account:"+account.id));
  tasks.push(d.prepare("DELETE FROM student_google_attempts WHERE link_student_id=?").bind(account.id));
  for(const id of ids){
   tasks.push(d.prepare("DELETE FROM student_wishlist WHERE student_id=?").bind(id));
   tasks.push(d.prepare("DELETE FROM student_learning_profiles WHERE user_id=?").bind(id));
   tasks.push(d.prepare("DELETE FROM reminder_contacts WHERE user_id=?").bind(id));
  }
 }
 // Remove children explicitly for databases that do not enforce FK cascades.
 const refs="(SELECT id FROM applications WHERE lower(trim(email))=?)";
 for(const child of ["applicant_notes","applicant_support","application_billing","learning_records"]){
  tasks.push(d.prepare("DELETE FROM "+child+" WHERE application_id IN "+refs).bind(target.email));
 }
 tasks.push(d.prepare("DELETE FROM applications WHERE lower(trim(email))=?").bind(target.email));
 for(const account of snapshot.accounts){
  tasks.push(d.prepare("DELETE FROM student_google_identities WHERE student_id=?").bind(account.id));
  tasks.push(d.prepare("DELETE FROM student_onboarding WHERE student_id=?").bind(account.id));
  tasks.push(d.prepare("DELETE FROM student_accounts WHERE id=? AND lower(trim(email))=?").bind(account.id,target.email));
 }
 // No names/emails in the durable audit record for a deleted student.
 tasks.push(d.prepare("INSERT INTO admin_audit(actor,action,target,created_at) VALUES (?,?,?,?)")
  .bind(input.actor,"delete student account and unpaid applications",await digest(target.email),new Date().toISOString()));
 try{await d.batch(tasks);}catch{return "retry";}
 let warning=false;
 if(cfg.BUCKET){
  for(let i=0;i<snapshot.accounts.length;i++){
   const account=snapshot.accounts[i],key=storedDocs[i];
   if(key&&key.startsWith("college-ids/"+account.id+"/")){
    try{await cfg.BUCKET.delete(key);}catch{warning=true;}
   }
   try{
    const raw=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("student:"+account.id));
    const hash=Array.from(new Uint8Array(raw),b=>b.toString(16).padStart(2,"0")).join("");
    await cfg.BUCKET.delete("profile-photos/"+hash);
   }catch{warning=true;}
  }
 }
 return warning?"storage-warning":"deleted";
}
