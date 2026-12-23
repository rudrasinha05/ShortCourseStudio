// Swarm 2 G4: support threads and student data requests.
// Every entry point checks the `support_threads` or `student_data_requests` flag first (default OFF).
import {db,digest} from "./enrollment";
import {audit} from "./admin-controls";
import {deleteStudent,getStudentDeletionTarget} from "./student-deletion";
import {notifyDataRequestOutcome,notifySupportReply} from "./student-notifications";
import {studentAccountId} from "./onboarding";

export const SLA_HOURS=48;
export const MESSAGE_MAX=1000;
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const validTicketId=(v:unknown):v is string=>typeof v==="string"&&ID.test(v);
const clean=(v:unknown)=>typeof v==="string"?v.replace(/\r\n/g,"\n").trim():"";
const iso=()=>new Date().toISOString();

export type ThreadMessage={id:string;sender_role:string;body:string;created_at:string;is_internal:number};
export type Ticket={id:string;application_id:string;type:string;message:string;status:string;response:string;created_at:string;updated_at:string};
export type TicketRow=Ticket&{first_reply_due_at:string|null;first_replied_at:string|null;escalated:number;overdue:number;student_user_id:string|null};

// Gives every open ticket a reply deadline (created + SLA_HOURS). Safe to repeat.
export async function ensureSla(){
 await db().prepare("INSERT OR IGNORE INTO support_ticket_sla(ticket_id,first_reply_due_at) SELECT id,strftime('%Y-%m-%dT%H:%M:%SZ',created_at,'+"+SLA_HOURS+" hours') FROM applicant_support").run();
}

async function ownedTicket(userId:string,id:string){
 if(!userId||!validTicketId(id))return null;
 return db().prepare("SELECT s.id,s.application_id,s.type,s.message,s.status,s.response,s.created_at,s.updated_at FROM applicant_support s JOIN applications a ON a.id=s.application_id WHERE s.id=? AND a.student_user_id=?").bind(id,userId).first<Ticket>();
}

// Student view. Internal notes are filtered in SQL and are never returned.
export async function studentThread(userId:string,id:string){
 const ticket=await ownedTicket(userId,id);
 if(!ticket)return null;
 const messages=(await db().prepare("SELECT id,sender_role,body,created_at,is_internal FROM support_thread_messages WHERE ticket_id=? AND is_internal=0 ORDER BY created_at,rowid").bind(id).all<ThreadMessage>()).results;
 return {ticket,messages};
}

export type ReplyResult="saved"|"invalid"|"not-found"|"duplicate";
export async function studentReply(userId:string,id:string,raw:unknown):Promise<ReplyResult>{
 const body=clean(raw);
 if(!validTicketId(id)||body.length<1||body.length>MESSAGE_MAX)return "invalid";
 const ticket=await ownedTicket(userId,id);
 if(!ticket)return "not-found";
 const now=iso(),since=new Date(Date.now()-60_000).toISOString(),d=db();
 const r=await d.prepare("INSERT INTO support_thread_messages(id,ticket_id,sender_role,sender_id,is_internal,body,created_at) SELECT ?,?,'student',?,0,?,? WHERE NOT EXISTS (SELECT 1 FROM support_thread_messages WHERE ticket_id=? AND sender_id=? AND is_internal=0 AND body=? AND created_at>?)")
  .bind(crypto.randomUUID(),id,userId,body,now,id,userId,body,since).run();
 if(!r.meta.changes)return "duplicate";
 await d.prepare("UPDATE applicant_support SET status='open',updated_at=? WHERE id=?").bind(now,id).run();
 return "saved";
}

// Staff and admin view. Includes internal notes.
export async function staffThread(id:string){
 if(!validTicketId(id))return null;
 await ensureSla();
 const ticket=await db().prepare("SELECT s.id,s.application_id,s.type,s.message,s.status,s.response,s.created_at,s.updated_at,l.first_reply_due_at,l.first_replied_at,l.escalated,CASE WHEN s.status='open' AND l.first_replied_at IS NULL AND l.first_reply_due_at<? THEN 1 ELSE 0 END AS overdue,a.student_user_id FROM applicant_support s JOIN applications a ON a.id=s.application_id LEFT JOIN support_ticket_sla l ON l.ticket_id=s.id WHERE s.id=?").bind(iso(),id).first<TicketRow>();
 if(!ticket)return null;
 const messages=(await db().prepare("SELECT id,sender_role,body,created_at,is_internal FROM support_thread_messages WHERE ticket_id=? ORDER BY created_at,rowid").bind(id).all<ThreadMessage>()).results;
 return {ticket,messages};
}

