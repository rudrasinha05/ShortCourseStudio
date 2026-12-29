import {batchLocked,getExtras} from "./batch-extras";
import {attendanceEligibility} from "./batch-phase";
import {removeSlides,storeSlides} from "./class-slide-files";
import {safeUrl} from "./class-sessions";
import {FINAL_DAY,LEGACY_FINAL_DAY,courseDayCount,dayList} from "./course-days";
import {z} from "zod";
import {logBlockedReuse,recordUploads,reuseBlocked} from "./content-ownership";
import {nextCertificateNumber,certificatePattern,batchKeyPattern,nextBatchKey,courseIdFor,courseCode} from "./ids";
import {setCourseProgram} from "./programs";
import {canOpenApplications} from "./course-approval";
import {batchIsLive,db,enrolledSql,getCourses,lookup,paidStatesSql,paymentAmount,type Application} from "./enrollment";
import {PAISE,registrationSlug} from "./courses";
import {readAdminSchedule} from "./batch-schedule";
import {assignFacultyToBatch} from "./portals";
import {notifyBatch} from "./student-notifications";
import {sendTransactional,certificateReadyEmail} from "./transactional-email";
import {whatsappNoticeForApplication} from "./whatsapp-notify";

export type Reader=(key:string)=>string;
const auditKey=/^[a-z0-9-]{1,90}$/;
const ref=/^SCS-[A-F0-9]{20}$/;
const https=z.string().trim().max(1200).refine(s=>!s||/^https:\/\/[^\s]+$/i.test(s)&&(()=>{try{const u=new URL(s);return !!u.hostname&&!u.username&&!u.password;}catch{return false;}})());
export const contentSchema=z.object({
 headline:z.string().trim().max(90),intro:z.string().trim().max(450),catalogue:z.string().trim().max(90),
 brochure:https,faq:z.string().trim().max(1800),contact:z.union([z.literal(""),z.string().trim().email().max(150)]),
 slides:z.array(z.string().regex(auditKey)).max(6),recommendations:z.array(z.string().regex(auditKey)).max(12),
 tagline:z.string().trim().max(90),studioLogo:https,instituteLogo:https,cta:z.string().trim().max(40),
 // Added later: defaults keep previously saved content valid.
 phone:z.string().trim().max(30).refine(s=>!s||/^\+?[0-9][0-9 -]{6,28}$/.test(s)).default(""),
 address:z.string().trim().max(300).default(""),
 terms:z.string().trim().max(5000).default(""),
 refund:z.string().trim().max(5000).default(""),
 // Homepage notices and partner companies; edited as one line each in Admin > Website.
 notices:z.array(z.object({title:z.string().trim().min(2).max(140),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),link:https})).max(8).default([]),
 partners:z.array(z.object({name:z.string().trim().min(2).max(60),role:z.string().trim().max(90),logo:https,url:https})).max(12).default([]),
 // Student reviews: only real, permitted quotes added by admin. The homepage section stays hidden while this is empty.
 reviews:z.array(z.object({name:z.string().trim().min(2).max(60),course:z.string().trim().max(90),text:z.string().trim().min(10).max(400)})).max(6).default([]),
});
// "Title | 2026-12-05 | https://link" and "Name | Role | https://logo | https://site".
export const istToday=()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
const lines=(text:string)=>text.split("\n").map(l=>l.trim()).filter(Boolean).map(l=>l.split("|").map(x=>x.trim()));
export const noticeLines=(n:{title:string;date:string;link:string}[])=>n.map(x=>[x.title,x.date,x.link].filter((v,i)=>v||i<2).join(" | ")).join("\n");
export const partnerLines=(n:{name:string;role:string;logo:string;url:string}[])=>n.map(x=>[x.name,x.role,x.logo,x.url].join(" | ").replace(/( \|\s*)+$/,"")).join("\n");
export const reviewLines=(n:{name:string;course:string;text:string}[])=>n.map(x=>[x.name,x.course,x.text].join(" | ")).join("\n");
const emptyContent={headline:"",intro:"",catalogue:"",brochure:"",faq:"",contact:"",slides:[],recommendations:[],tagline:"",studioLogo:"",instituteLogo:"",cta:"",phone:"",address:"",terms:"",refund:"",notices:[],partners:[],reviews:[]};
const noticesSchema=z.object({receipt:z.string().trim().max(500),accepted:z.string().trim().max(500),declined:z.string().trim().max(500),classReminder:z.string().trim().max(500)});
const emptyNotices={receipt:"",accepted:"",declined:"",classReminder:""};
export type FormField={key:string;label:string;required:boolean};
export type BatchRules={application_limit:number;closes_at:string;payment_paused:number;fee_paise:number|null;form_fields:string;form_version:number};
export const formFields=(rules:BatchRules):FormField[]=>JSON.parse(rules.form_fields);
export const priceText=(paise=PAISE)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:paise%100?2:0,minimumFractionDigits:paise%100?2:0}).format(paise/100);
export type Note={id:number;application_id:string;note:string;actor:string;created_at:string};
export type Learning={application_id:string;attendance:string;score:number|null;result:string;certificate_id:string|null;issued_at:string|null;issued_name:string|null;issued_course:string|null};
export type Audit={id:number;actor:string;action:string;target:string;created_at:string;previous:string|null;next:string|null};
const iso=()=>new Date().toISOString();
const fallback:BatchRules={application_limit:0,closes_at:"",payment_paused:0,fee_paise:null,form_fields:"[]",form_version:0};
async function config<T>(key:string,schema:z.ZodType<T>,defaults:T){
 const value=await db().prepare("SELECT value FROM admin_settings WHERE key=?").bind(key).first<string>("value");
 if(!value)return defaults;
 try{return schema.parse(JSON.parse(value));}catch{return defaults;}
}
export const getSiteContent=()=>config("content",contentSchema,emptyContent);
export const getNoticeTemplates=()=>config("notices",noticesSchema,emptyNotices);
export async function getBatchRules(slug:string,batch:string){
 return await db().prepare("SELECT application_limit,closes_at,payment_paused,fee_paise,form_fields,form_version FROM batch_rules WHERE slug=? AND batch=?").bind(slug,batch).first<BatchRules>()??fallback;
}
export const actorFor=(req:Request)=>req.headers.get("oai-authenticated-user-email")?.toLowerCase()||"owner API";
function auditStmt(actor:string,action:string,target:string,previous:string|null=null,next:string|null=null){
 return db().prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) VALUES(?,?,?,?,?,?)").bind(actor,action,target,iso(),previous,next);
}
export async function audit(actor:string,action:string,target:string){await auditStmt(actor,action,target).run();}
export type AuditFilters={q?:string;actor?:string;action?:string;from?:string;to?:string;page?:string};
const AUDIT_PAGE=25;
const istDay=(v:string|undefined,end:boolean)=>{
 if(!v||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;
 const t=Date.parse(v+"T00:00:00+05:30");
 return Number.isNaN(t)?null:new Date(t+(end?86400000:0)).toISOString();
};
// Filters on the change history; the date range is read as whole days in IST.
export async function getAudit(f:AuditFilters={}){
 const where:string[]=[],args:(string|number)[]=[];
 const q=(f.q??"").trim().slice(0,80);
 if(q){where.push("(target LIKE ? ESCAPE '\\' OR actor LIKE ? ESCAPE '\\' OR action LIKE ? ESCAPE '\\')");const l="%"+q.replace(/[\\%_]/g,"\\$&")+"%";args.push(l,l,l);}
 if(f.actor){where.push("actor=?");args.push(f.actor.slice(0,200));}
 if(f.action){where.push("action=?");args.push(f.action.slice(0,120));}
 const from=istDay(f.from,false),to=istDay(f.to,true);
 if(from){where.push("created_at>=?");args.push(from);}
 if(to){where.push("created_at<?");args.push(to);}
 const w=where.length?" WHERE "+where.join(" AND "):"";
 const page=Math.max(1,Math.min(400,parseInt(f.page??"1",10)||1));
 const d=db();
 const [rows,count,actors,actions]=await Promise.all([
  d.prepare("SELECT * FROM admin_audit"+w+" ORDER BY id DESC LIMIT ? OFFSET ?").bind(...args,AUDIT_PAGE+1,(page-1)*AUDIT_PAGE).all<Audit>(),
  d.prepare("SELECT COUNT(*) AS n FROM admin_audit"+w).bind(...args).first<{n:number}>(),
  d.prepare("SELECT DISTINCT actor FROM admin_audit ORDER BY actor LIMIT 100").all<{actor:string}>(),
  d.prepare("SELECT DISTINCT action FROM admin_audit ORDER BY action LIMIT 100").all<{action:string}>(),
 ]);
 return {rows:rows.results.slice(0,AUDIT_PAGE),more:rows.results.length>AUDIT_PAGE,page,total:count?.n??0,actors:actors.results.map(x=>x.actor),actions:actions.results.map(x=>x.action)};
}
async function saveConfig(actor:string,key:"content"|"notices",value:string){
 const d=db(),now=iso();
 await d.batch([
  d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) VALUES(?,?,?,?,(SELECT value FROM admin_settings WHERE key=?),?)").bind(actor,"save "+key,key,now,key,value),
  d.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at").bind(key,value,now)
 ]);
}
export async function saveWebsite(actor:string,val:Reader){
 const readList=(name:string)=>[...new Set(val(name).split(/[,\n]/).map(s=>s.trim()).filter(Boolean))];
 const data=contentSchema.safeParse(Object.fromEntries(Object.keys(emptyContent).map(key=>[key,key==="slides"||key==="recommendations"?readList(key):key==="notices"?lines(val(key)).map(([title="",date="",link=""])=>({title,date:date||istToday(),link})):key==="partners"?lines(val(key)).map(([name="",role="",logo="",url=""])=>({name,role,logo,url})):key==="reviews"?lines(val(key)).map(([name="",course="",...rest])=>({name,course,text:rest.join(" | ")})):val(key)])));
 if(!data.success)return false;
 const allowed=new Set((await getCourses()).filter(c=>registrationSlug(c.slug)===c.slug).map(c=>c.slug));
 if([...data.data.slides,...data.data.recommendations].some(s=>!allowed.has(s)))return false;
 await saveConfig(actor,"content",JSON.stringify(data.data));return true;
}
export async function saveNotices(actor:string,val:Reader){
 const data=noticesSchema.safeParse(Object.fromEntries(Object.keys(emptyNotices).map(k=>[k,val(k)])));
 if(!data.success)return false;
 await saveConfig(actor,"notices",JSON.stringify(data.data));return true;
}
export async function restoreSettings(actor:string,id:string){
 if(!/^\d{1,10}$/.test(id))return false;
 const row=await db().prepare("SELECT target,previous FROM admin_audit WHERE id=? AND action IN ('save content','save notices')").bind(Number(id)).first<{target:"content"|"notices";previous:string|null}>();
 if(!row)return false;
 await saveConfig(actor,row.target,row.previous??JSON.stringify(row.target==="content"?emptyContent:emptyNotices));return true;
}
export async function saveBatchRules(actor:string,val:Reader){
 const slug=val("slug"),batch=val("batch"),c=await lookup(slug);
 if(!c||c.batch!==batch||registrationSlug(slug)!==slug)return false;
 if(await batchLocked(slug,batch))return false;
 const limit=val("applicationLimit"),closed=val("closesAt"),paused=val("paymentPaused");
 if(!/^\d{1,6}$/.test(limit)||Number(limit)>100000||!["yes","no"].includes(paused))return false;
 let close="";
 if(closed){
  if(!/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(closed))return false;
  const d=new Date(closed+"+05:30"), wall=new Date(closed+"Z");
  if(!Number.isFinite(d.valueOf())||wall.toISOString().slice(0,16)!==closed)return false;
  close=d.toISOString();
 }
 const rawFee=val("fee").trim(),fee=rawFee?Number(rawFee):null;
 if(rawFee&&(!/^\d{1,6}(\.\d{1,2})?$/.test(rawFee)||fee===null||fee<1))return false;
 const lines=val("customFields").split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 if(lines.length>5||lines.some(x=>x.length>81||x==="*"))return false;
 const fields=JSON.stringify(lines.map((line,i)=>({key:"field"+(i+1),label:line.startsWith("*")?line.slice(1).trim():line,required:line.startsWith("*")})));
 const d=db();await d.batch([
  d.prepare("INSERT INTO batch_rules(slug,batch,application_limit,closes_at,payment_paused,fee_paise,form_fields,form_version) VALUES(?,?,?,?,?,?,?,CASE WHEN ?='[]' THEN 0 ELSE 1 END) ON CONFLICT(slug,batch) DO UPDATE SET application_limit=excluded.application_limit,closes_at=excluded.closes_at,payment_paused=excluded.payment_paused,fee_paise=excluded.fee_paise,form_version=batch_rules.form_version+CASE WHEN batch_rules.form_fields<>excluded.form_fields THEN 1 ELSE 0 END,form_fields=excluded.form_fields").bind(slug,batch,Number(limit),close,paused==="yes"?1:0,fee===null?null:Math.round(fee*100),fields,fields),
  auditStmt(actor,"save batch rules",slug+"/"+batch)
 ]);return true;
}
export async function addApplicantNote(actor:string,id:string,raw:string){
 const note=raw.trim();
 if(!ref.test(id)||note.length<2||note.length>1000)return false;
 const d=db();const r=await d.prepare("INSERT INTO applicant_notes(application_id,note,actor,created_at) SELECT id,?,?,? FROM applications WHERE id=?").bind(note,actor,iso(),id).run();
 if(r.meta.changes)await audit(actor,"add applicant note",id);
 return !!r.meta.changes;
}
export async function recordLearning(actor:string,val:Reader){
 const id=val("id"),raw=val("score"),result=val("result");
 const owner=await db().prepare("SELECT slug FROM applications WHERE id=?").bind(id).first<{slug:string}>();
 const attendance=dayList(owner?await courseDayCount(owner.slug):5).filter(i=>val("present"+i)==="yes");
 if(!ref.test(id)||!["pending","passed","not_passed"].includes(result)||raw&&!/^\d{1,3}$/.test(raw)||Number(raw)>100)return false;
 const d=db();const r=await d.prepare("INSERT INTO learning_records(application_id,attendance,score,result) SELECT id,?,?,? FROM applications WHERE id=? AND "+enrolledSql()+" ON CONFLICT(application_id) DO UPDATE SET attendance=excluded.attendance,score=excluded.score,result=excluded.result WHERE learning_records.certificate_id IS NULL OR excluded.result='passed'").bind(JSON.stringify(attendance),raw?Number(raw):null,result,id).run();
 if(r.meta.changes)await audit(actor,"record attendance and result",id);
 return !!r.meta.changes;
}
export async function certificateAction(actor:string,id:string,action:string){
 if(!ref.test(id)||!["issue","revoke"].includes(action))return false;
 const d=db();
 const a=await d.prepare("SELECT slug,batch,name FROM applications WHERE id=? AND "+enrolledSql()).bind(id).first<{slug:string;batch:string;name:string}>();
 let r,prevCert:string|null=null,nextCert:string|null=null;
 if(action==="revoke"){
  const cur=await d.prepare("SELECT certificate_id FROM learning_records WHERE application_id=? AND certificate_id IS NOT NULL").bind(id).first<{certificate_id:string}>();
  prevCert=cur?.certificate_id??null;
  r=await d.prepare("UPDATE learning_records SET certificate_id=NULL,issued_at=NULL,issued_name=NULL,issued_course=NULL WHERE application_id=? AND certificate_id IS NOT NULL").bind(id).run();
 }else{
  if(!a)return false;
  const c=await lookup(a.slug);
  {
   // Optional rule: a student must attend at least this share of class days to earn the certificate.
   const min=(await getExtras(a.slug,a.batch)).attendanceMin;
   if(min){
    const raw=await d.prepare("SELECT attendance FROM learning_records WHERE application_id=?").bind(id).first<string>("attendance");
    let days:unknown[]=[];try{const p=JSON.parse(raw??"[]");if(Array.isArray(p))days=p;}catch{}
    if(!attendanceEligibility(days.length,await courseDayCount(a.slug),min).eligible)return false;
   }
  }
  const ok=await d.prepare("SELECT 1 AS ok FROM learning_records WHERE application_id=? AND result='passed' AND certificate_id IS NULL").bind(id).first();
  if(!ok)return false;
  const cert=await nextCertificateNumber(a.slug,a.batch,c?.title??a.slug);
  nextCert=cert;
  r=await d.prepare("UPDATE learning_records SET certificate_id=?,issued_at=?,issued_name=?,issued_course=? WHERE application_id=? AND result='passed' AND certificate_id IS NULL AND EXISTS (SELECT 1 FROM applications a WHERE a.id=? AND "+enrolledSql("a.")+")").bind(cert,iso(),a.name,c?.title??a.slug,id,id).run();
 }
 if(r.meta.changes)await auditStmt(actor,action+" certificate",id,prevCert,nextCert).run();
 if(r.meta.changes&&action==="issue"&&nextCert){const e=await d.prepare("SELECT name,email,slug FROM applications WHERE id=?").bind(id).first<{name:string;email:string;slug:string}>();if(e){const c=await lookup(e.slug).catch(()=>null);const m=certificateReadyEmail({name:e.name,course:c?.title??e.slug,certificateId:nextCert});await sendTransactional(e.email,m.subject,m.text);await whatsappNoticeForApplication(id,"CERTIFICATE_READY",n=>[n,c?.title??e.slug,nextCert]);}}
 return !!r.meta.changes;
}
export async function learningFor(ids:string[]){
 if(!ids.length)return [];
 return (await db().prepare("SELECT * FROM learning_records WHERE application_id IN ("+ids.map(()=>"?").join(",")+")").bind(...ids).all<Learning>()).results;
}
export async function notesFor(ids:string[]){
 if(!ids.length)return [];
 return (await db().prepare("SELECT id,application_id,note,actor,created_at FROM (SELECT *,ROW_NUMBER() OVER (PARTITION BY application_id ORDER BY id DESC) AS rn FROM applicant_notes WHERE application_id IN ("+ids.map(()=>"?").join(",")+")) WHERE rn<=8 ORDER BY id DESC").bind(...ids).all<Note>()).results;
}
export async function verifyCertificate(id:string){
 if(!certificatePattern.test(id))return null;
 return await db().prepare("SELECT issued_at,issued_name,issued_course FROM learning_records WHERE certificate_id=?").bind(id).first<Pick<Learning,"issued_at"|"issued_name"|"issued_course">>();
}
/** Programme that a certificate belongs to (STEP when the course has no saved link). */
export async function certificateProgram(id:string){
 if(!certificatePattern.test(id))return null;
 try{
  const row=await db().prepare("SELECT cp.program AS program FROM learning_records l JOIN applications a ON a.id=l.application_id LEFT JOIN course_programs cp ON cp.slug=a.slug WHERE l.certificate_id=?").bind(id).first<{program:string|null}>();
  const {getProgram,STEP_PROGRAM}=await import("./programs");
  return (await getProgram(row?.program||"step"))??STEP_PROGRAM;
 }catch{return null;}
}
export async function verifyCertificateRevocation(id:string){
 if(!certificatePattern.test(id))return null;
 return await db().prepare("SELECT created_at,target FROM admin_audit WHERE action='revoke certificate' AND previous=? ORDER BY id DESC LIMIT 1").bind(id).first<{created_at:string;target:string}>();
}
export async function certificateRevokedForApplication(applicationId:string){
 if(!ref.test(applicationId))return null;
 return await db().prepare("SELECT previous AS certificate_id,created_at FROM admin_audit WHERE action='revoke certificate' AND target=? AND previous IS NOT NULL ORDER BY id DESC LIMIT 1").bind(applicationId).first<{certificate_id:string;created_at:string}>();
}

