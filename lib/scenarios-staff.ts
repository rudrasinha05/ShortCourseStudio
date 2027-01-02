import {MAX_COURSE_DAYS} from "@/lib/course-days";
// Scenario scope B (faculty and staff): conduct reports, backup class link, office hours,
// external final-assessment result entry, support reply templates, and the staff "today" view.
// Every entry point is checked against a default-OFF feature flag by the caller.
import {db,enrolledSql} from "./enrollment";
import {canManage,type Desk} from "./academic-extensions";
import {getAssessment} from "./assessments";
import {notifyBatch} from "./student-notifications";

const iso=()=>new Date().toISOString();
const clip=(v:string,max:number)=>v.replace(/\s+/g," ").trim().slice(0,max);
const clipLong=(v:string,max:number)=>v.replace(/\r\n/g,"\n").trim().slice(0,max);
const idOk=(v:string)=>/^[A-Za-z0-9_-]{4,80}$/.test(v);
const slugOk=(v:string)=>/^[a-z0-9-]{1,90}$/.test(v);
const batchOk=(v:string)=>v.length>0&&v.length<=30&&/^[A-Za-z0-9_-]+$/.test(v);
const cleanUrl=(s:string)=>{
 if(!s)return "";
 if(s.length>1500||/[\u0000- \u007f]/.test(s))return null;
 try{const u=new URL(s);return u.protocol==="https:"&&!!u.hostname&&!u.username&&!u.password?s:null;}catch{return null;}
};
const localTime=(s:string)=>{
 if(!/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s))return false;
 const d=new Date(s+"Z");
 return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,16)===s;
};
const auditStmt=(actor:string,action:string,target:string,previous:string|null,next:string|null)=>
 db().prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) VALUES(?,?,?,?,?,?)").bind(actor,action,target,iso(),previous,next);
export type Notice=string;

// ---------- conflict of interest, complaint, confidential report (faculty to admin) ----------
export const CONCERN_KINDS={conflict:"Conflict of interest with a student",complaint:"Complaint about a student or batch",confidential:"Confidential report to the administrator"} as const;
export type ConcernKind=keyof typeof CONCERN_KINDS;
export type Concern={id:string;reporter_id:string;kind:string;application_id:string|null;slug:string;batch:string;body:string;status:string;admin_note:string;created_at:string;updated_at:string;student_name?:string|null};
const isKind=(v:string):v is ConcernKind=>Object.hasOwn(CONCERN_KINDS,v);

