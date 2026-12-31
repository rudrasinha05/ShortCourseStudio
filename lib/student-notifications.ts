import {db} from "./enrollment";

export type Notice={id:string;kind:string;title:string;body:string;href:string;created_at:number;read_at:number|null};
export async function notify(studentId:string,kind:string,title:string,body="",href=""){
 if(!studentId)return;
 await db().prepare("INSERT INTO student_notifications(id,student_id,kind,title,body,href,created_at) VALUES(?,?,?,?,?,?,?)").bind(crypto.randomUUID(),studentId,kind,title.slice(0,140),body.slice(0,400),href.slice(0,300),Date.now()).run();
}
// Notify every student enrolled in a batch (accepted, class access on) about something new.
export async function notifyBatch(slug:string,batch:string,kind:string,title:string,body:string,href:string){
 const rows=(await db().prepare("SELECT DISTINCT student_user_id FROM applications WHERE slug=? AND batch=? AND review_state='accepted' AND class_access=1 AND student_user_id LIKE 'student:%'").bind(slug,batch).all<{student_user_id:string}>()).results;
 // One D1 batch per 40 students (same row each notify() would write) instead of one query per student.
 for(let i=0;i<rows.length;i+=40)await db().batch(rows.slice(i,i+40).map(r=>db().prepare("INSERT INTO student_notifications(id,student_id,kind,title,body,href,created_at) VALUES(?,?,?,?,?,?,?)")
  .bind(crypto.randomUUID(),r.student_user_id.slice(8),kind,title.slice(0,140),body.slice(0,400),href.slice(0,300),Date.now())));
}
export async function notificationsFor(studentId:string){
 return (await db().prepare("SELECT id,kind,title,body,href,created_at,read_at FROM student_notifications WHERE student_id=? ORDER BY created_at DESC LIMIT 60").bind(studentId).all<Notice>()).results;
}
export async function unreadCount(studentId:string){
 return (await db().prepare("SELECT COUNT(*) AS n FROM student_notifications WHERE student_id=? AND read_at IS NULL").bind(studentId).first<{n:number}>())?.n??0;
}
export async function markAllRead(studentId:string){
 await db().prepare("UPDATE student_notifications SET read_at=? WHERE student_id=? AND read_at IS NULL").bind(Date.now(),studentId).run();
}

// Swarm 2 G4 matrix additions (support reply, data request outcome). Additive only.
export async function notifySupportReply(studentId:string,ticketId:string){
 await notify(studentId,"support","You have a reply from support","Open the request to read it.","/student/support/"+ticketId);
}
export async function notifyDataRequestOutcome(studentId:string,outcome:"rejected"|"archived_protected"){
 await notify(studentId,"data",outcome==="rejected"?"Your data request was declined":"Your account was archived","Payment and certificate records are kept. See your data page for details.","/student/data");
}