export async function saveCatalogueCourse(actor:string,val:Reader){
 const slug=val("slug"),state=val("visibility");
 if(!auditKey.test(slug)||!["draft","published","archived","deleted"].includes(state)||registrationSlug(slug)!==slug)return false;
 const d=db(),now=iso();
 if(val("create")==="yes"){
  const {TRACK_DETAILS}=await import("./courses");
  const title=val("title").trim(),track=val("track"),summary=val("summary").trim(),outcome=val("outcome").trim(),format=val("format"),instructor=val("instructor").trim(),tools=val("tools").trim();
  const dayTotal=Math.max(1,Math.min(60,Math.trunc(Number(val("dayTotal")))||5)),days=Array.from({length:dayTotal},(_,i)=>[val("topic"+i).trim(),val("practical"+i).trim()]);
  if(!slug.startsWith("studio-")||state!=="draft"||title.length<3||title.length>100||!Object.hasOwn(TRACK_DETAILS,track)||!["regular","exclusive"].includes(format)||summary.length<4||summary.length>450||outcome.length<4||outcome.length>300||instructor.length>100||tools.length>150||days.some(([a,b])=>a.length<2||a.length>140||b.length<2||b.length>320))return false;
  const r=await d.prepare("INSERT INTO course_catalogue(slug,visibility,definition) VALUES(?,'draft',?) ON CONFLICT(slug) DO NOTHING").bind(slug,JSON.stringify({slug,title,track,blurb:summary,outcome,days,level:"All levels",tools:tools||"To be announced",instructor:instructor||undefined,exclusive:format==="exclusive"||undefined})).run();
  if(r.meta.changes){
   await courseCode(slug,title);
   const prog=val("program");
   if(prog&&prog!=="step")await setCourseProgram(actor,slug,prog);
   await audit(actor,"create course",slug);
  }
  return !!r.meta.changes;
 }
 if(!await lookup(slug))return false;
 // Unpublishing locks intake atomically without modifying existing registrations.
 await d.batch([
  d.prepare("INSERT INTO course_catalogue(slug,visibility) VALUES(?,?) ON CONFLICT(slug) DO UPDATE SET visibility=excluded.visibility").bind(slug,state),
  d.prepare("UPDATE course_settings SET status='closed' WHERE slug=? AND ?<>'published' AND status='open'").bind(slug,state),
  d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,next) VALUES(?,?,?,?,?)").bind(actor,state==="deleted"?"delete course":"set catalogue visibility",slug,now,state)
 ]);
 return true;
}
/** Closes applications for the active batch if they are open. Existing applications are untouched. */
export async function closeCourseApplications(actor:string,slug:string){
 if(!auditKey.test(slug)||registrationSlug(slug)!==slug||!await lookup(slug))return false;
 const r=await db().prepare("UPDATE course_settings SET status='closed' WHERE slug=? AND status='open'").bind(slug).run();
 if(r.meta.changes)await audit(actor,"close applications",slug);
 return !!r.meta.changes;
}
/** Opens applications for the active batch of a published course that is not announced or is closed. Existing applications are untouched. */
export async function openCourseApplications(actor:string,slug:string){
 const c=auditKey.test(slug)&&registrationSlug(slug)===slug?await lookup(slug):null;
 if(!c)return false;
 if(!(await canOpenApplications(slug)).ok)return false;
 const r=await db().prepare("UPDATE course_settings SET status='open' WHERE slug=? AND status IN ('soon','closed') AND COALESCE((SELECT visibility FROM course_catalogue WHERE slug=?),'published')='published'").bind(slug,slug).run();
 if(r.meta.changes){
  await db().prepare("UPDATE batch_rules SET closes_at='' WHERE slug=? AND batch=? AND closes_at<>'' AND closes_at<=?").bind(slug,c.batch,new Date().toISOString()).run();
  await audit(actor,"open applications",slug);
 }
 return !!r.meta.changes;
}
export async function switchBatch(actor:string,val:Reader){
 const slug=val("slug"),from=val("batch"),mode=val("batchAction");let to=val("nextBatch").trim();
 const structured=val("structuredSchedule")==="1";
 const parsedSchedule=structured?readAdminSchedule(val,{schedule:"",mode:""},true):{schedule:val("schedule").trim(),mode:val("deliveryMode").trim()};
 if(!parsedSchedule)return false;
 const startSchedule=parsedSchedule.schedule.trim(),startMode=parsedSchedule.mode.trim();
 if(!auditKey.test(slug)||registrationSlug(slug)!==slug||!["new","restore"].includes(mode)||startSchedule.length>150||startMode.length>100||(!structured&&(startSchedule.length>80||startMode.length>60)))return false;
 const rawLimit=val("applicationLimit").trim(),rawClosed=val("closesAt").trim(),rawFee=val("fee").trim(),rawPaused=val("paymentPaused").trim();
 if(rawLimit&&(!/^\d{1,6}$/.test(rawLimit)||Number(rawLimit)>100000))return false;
 if(rawPaused&&!["yes","no"].includes(rawPaused))return false;
 let close="";
 if(rawClosed){
  if(!/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(rawClosed))return false;
  const closedDate=new Date(rawClosed+"+05:30"),wall=new Date(rawClosed+"Z");
  if(!Number.isFinite(closedDate.valueOf())||wall.toISOString().slice(0,16)!==rawClosed)return false;
  close=closedDate.toISOString();
 }
 const fee=rawFee?Number(rawFee):null;
 if(rawFee&&(!/^\d{1,6}(\.\d{1,2})?$/.test(rawFee)||fee===null||fee<1))return false;
 const facultyId=val("faculty").trim();
 if(facultyId&&!z.string().uuid().safeParse(facultyId).success)return false;
 const openWanted=val("openApplications")==="yes"||val("status")==="open";
 const c=await lookup(slug);if(!c||c.batch!==from||c.status==="open")return false;
 // A programme course (not STEP) may not start any new round until its approval gate passes.
 if(!(await canOpenApplications(slug)).ok)return false;
 // Every new batch is an application round: it needs a close date in the future and an open time (now, or a set date before the close).
 const rawOpens=val("opensAt").trim(),opens=rawOpens?windowIso(rawOpens):"";
 if(opens===null)return false;
 if(mode==="new"){
  if(!close||Date.parse(close)<=Date.now())return false;
  if(!openWanted&&!opens)return false;
  if(opens&&opens>=close)return false;
 }
 const d=db();
 let facultyProfile:{id:string;name:string;qualification:string;bio:string}|null=null;
 if(facultyId){
  facultyProfile=await d.prepare("SELECT id,name,qualification,bio FROM faculty_profiles WHERE id=? AND active=1").bind(facultyId).first<{id:string;name:string;qualification:string;bio:string}>();
  if(!facultyProfile)return false;
 }
 if(!to&&mode==="new"){
  // Blank Batch ID: build the next one (course ID + B + two-digit serial) that nothing uses yet.
  const taken=[from,...(await batchHistory(slug)).map(b=>b.batch),...(await d.prepare("SELECT DISTINCT batch FROM applications WHERE slug=?").bind(slug).all<{batch:string}>()).results.map(r=>r.batch)];
  to=nextBatchKey(await courseIdFor(slug,c.title),taken);
 }
 if(!batchKeyPattern.test(to)||to===from)return false;
 const old=await d.prepare("SELECT schedule,mode FROM batch_archive WHERE slug=? AND batch=?").bind(slug,to).first<{schedule:string;mode:string}>();
 const seen=await d.prepare("SELECT 1 FROM applications WHERE slug=? AND batch=? LIMIT 1").bind(slug,to).first();
 if(mode==="new"&&(old||seen)||mode==="restore"&&!old)return false;
 const finalSchedule=mode==="restore"?(startSchedule||old!.schedule):startSchedule;
 const finalMode=mode==="restore"?(startMode||old!.mode):startMode;
 const bannerFaculty=c.needsInstructor?await d.prepare("SELECT faculty FROM course_banners WHERE slug=? AND batch=? AND trim(faculty)<>''").bind(slug,to).first<{faculty:string}>():null;
 if(openWanted){
  if(c.visibility!=="published")return false;
 }
 const targetStatus=openWanted?"open":"soon";
 const hasRuleUpdate=!!(rawLimit||rawClosed||rawFee||rawPaused);
 const existingRule=mode==="restore"&&hasRuleUpdate?await getBatchRules(slug,to):fallback;
 const nextLimit=rawLimit?Number(rawLimit):existingRule.application_limit;
 const nextClose=rawClosed?close:existingRule.closes_at;
 const nextPaused=rawPaused?(rawPaused==="yes"?1:0):existingRule.payment_paused;
 const nextFee=rawFee?Math.round(fee!*100):existingRule.fee_paise;
 const statements=[
  d.prepare("INSERT INTO batch_archive(slug,batch,schedule,mode,status) VALUES(?,?,?,?,?) ON CONFLICT(slug,batch) DO UPDATE SET schedule=excluded.schedule,mode=excluded.mode,status=excluded.status").bind(slug,from,c.schedule,c.mode,c.status),
  d.prepare("INSERT INTO course_settings(slug,batch,schedule,mode,status) VALUES(?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET batch=excluded.batch,schedule=excluded.schedule,mode=excluded.mode,status=excluded.status WHERE course_settings.batch=? AND course_settings.status<>'open'").bind(slug,to,finalSchedule,finalMode,targetStatus,from),
 ];
 if(hasRuleUpdate){
  statements.push(d.prepare("INSERT INTO batch_rules(slug,batch,application_limit,closes_at,payment_paused,fee_paise,form_fields,form_version) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(slug,batch) DO UPDATE SET application_limit=excluded.application_limit,closes_at=excluded.closes_at,payment_paused=excluded.payment_paused,fee_paise=excluded.fee_paise").bind(slug,to,nextLimit,nextClose,nextPaused,nextFee,existingRule.form_fields,existingRule.form_version));
 }
 if(c.needsInstructor&&facultyProfile&&!bannerFaculty){
  statements.push(d.prepare("INSERT INTO course_banners(slug,batch,faculty,qualification,profile,visible) VALUES(?,?,?,?,?,0) ON CONFLICT(slug,batch) DO UPDATE SET faculty=excluded.faculty,qualification=CASE WHEN course_banners.qualification='' THEN excluded.qualification ELSE course_banners.qualification END,profile=CASE WHEN course_banners.profile='' THEN excluded.profile ELSE course_banners.profile END WHERE trim(course_banners.faculty)=''").bind(slug,to,facultyProfile.name,facultyProfile.qualification,facultyProfile.bio));
 }
 const r=await d.batch(statements);
 if(!r[1].meta.changes)return false;
 if(facultyProfile){
  await assignFacultyToBatch(slug,to,facultyProfile.id,actor);
 }
 if(opens&&!openWanted){
  const {getExtras,saveExtras}=await import("./batch-extras");
  await saveExtras(slug,to,{...(await getExtras(slug,to)),opensAt:opens});
 }
 await audit(actor,mode+" batch",slug+"/"+to);
 return true;
}
export async function batchHistory(slug:string){
 return (await db().prepare("SELECT batch,schedule,mode,status FROM batch_archive WHERE slug=? ORDER BY batch").bind(slug).all<{batch:string;schedule:string;mode:string;status:string}>()).results;
}