export async function fileConcern(desk:Desk,kind:string,applicationText:string,bodyText:string):Promise<Notice>{
 if(!desk.faculty)return "denied";
 const body=clipLong(bodyText,1500),appId=applicationText.trim();
 if(!isKind(kind)||body.length<10)return "invalid";
 let slug="",batch="",application:string|null=null;
 if(kind!=="confidential"||appId){
  if(!idOk(appId))return kind==="confidential"?"invalid":"invalid";
  const a=await db().prepare("SELECT id,slug,batch FROM applications WHERE id=?").bind(appId).first<{id:string;slug:string;batch:string}>();
  if(!a||!await canManage(desk,a.slug,a.batch))return "invalid";
  application=a.id;slug=a.slug;batch=a.batch;
 }
 const now=iso(),since=new Date(Date.now()-60_000).toISOString(),id=crypto.randomUUID();
 const r=await db().prepare("INSERT INTO conduct_reports(id,reporter_id,kind,application_id,slug,batch,body,status,created_at,updated_at) SELECT ?,?,?,?,?,?,?,'open',?,? WHERE NOT EXISTS (SELECT 1 FROM conduct_reports WHERE reporter_id=? AND kind=? AND body=? AND created_at>=?)")
  .bind(id,desk.faculty.id,kind,application,slug,batch,body,now,now,desk.faculty.id,kind,body,since).run();
 if(!r.meta.changes)return "already";
 // The audit row names the report only. The text stays in conduct_reports, which only the administrator can read.
 await auditStmt(desk.actor,"file conduct report","conduct-report:"+id,null,kind).run();
 return "saved";
}
export async function ownConcerns(desk:Desk):Promise<Concern[]>{
 if(!desk.faculty)return [];
 return (await db().prepare("SELECT id,reporter_id,kind,application_id,slug,batch,body,status,'' AS admin_note,created_at,updated_at FROM conduct_reports WHERE reporter_id=? ORDER BY created_at DESC LIMIT 30").bind(desk.faculty.id).all<Concern>()).results;
}
export async function adminConcerns():Promise<Concern[]>{
 return (await db().prepare("SELECT c.id,c.reporter_id,c.kind,c.application_id,c.slug,c.batch,c.body,c.status,c.admin_note,c.created_at,c.updated_at,a.name AS student_name FROM conduct_reports c LEFT JOIN applications a ON a.id=c.application_id ORDER BY CASE c.status WHEN 'open' THEN 0 WHEN 'reviewing' THEN 1 ELSE 2 END,c.created_at DESC LIMIT 100").all<Concern>()).results;
}
// Administrator only (caller checks). A closed report cannot be reopened by a double click.
export async function decideConcern(actor:string,id:string,status:string,noteText:string):Promise<Notice>{
 const note=clipLong(noteText,1000);
 if(!idOk(id)||!["reviewing","closed"].includes(status)||(status==="closed"&&note.length<3))return "invalid";
 const d=db(),row=await d.prepare("SELECT status FROM conduct_reports WHERE id=?").bind(id).first<{status:string}>();
 if(!row)return "denied";
 if(row.status==="closed"||row.status===status)return "already";
 const now=iso();
 const r=await d.prepare("UPDATE conduct_reports SET status=?,admin_note=?,reviewed_by=?,updated_at=? WHERE id=? AND status=?").bind(status,note,actor,now,id,row.status).run();
 if(!r.meta.changes)return "already";
 await auditStmt(actor,"decide conduct report","conduct-report:"+id,row.status,status).run();
 return "saved";
}