export async function staffTickets(){
 await ensureSla();
 const now=iso(),d=db();
 // Flag overdue tickets once, so the escalation stays visible after a reply.
 await d.prepare("UPDATE support_ticket_sla SET escalated=1 WHERE escalated=0 AND first_replied_at IS NULL AND first_reply_due_at<? AND ticket_id IN (SELECT id FROM applicant_support WHERE status='open')").bind(now).run();
 return (await d.prepare("SELECT s.id,s.application_id,s.type,s.message,s.status,s.response,s.created_at,s.updated_at,l.first_reply_due_at,l.first_replied_at,l.escalated,CASE WHEN s.status='open' AND l.first_replied_at IS NULL AND l.first_reply_due_at<? THEN 1 ELSE 0 END AS overdue,a.student_user_id FROM applicant_support s JOIN applications a ON a.id=s.application_id LEFT JOIN support_ticket_sla l ON l.ticket_id=s.id ORDER BY CASE s.status WHEN 'open' THEN 0 ELSE 1 END,overdue DESC,s.created_at LIMIT 100").bind(now).all<TicketRow>()).results;
}

export async function staffReply(actor:string,role:"admin"|"staff",id:string,raw:unknown,mode:string):Promise<ReplyResult>{
 const body=clean(raw),internal=mode==="note";
 if(!validTicketId(id)||body.length<1||body.length>MESSAGE_MAX||!["reply","note","resolve"].includes(mode))return "invalid";
 const t=await staffThread(id);
 if(!t)return "not-found";
 const now=iso(),since=new Date(Date.now()-60_000).toISOString(),d=db();
 const r=await d.prepare("INSERT INTO support_thread_messages(id,ticket_id,sender_role,sender_id,is_internal,body,created_at) SELECT ?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM support_thread_messages WHERE ticket_id=? AND sender_id=? AND is_internal=? AND body=? AND created_at>?)")
  .bind(crypto.randomUUID(),id,role,actor,internal?1:0,body,now,id,actor,internal?1:0,body,since).run();
 if(!r.meta.changes)return "duplicate";
 if(!internal){
  await d.batch([
   d.prepare("UPDATE support_ticket_sla SET first_replied_at=COALESCE(first_replied_at,?) WHERE ticket_id=?").bind(now,id),
   d.prepare("UPDATE applicant_support SET response=?,status=?,updated_at=? WHERE id=?").bind(body,mode==="resolve"?"resolved":t.ticket.status,now,id),
  ]);
  const student=studentAccountId(t.ticket.student_user_id??"");
  if(student)await notifySupportReply(student,id);
 }
 await audit(actor,internal?"add internal support note":mode==="resolve"?"resolve support thread":"reply to support thread",id);
 return "saved";
}

// ---- Student data download and delete requests ----

export type Requester={id:string;email:string};
const nativeId=(u:Requester)=>studentAccountId(u.id);

// Only the requester's own records. Password hashes, tokens, payment ids and storage keys are never selected.
export async function studentExport(u:Requester){
 const d=db(),account=nativeId(u),email=u.email.trim().toLowerCase();
 const apps=(await d.prepare("SELECT id,slug,batch,name,email,college,created_at,amount,review_state,payment_state,class_access FROM applications WHERE student_user_id=? OR (submitted_by_user_id=? AND student_user_id IS NULL)").bind(u.id,u.id).all<{id:string}>()).results;
 const ids=apps.map(a=>a.id),marks=ids.map(()=>"?").join(",");
 const learning=ids.length?(await d.prepare("SELECT application_id,attendance,score,result,certificate_id,issued_at FROM learning_records WHERE application_id IN ("+marks+")").bind(...ids).all()).results:[];
 const tickets=ids.length?(await d.prepare("SELECT id,application_id,type,message,status,response,created_at,updated_at FROM applicant_support WHERE application_id IN ("+marks+")").bind(...ids).all<{id:string}>()).results:[];
 const tids=tickets.map(t=>t.id);
 const threads=tids.length?(await d.prepare("SELECT ticket_id,sender_role,body,created_at FROM support_thread_messages WHERE is_internal=0 AND ticket_id IN ("+tids.map(()=>"?").join(",")+") ORDER BY created_at").bind(...tids).all()).results:[];
 const sid=[u.id,...(account?[account]:[])];
 const accountRow=account?await d.prepare("SELECT id,username,email,full_name,created_at FROM student_accounts WHERE id=?").bind(account).first():null;
 const onboarding=account?await d.prepare("SELECT phone,college_type,college_name,programme,academic_year,id_status,completed_at,city,state,address,pincode,college_address,alt_phone,linkedin_url,leetcode_id,codechef_id,dob,gender,graduation_year,cgpa,github_url,career_goal,heard_from,profile_details FROM student_onboarding WHERE student_id=?").bind(account).first():null;
 const wishlist=(await d.prepare("SELECT slug,created_at FROM student_wishlist WHERE student_id IN ("+sid.map(()=>"?").join(",")+")").bind(...sid).all()).results;
 const notices=account?(await d.prepare("SELECT kind,title,body,created_at,read_at FROM student_notifications WHERE student_id=? ORDER BY created_at DESC LIMIT 200").bind(account).all()).results:[];
 const requests=(await d.prepare("SELECT id,kind,status,created_at,updated_at,resolution_note FROM student_data_requests WHERE student_user_id=?").bind(u.id).all()).results;
 return {exported_at:iso(),email,account:accountRow,onboarding,applications:apps,learning_records:learning,support_requests:tickets,support_messages:threads,wishlist,notifications:notices,data_requests:requests};
}