export async function recordOfflinePayment(actor:string,id:string,reference:string,raw:string){
 if(!ref.test(id)||!(/^[A-Za-z0-9._/-]{3,64}$/).test(reference)||!/^\d{1,6}(\.\d{1,2})?$/.test(raw))return false;
 const d=db(),payment="offline:"+reference,amount=Math.round(Number(raw)*100);
 if(amount<100)return false;
 const row=await d.prepare("SELECT * FROM applications WHERE id=?").bind(id).first<Application>();
 // The fee owed may differ from the stored amount for C pre-applications made while the course was free.
 if(!row||paymentAmount(row)!==amount)return false;
 // An unused Razorpay order does not block a verified offline payment. A later online capture
 // for that order cannot mark it paid again, and the webhook logs it for a refund.
 // A verified fee enrolls the student, the same as a verified online capture.
 const r=await d.prepare("UPDATE applications SET payment_state='paid',payment_id=?,amount=?,review_state='accepted',class_access=1 WHERE id=? AND payment_state='unpaid' AND payment_id IS NULL AND review_state<>'declined' AND amount=? AND NOT EXISTS (SELECT 1 FROM applications WHERE payment_id=?)").bind(payment,amount,id,row.amount,payment).run();
 if(r.meta.changes)await audit(actor,row.order_id?"record verified offline payment (online order "+row.order_id+" left unused)":"record verified offline payment",id);
 return !!r.meta.changes;
}