// ---------- backup class link or dial-in ----------
export type BackupRow={slug:string;batch:string;day:number;starts_at:string;has_main:boolean;backup_url:string;dial_in:string;note:string;updated_at:string|null};
export async function backupRows(desk:Desk,slugFilter?:string,batchFilter?:string):Promise<BackupRow[]>{
 const scope=desk.wide?"":" AND EXISTS(SELECT 1 FROM faculty_assignments fa WHERE fa.slug=s.slug AND fa.batch=s.batch AND fa.faculty_id=?)";
 const args:string[]=desk.wide?[]:[desk.faculty?.id??""];
 if(!desk.wide&&!desk.faculty)return [];
 const rows=(await db().prepare("SELECT s.slug,s.batch,s.day,s.starts_at,s.live_url,COALESCE(b.backup_url,'') AS backup_url,COALESCE(b.dial_in,'') AS dial_in,COALESCE(b.note,'') AS note,b.updated_at AS updated_at FROM class_sessions s LEFT JOIN class_session_backups b ON b.slug=s.slug AND b.batch=s.batch AND b.day=s.day WHERE 1=1"+scope+" ORDER BY s.slug,s.batch,s.day LIMIT 200").bind(...args).all<{slug:string;batch:string;day:number;starts_at:string;live_url:string;backup_url:string;dial_in:string;note:string;updated_at:string|null}>()).results;
 return rows.filter(r=>(!slugFilter||r.slug===slugFilter)&&(!batchFilter||r.batch===batchFilter)).map(r=>({slug:r.slug,batch:r.batch,day:r.day,starts_at:r.starts_at,has_main:!!r.live_url,backup_url:r.backup_url,dial_in:r.dial_in,note:r.note,updated_at:r.updated_at}));
}
export async function saveBackup(desk:Desk,slug:string,batch:string,dayText:string,urlText:string,dialText:string,noteText:string,tellStudents:boolean):Promise<Notice>{
 if(!desk.faculty)return "denied";
 const day=Number(dayText),url=cleanUrl(urlText.trim()),dial=clip(dialText,40),note=clip(noteText,200);
 if(!slugOk(slug)||!batchOk(batch)||!Number.isInteger(day)||day<1||day>MAX_COURSE_DAYS||url===null||(dial&&!/^[0-9+\-() ,#x*]{5,40}$/.test(dial))||(!url&&!dial))return "invalid";
 if(!await canManage(desk,slug,batch))return "denied";
 const d=db(),session=await d.prepare("SELECT starts_at FROM class_sessions WHERE slug=? AND batch=? AND day=?").bind(slug,batch,day).first<{starts_at:string}>();
 if(!session)return "invalid";
 const prior=await d.prepare("SELECT backup_url,dial_in FROM class_session_backups WHERE slug=? AND batch=? AND day=?").bind(slug,batch,day).first<{backup_url:string;dial_in:string}>();
 if(prior&&prior.backup_url===url&&prior.dial_in===dial)return "already";
 await d.batch([
  d.prepare("INSERT INTO class_session_backups(slug,batch,day,backup_url,dial_in,note,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(slug,batch,day) DO UPDATE SET backup_url=excluded.backup_url,dial_in=excluded.dial_in,note=excluded.note,updated_by=excluded.updated_by,updated_at=excluded.updated_at").bind(slug,batch,day,url,dial,note,desk.actor,iso()),
  auditStmt(desk.actor,"save backup class link",slug+"/"+batch+"/day"+day,prior?"set":null,"set"),
 ]);
 if(tellStudents)await notifyBatch(slug,batch,"class","Backup way to join day "+day,("If the main class link does not work, use: "+(url||"dial-in "+dial)+(url&&dial?" or dial "+dial:"")).slice(0,380),"/student");
 return "saved";
}

// ---------- test preview and dry run (no attempt is stored) ----------
export async function previewFor(desk:Desk,slug:string,batch:string,dayText:string){
 const day=Number(dayText);
 if(!slugOk(slug)||!batchOk(batch)||!Number.isInteger(day)||day<1||day>MAX_COURSE_DAYS||!await canManage(desk,slug,batch))return null;
 return await getAssessment(slug,batch,day);
}
export function dryRun(questions:{answer:number;void?:boolean}[],picks:(number|null)[]){
 let correct=0,counted=0;
 questions.forEach((q,i)=>{if(q.void)return;counted++;if(picks[i]===q.answer)correct++;});
 return {correct,total:counted,percent:counted?Math.round(correct*100/counted):0};
}

// ---------- office hours ----------
export type Slot={id:string;slug:string;batch:string;starts_at:string;ends_at:string;join_url:string;note:string;cancelled:number};
export async function ownSlots(desk:Desk):Promise<Slot[]>{
 if(!desk.faculty)return [];
 return (await db().prepare("SELECT id,slug,batch,starts_at,ends_at,join_url,note,cancelled FROM office_hour_slots WHERE faculty_id=? ORDER BY starts_at DESC LIMIT 40").bind(desk.faculty.id).all<Slot>()).results;
}
export async function ownBatches(desk:Desk){
 if(!desk.faculty)return [];
 return (await db().prepare("SELECT slug,batch FROM faculty_assignments WHERE faculty_id=? ORDER BY slug,batch").bind(desk.faculty.id).all<{slug:string;batch:string}>()).results;
}
export async function createSlot(desk:Desk,slug:string,batch:string,start:string,end:string,urlText:string,noteText:string):Promise<Notice>{
 if(!desk.faculty)return "denied";
 start=start.trim();end=end.trim();
 const url=cleanUrl(urlText.trim()),note=clip(noteText,200);
 if(!slugOk(slug)||!batchOk(batch)||!localTime(start)||!localTime(end)||start>=end||url===null)return "invalid";
 if(!await canManage(desk,slug,batch))return "denied";
 const id=crypto.randomUUID(),d=db();
 const r=await d.prepare("INSERT INTO office_hour_slots(id,faculty_id,slug,batch,starts_at,ends_at,join_url,note,created_at) SELECT ?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM office_hour_slots WHERE faculty_id=? AND slug=? AND batch=? AND starts_at=? AND cancelled=0)")
  .bind(id,desk.faculty.id,slug,batch,start,end,url,note,iso(),desk.faculty.id,slug,batch,start).run();
 if(!r.meta.changes)return "already";
 await auditStmt(desk.actor,"create office hours slot",slug+"/"+batch,null,start).run();
 const when=new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(start+"+05:30"));
 await notifyBatch(slug,batch,"class","Doubt session slot: "+when,("Your instructor has opened an office hours slot."+(url?" Join: "+url:"")+(note?" "+note:"")).slice(0,380),"/student");
 return "saved";
}
export async function cancelSlot(desk:Desk,id:string):Promise<Notice>{
 if(!desk.faculty)return "denied";
 if(!idOk(id))return "invalid";
 const d=db(),row=await d.prepare("SELECT cancelled FROM office_hour_slots WHERE id=? AND faculty_id=?").bind(id,desk.faculty.id).first<{cancelled:number}>();
 if(!row)return "denied";
 if(row.cancelled)return "already";
 const r=await d.prepare("UPDATE office_hour_slots SET cancelled=1 WHERE id=? AND faculty_id=? AND cancelled=0").bind(id,desk.faculty.id).run();
 if(!r.meta.changes)return "already";
 await auditStmt(desk.actor,"cancel office hours slot",id,"open","cancelled").run();
 return "saved";
}

// ---------- external final assessment (for example CodeChef) result entry ----------
export type FinalRow={application_id:string;name:string;slug:string;batch:string;score_percent:number|null;result_url:string;note:string;updated_at:string|null};
export async function finalRows(desk:Desk):Promise<FinalRow[]>{
 if(!desk.faculty)return [];
 return (await db().prepare("SELECT a.id AS application_id,a.name,a.slug,a.batch,r.score_percent,COALESCE(r.result_url,'') AS result_url,COALESCE(r.note,'') AS note,r.updated_at FROM applications a JOIN faculty_assignments fa ON fa.slug=a.slug AND fa.batch=a.batch AND fa.faculty_id=? LEFT JOIN final_assessment_results r ON r.application_id=a.id WHERE "+enrolledSql("a.")+" ORDER BY a.slug,a.batch,a.name LIMIT 300").bind(desk.faculty.id).all<FinalRow>()).results;
}
export async function saveFinalResult(desk:Desk,applicationId:string,scoreText:string,urlText:string,noteText:string):Promise<Notice>{
 if(!desk.faculty)return "denied";
 const score=scoreText.trim(),url=cleanUrl(urlText.trim()),note=clip(noteText,300);
 if(!idOk(applicationId)||url===null||(score&&!/^\d{1,3}$/.test(score))||(score&&Number(score)>100)||(!score&&!url))return "invalid";
 const d=db(),a=await d.prepare("SELECT slug,batch FROM applications a WHERE a.id=? AND "+enrolledSql("a.")).bind(applicationId).first<{slug:string;batch:string}>();
 if(!a||!await canManage(desk,a.slug,a.batch))return "denied";
 const prior=await d.prepare("SELECT score_percent,result_url,note FROM final_assessment_results WHERE application_id=?").bind(applicationId).first<{score_percent:number|null;result_url:string;note:string}>();
 const next=score===""?null:Number(score);
 if(prior&&prior.score_percent===next&&prior.result_url===url&&prior.note===note)return "already";
 await d.batch([
  d.prepare("INSERT INTO final_assessment_results(application_id,slug,batch,score_percent,result_url,note,entered_by,updated_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(application_id) DO UPDATE SET score_percent=excluded.score_percent,result_url=excluded.result_url,note=excluded.note,entered_by=excluded.entered_by,updated_at=excluded.updated_at").bind(applicationId,a.slug,a.batch,next,url,note,desk.actor,iso()),
  auditStmt(desk.actor,"enter final assessment result",applicationId,prior?String(prior.score_percent??""):null,next===null?"link only":String(next)),
 ]);
 return "saved";
}

// ---------- support reply templates (staff and admin) ----------
export type Template={id:string;title:string;body:string};
export async function listTemplates():Promise<Template[]>{
 return (await db().prepare("SELECT id,title,body FROM support_reply_templates WHERE active=1 ORDER BY title LIMIT 50").all<Template>()).results;
}
export async function templateById(id:string):Promise<Template|null>{
 if(!idOk(id))return null;
 return await db().prepare("SELECT id,title,body FROM support_reply_templates WHERE id=? AND active=1").bind(id).first<Template>();
}
export async function saveTemplate(actor:string,titleText:string,bodyText:string):Promise<Notice>{
 const title=clip(titleText,80),body=clipLong(bodyText,1000);
 if(title.length<3||body.length<3)return "invalid";
 const d=db(),id=crypto.randomUUID();
 const r=await d.prepare("INSERT INTO support_reply_templates(id,title,body,created_by,created_at) SELECT ?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM support_reply_templates WHERE active=1 AND title=?)").bind(id,title,body,actor,iso(),title).run();
 if(!r.meta.changes)return "already";
 await auditStmt(actor,"save support reply template","template:"+id,null,title).run();
 return "saved";
}
export async function archiveTemplate(actor:string,id:string):Promise<Notice>{
 if(!idOk(id))return "invalid";
 const r=await db().prepare("UPDATE support_reply_templates SET active=0 WHERE id=? AND active=1").bind(id).run();
 if(!r.meta.changes)return "already";
 await auditStmt(actor,"archive support reply template","template:"+id,"active","archived").run();
 return "saved";
}

// ---------- staff today (read only, real rows) ----------
export type TodayClass={slug:string;batch:string;day:number;starts_at:string;ends_at:string;has_link:boolean;has_backup:boolean;faculty:string|null;done:boolean};
export async function todayClasses(now=new Date()):Promise<TodayClass[]>{
 const ist=new Date(now.getTime()+330*60_000).toISOString().slice(0,10);
 return (await db().prepare("SELECT s.slug,s.batch,s.day,s.starts_at,s.ends_at,(s.live_url<>'') AS has_link,EXISTS(SELECT 1 FROM class_session_backups b WHERE b.slug=s.slug AND b.batch=s.batch AND b.day=s.day AND (b.backup_url<>'' OR b.dial_in<>'')) AS has_backup,(SELECT f.name FROM faculty_assignments fa JOIN faculty_profiles f ON f.id=fa.faculty_id WHERE fa.slug=s.slug AND fa.batch=s.batch) AS faculty,EXISTS(SELECT 1 FROM faculty_progress p WHERE p.slug=s.slug AND p.batch=s.batch AND p.day=s.day) AS done FROM class_sessions s WHERE substr(s.starts_at,1,10)=? ORDER BY s.starts_at LIMIT 50").bind(ist).all<{slug:string;batch:string;day:number;starts_at:string;ends_at:string;has_link:number;has_backup:number;faculty:string|null;done:number}>()).results
  .map(r=>({...r,has_link:!!r.has_link,has_backup:!!r.has_backup,done:!!r.done}));
}
export async function todayCounts(){
 const d=db(),now=iso();
 const [tickets,oldest,reviews,openConduct]=await Promise.all([
  d.prepare("SELECT COUNT(*) AS n FROM applicant_support WHERE status='open'").first<{n:number}>(),
  d.prepare("SELECT MIN(created_at) AS t FROM applicant_support WHERE status='open'").first<{t:string|null}>(),
  d.prepare("SELECT COUNT(*) AS n FROM applications WHERE review_state IN ('submitted','under_review')").first<{n:number}>(),
  d.prepare("SELECT COUNT(*) AS n FROM proctoring_flag_reviews WHERE status='pending'").first<{n:number}>(),
 ]);
 return {openTickets:tickets?.n??0,oldestTicket:oldest?.t??null,oldestHours:oldest?.t?Math.max(0,Math.floor((Date.now()-Date.parse(oldest.t))/3_600_000)):0,pendingReviews:reviews?.n??0,pendingFlags:openConduct?.n??0,at:now};
}