export async function logDownload(u:Requester){
 const now=iso();
 await db().prepare("INSERT INTO student_data_requests(id,student_user_id,email,kind,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?)").bind(crypto.randomUUID(),u.id,u.email.trim().toLowerCase(),"download","completed",now,now).run();
}

async function protectedFor(u:Requester){
 const account=nativeId(u);
 if(!account)return paidByIdentity(u);
 const t=await getStudentDeletionTarget({account});
 return t?t.protectedRecords>0:await paidByIdentity(u);
}
async function paidByIdentity(u:Requester){
 const r=await db().prepare("SELECT COUNT(*) AS n FROM applications a WHERE a.student_user_id=? AND (a.payment_state<>'unpaid' OR a.payment_id IS NOT NULL OR a.order_id IS NOT NULL OR a.class_access<>0 OR a.review_state='accepted' OR EXISTS(SELECT 1 FROM learning_records l WHERE l.application_id=a.id))").bind(u.id).first<{n:number}>();
 return (r?.n??0)>0;
}

export async function listOwnRequests(userId:string){
 return (await db().prepare("SELECT id,kind,status,resolution_note,created_at,updated_at FROM student_data_requests WHERE student_user_id=? AND kind='delete' ORDER BY created_at DESC LIMIT 20").bind(userId).all<{id:string;kind:string;status:string;resolution_note:string;created_at:string;updated_at:string}>()).results;
}

export async function requestDeletion(u:Requester,raw:unknown):Promise<"saved"|"duplicate"|"invalid">{
 const note=clean(raw);
 if(note.length>500||!u.id||!u.email)return "invalid";
 const flagged=await protectedFor(u),now=iso();
 const r=await db().prepare("INSERT INTO student_data_requests(id,student_user_id,email,kind,status,has_paid_or_certified,note,created_at,updated_at) SELECT ?,?,?,'delete','requested',?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM student_data_requests WHERE student_user_id=? AND kind='delete' AND status IN ('requested','processing'))")
  .bind(crypto.randomUUID(),u.id,u.email.trim().toLowerCase(),flagged?1:0,note,now,now,u.id).run();
 return r.meta.changes?"saved":"duplicate";
}

export type DataRequest={id:string;student_user_id:string;email:string;kind:string;status:string;has_paid_or_certified:number;note:string;resolution_note:string;reviewed_by:string|null;created_at:string;updated_at:string};
export async function listDataRequests(){
 return (await db().prepare("SELECT * FROM student_data_requests WHERE kind='delete' ORDER BY CASE status WHEN 'requested' THEN 0 ELSE 1 END,created_at DESC LIMIT 100").all<DataRequest>()).results;
}

// Admin decision. Paid or certified students are archived, never deleted.
export async function decideDataRequest(actor:string,id:string,decision:string,rawNote:unknown):Promise<"archived_protected"|"completed"|"rejected"|"invalid"|"not-found"|"blocked">{
 const note=clean(rawNote).slice(0,500);
 if(!validTicketId(id)||!["approve","reject"].includes(decision))return "invalid";
 const d=db(),now=iso();
 // Claim the request once so a double submit has one effect.
 const claim=await d.prepare("UPDATE student_data_requests SET status='processing',reviewed_by=?,updated_at=? WHERE id=? AND kind='delete' AND status='requested'").bind(actor,now,id).run();
 if(!claim.meta.changes)return "not-found";
 const row=await d.prepare("SELECT * FROM student_data_requests WHERE id=?").bind(id).first<DataRequest>();
 if(!row)return "not-found";
 const finish=async(status:string,resolution:string,email?:string)=>{
  await d.prepare("UPDATE student_data_requests SET status=?,resolution_note=?,email=COALESCE(?,email),updated_at=? WHERE id=?").bind(status,resolution,email??null,iso(),id).run();
  await audit(actor,"data request "+status,await digest(row.email));
 };
 const account=studentAccountId(row.student_user_id);
 if(decision==="reject"){
  await finish("rejected",note||"Request declined.");
  if(account)await notifyDataRequestOutcome(account,"rejected");
  return "rejected";
 }
 const u={id:row.student_user_id,email:row.email};
 if(await protectedFor(u)){
  await finish("archived_protected","Account archived. Payment and certificate records are kept by law."+(note?" "+note:""));
  if(account)await notifyDataRequestOutcome(account,"archived_protected");
  return "archived_protected";
 }
 if(!account){
  await finish("archived_protected","No removable account. Records are kept.");
  return "archived_protected";
 }
 const res=await deleteStudent({account,email:row.email,confirm:"DELETE",actor});
 if(res==="deleted"||res==="not-found"){
  await finish("completed","Account and unpaid records deleted.",await digest(row.email));
  return "completed";
 }
 if(res==="protected"){
  await finish("archived_protected","Account archived. Records are kept.");
  return "archived_protected";
 }
 // Could not delete safely: put it back for another look.
 await d.prepare("UPDATE student_data_requests SET status='requested',resolution_note=?,updated_at=? WHERE id=?").bind("Last attempt blocked: "+res,iso(),id).run();
 return "blocked";
}