export async function updateFacultyProfile(actor:string,val:Reader){
 const id=val("id"),name=val("name").trim(),department=val("department").trim(),designation=val("designation").trim(),qualification=val("qualification").trim(),bio=val("bio").trim();
 const email=val("email").trim().toLowerCase();
 if(!z.string().uuid().safeParse(id).success||[name,department,designation].some(s=>s.length<2||s.length>100)||qualification.length>150||bio.length>300||!z.string().email().max(160).safeParse(email).success)return "invalid";
 const d=db();
 const current=await d.prepare("SELECT email FROM faculty_profiles WHERE id=?").bind(id).first<{email:string}>();
 if(!current||current.email!==val("currentEmail"))return "faculty-profile-stale";
 const emailChanged=current.email.toLowerCase()!==email;
 if(emailChanged&&val("confirmEmailChange")!=="yes")return "faculty-email-confirm";
 const r=await d.prepare(`UPDATE faculty_profiles SET email=?,name=?,department=?,designation=?,qualification=?,bio=?
  WHERE id=? AND email=? AND NOT EXISTS (SELECT 1 FROM faculty_profiles WHERE lower(email)=? AND id<>?)`)
  .bind(email,name,department,designation,qualification,bio,id,current.email,email,id).run();
 if(!r.meta.changes){
  const conflict=await d.prepare("SELECT 1 FROM faculty_profiles WHERE lower(email)=? AND id<>?").bind(email,id).first();
  return conflict?"faculty-email-in-use":"faculty-profile-stale";
 }
 await audit(actor,emailChanged?"edit faculty profile and sign-in email":"edit faculty profile",id);
 return "faculty-updated";
}
export async function batchReports(){
 return (await db().prepare(`SELECT slug,batch,COUNT(*) AS applications,
 SUM(CASE WHEN review_state='accepted' THEN 1 ELSE 0 END) AS accepted,
 SUM(CASE WHEN payment_state IN (${paidStatesSql()}) THEN amount ELSE 0 END) AS verified,
 SUM(CASE WHEN ${enrolledSql()} THEN 1 ELSE 0 END) AS enrolled
 FROM applications GROUP BY slug,batch ORDER BY slug,batch LIMIT 200`).all<{slug:string;batch:string;applications:number;accepted:number;verified:number;enrolled:number}>()).results;
}
export async function markProposalRevision(actor:string,id:string,raw:string){
 const note=raw.trim();if(!z.string().uuid().safeParse(id).success||note.length<3||note.length>1000)return false;
 const d=db(),now=iso();const r=await d.batch([
  d.prepare("INSERT INTO faculty_proposal_review(proposal_id,note,updated_at) SELECT id,?,? FROM faculty_proposals WHERE id=? AND status='submitted' ON CONFLICT(proposal_id) DO UPDATE SET note=excluded.note,updated_at=excluded.updated_at").bind(note,now,id),
  d.prepare("UPDATE faculty_proposals SET status='revision_requested' WHERE id=? AND status='submitted'").bind(id)
 ]);
 if(r[1].meta.changes)await audit(actor,"request proposal revision",id);
 return !!r[1].meta.changes;
}

export type Material={day:number;resource_title:string;resource_url:string;assignment_title:string;assignment_url:string;slides_title:string;slides_url:string};
export async function getMaterials(slug:string,batch:string){
 return (await db().prepare("SELECT day,resource_title,resource_url,assignment_title,assignment_url,slides_title,slides_url FROM batch_learning_material WHERE slug=? AND batch=? ORDER BY day").bind(slug,batch).all<Material>()).results;
}
export async function saveMaterials(actor:string,val:Reader,file:(name:string)=>File|undefined=()=>undefined){
 const slug=val("slug"),batch=val("batch"),c=await lookup(slug);
 if(!c||registrationSlug(slug)!==slug||!await batchIsLive(slug,batch))return false;
 const dayCount=await courseDayCount(slug);
 const before=await getMaterials(slug,batch);
 const keep=(day:number)=>before.find(b=>b.day===day);
 const only=val("onlyDay");
 const entries=[...dayList(dayCount),FINAL_DAY].filter(i=>!only||String(i)===only).map(i=>({i,rt:val("resourceTitle"+i).trim(),ru:val("resourceUrl"+i).trim(),
  // Day rows no longer take an assignment; whatever was saved earlier is left untouched. Only the final row (CodeChef) uses it.
  at:i===FINAL_DAY?val("assignmentTitle"+i).trim():keep(i)?.assignment_title??"",au:i===FINAL_DAY?val("assignmentUrl"+i).trim():keep(i)?.assignment_url??"",
  st:val("slidesTitle"+i).trim(),file:i===FINAL_DAY?undefined:file("slidesFile"+i),remove:val("slidesRemove"+i)==="yes",rec:i===FINAL_DAY||val("recordingFields")!=="yes"?null:val("recordingUrl"+i).trim()}));
 if(!entries.length||entries.some(x=>x.rt.length>120||x.at.length>120||x.st.length>120||!https.safeParse(x.ru).success||!https.safeParse(x.au).success||!safeUrl(x.rec??"")||Boolean(x.rt)!==Boolean(x.ru)||Boolean(x.at)!==Boolean(x.au)))return false;
 const final=entries.find(x=>x.i===FINAL_DAY);
 if(final?.au&&!(new URL(final.au).hostname==="codechef.com"||new URL(final.au).hostname.endsWith(".codechef.com")))return false;
 // Independent programmes: an expert's material cannot be reused in a different expert's batch unless the owner allowed it.
 const reused=await reuseBlocked(slug,batch,actor,entries.flatMap(x=>[{kind:"resource" as const,day:x.i,url:x.ru},{kind:"assignment" as const,day:x.i,url:x.au},{kind:"recording" as const,day:x.i,url:x.rec??""}]));
 if(reused.length){await logBlockedReuse(actor,slug,batch,reused);return false;}
 // Slides: a new upload replaces the old file, "remove" clears it, otherwise the saved file stays.
 const slides=new Map<number,{title:string;url:string}>();
 for(const x of entries){
  const old=keep(x.i);
  if(x.file){
   const stored=await storeSlides(slug,batch,x.i,x.file);
   if(!stored)return false;
   slides.set(x.i,{title:x.st||"Day "+x.i+" slides",url:stored.url});
  }else if(x.remove){
   await removeSlides(slug,batch,x.i);slides.set(x.i,{title:"",url:""});
  }else slides.set(x.i,{title:old?.slides_url?(x.st||old.slides_title):"",url:old?.slides_url??""});
 }
 const owned=entries.flatMap(x=>{const sl=slides.get(x.i);return [{kind:"resource" as const,day:x.i,url:x.ru},{kind:"assignment" as const,day:x.i,url:x.au},{kind:"slides" as const,day:x.i,url:sl?.url??""},{kind:"recording" as const,day:x.i,url:x.rec??""}];});
 const d=db();await d.batch([...entries.map(x=>{const sl=slides.get(x.i)!;return d.prepare("INSERT INTO batch_learning_material(slug,batch,day,resource_title,resource_url,assignment_title,assignment_url,slides_title,slides_url) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(slug,batch,day) DO UPDATE SET resource_title=excluded.resource_title,resource_url=excluded.resource_url,assignment_title=excluded.assignment_title,assignment_url=excluded.assignment_url,slides_title=excluded.slides_title,slides_url=excluded.slides_url").bind(slug,batch,x.i,x.rt,x.ru,x.at,x.au,sl.title,sl.url);}),
  // The recording link lives with the class schedule, so students see it as "Watch recording".
  ...entries.filter(x=>x.rec!==null).map(x=>d.prepare("INSERT INTO class_sessions(slug,batch,day,starts_at,ends_at,live_url,replay_url) VALUES(?,?,?,'','','',?) ON CONFLICT(slug,batch,day) DO UPDATE SET replay_url=excluded.replay_url").bind(slug,batch,x.i,x.rec)),
  ...(dayCount<LEGACY_FINAL_DAY?[d.prepare("DELETE FROM batch_learning_material WHERE slug=? AND batch=? AND day=?").bind(slug,batch,LEGACY_FINAL_DAY)]:[]),auditStmt(actor,"save learning materials",slug+"/"+batch)]);
 await recordUploads(actor,slug,batch,owned);
 if(entries.some(x=>x.file&&slides.get(x.i)?.url))await notifyBatch(slug,batch,"materials","New class materials","Resources or slides were updated for your course.","/student?view=courses");
 return true;
}

const windowTime=/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const windowIso=(v:string)=>{if(!windowTime.test(v))return null;const t=new Date(v+"+05:30");return Number.isFinite(t.valueOf())&&new Date(v+"Z").toISOString().slice(0,16)===v?t.toISOString():null;};
/** Saves when applications open by themselves and when they close, for the current batch. Blank clears the date. */
export async function saveBatchWindow(actor:string,slug:string,batch:string,opensRaw:string,closesRaw:string):Promise<"saved"|"invalid"|"stale"|"order"|"locked">{
 const opens=opensRaw.trim(),closes=closesRaw.trim();
 const o=opens?windowIso(opens):"",c=closes?windowIso(closes):"";
 if(o===null||c===null)return "invalid";
 if(o&&c&&o>=c)return "order";
 const course=await lookup(slug);
 if(!course||course.batch!==batch)return "stale";
 const {getExtras,saveExtras}=await import("./batch-extras");
 const x=await getExtras(slug,batch);
 if(x.completedAt)return "locked";
 const next={...x};
 if(o)next.opensAt=o;else delete next.opensAt;
 await saveExtras(slug,batch,next);
 await db().prepare("INSERT INTO batch_rules(slug,batch,closes_at) VALUES(?,?,?) ON CONFLICT(slug,batch) DO UPDATE SET closes_at=excluded.closes_at").bind(slug,batch,c).run();
 await audit(actor,"application window",slug+"/"+batch);
 return "saved";
}
