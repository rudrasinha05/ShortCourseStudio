import {existingTeachingDetails,readTeachingDetails,teachingDetailsPrefix} from "./course-teaching-details";
import {applyCourseCopy} from "./course-copy";
import {STUDENT_PRIVACY_VERSION} from "./student-privacy";
import {portalRoleHeader,studentContactHeader} from "./portal-session";
import { env } from "cloudflare:workers";
import { cDayNumber, CRASH_SLUG, CRASH_TITLE, PAISE, type Course, type Day } from "./courses";
import { z } from "zod";
import {learningPreferencesSchema} from "./learning-preferences";
import {flagEnabled} from "./feature-flags";
import {courseProgramLinks,courseSubjectLinks,DEFAULT_PROGRAM} from "./programs";
import {sendTransactional,paymentReceiptEmail} from "./transactional-email";
import {whatsappNoticeForApplication} from "./whatsapp-notify";
export const cfg=env as Cloudflare.Env;
export const validStatus=z.enum(["soon","open","closed"]);
const day=z.tuple([z.string().trim().min(2).max(140),z.string().trim().min(2).max(320)]);
export const editSchema=z.object({title:z.string().trim().min(3).max(100),blurb:z.string().trim().min(4).max(450),outcome:z.string().trim().min(4).max(300),days:z.array(day).min(1).max(60),schedule:z.string().trim().max(150),mode:z.string().trim().max(100),batch:z.string().trim().regex(/^[a-z0-9][a-z0-9-]{0,29}$/),status:validStatus});
export const applicationDetailsSchema=z.object({
 phone:z.string().trim().max(24).refine(v=>!v||/^[+0-9 ()-]+$/.test(v)&&v.replace(/\D/g,"").length>=7&&v.replace(/\D/g,"").length<=15).default(""),
 programme:z.string().trim().min(2).max(100),
 year:z.enum(["1","2","3","4","5+","graduate","other"]),
 preferences:learningPreferencesSchema.optional(),
 whatsappReminders:z.boolean().optional(),
}).refine(data=>!data.whatsappReminders||!!data.phone&&/^(?:\+[1-9]\d{6,14}|[6-9]\d{9})$/.test(data.phone.replace(/[ ()-]/g,"")),{path:["phone"]});
export const applicationSchema=z.object({slug:z.string().max(90),name:z.string().trim().min(2).max(100),email:z.string().trim().email().max(160).transform(x=>x.toLowerCase()),college:z.string().trim().min(2).max(140),consent:z.literal(true),privacyVersion:z.literal(STUDENT_PRIVACY_VERSION).optional(),details:applicationDetailsSchema.optional(),batch:z.string().regex(/^[a-z0-9][a-z0-9-]{0,29}$/).optional(),late:z.string().regex(/^[a-f0-9]{64}$/).optional(),formVersion:z.number().int().min(0).optional(),answers:z.record(z.string().regex(/^field[1-5]$/),z.string().max(500)).optional()});
export const applicationsStatus = (status:string) => status==="paused"?"Applications paused":status==="open"?"Applications open":status==="closed"?"Applications closed":"Announcement soon";
import {applicationsOpen,canApply} from "./batch-gate";
import {autoOpens,batchExtrasKey,BATCH_EXTRAS_PREFIX,parseExtras} from "./batch-phase";
export {applicationsOpen,canApply};
export const intakeStatus=(course:{status:string;intakePaused?:boolean;intakeConstraint?:string|null})=>course.status==="open"?(course.intakePaused?"paused":course.intakeConstraint?"closed":"open"):course.status;
export const enrollmentUnavailable=(status:string|undefined)=>status==="paused"?"New applications are temporarily paused.":status==="closed"
 ?"This batch is no longer accepting applications."
 :"Applications open once the batch is announced.";
type Overrides = {slug:string;title:string|null;blurb:string|null;outcome:string|null;days:string|null;schedule:string;mode:string;batch:string;status:string};
export type Application={id:string;token_hash:string;slug:string;batch:string;name:string;email:string;college:string;created_at:string;amount:number;order_id:string|null;payment_order_mode:string|null;payment_id:string|null;payment_state:string;review_state:string;class_access:number};
export function db(){if(!cfg.DB)throw new Error("Missing data binding");return cfg.DB}
// Server settings are often pasted with a stray space or newline, which makes Razorpay reject Basic Auth.
export const razorpay=()=>({keyId:cfg.RAZORPAY_KEY_ID?.trim()??"",keySecret:cfg.RAZORPAY_KEY_SECRET?.trim()??"",webhookSecret:cfg.RAZORPAY_WEBHOOK_SECRET?.trim()??""});
export function paymentMode():"test"|"live"|null{const m=cfg.PAYMENTS_MODE?.trim(),k=razorpay();return (m==="test"||m==="live")&&k.keyId.startsWith("rzp_"+m+"_")&&k.keySecret&&k.webhookSecret?m:null}
// Payment states that count as a verified fee. Test captures count only while the site runs in test mode,
// so switching to live never turns a test transaction into real access.
export const paidStates=():string[]=>paymentMode()==="test"?["paid","test_paid"]:["paid"];
export const isPaidState=(state:string)=>paidStates().includes(state);
// SQL list of the same states; the values are fixed literals, never user input.
export const paidStatesSql=()=>paidStates().map(s=>"'"+s+"'").join(",");
// SQL condition for an enrolled application. The C course also needs a verified fee, and a test
// capture never counts outside test mode, for any course.
export const enrolledSql=(alias="")=>`${alias}review_state='accepted' AND ${alias}class_access=1 AND (${alias}slug<>'${CRASH_SLUG}' OR ${alias}payment_state IN (${paidStatesSql()},'waived'))`+(paymentMode()==="test"?"":` AND ${alias}payment_state<>'test_paid'`);
// Seats taken in a batch while the seat_hold flag is ON: verified payments, fee waivers and live seat holds.
// Abandoned unpaid applications do not take a seat. `alias` names the batch_rules row in the outer query.
export function heldSeatCountSql(alias="r",excludeParam=false){
 return `(SELECT COUNT(*) FROM applications a WHERE a.slug=${alias}.slug AND a.batch=${alias}.batch AND a.review_state<>'declined'`
  +(excludeParam?" AND a.id<>?":"")
  +` AND (a.payment_state IN (${paidStatesSql()},'waived') OR EXISTS (SELECT 1 FROM seat_holds h WHERE h.application_id=a.id AND (h.status IN ('bank_pending','converted') OR (h.status='active' AND h.expires_at>CAST(strftime('%s','now') AS INTEGER)*1000)))))`;
}
// application_limit counting. Flag OFF (today): every application that is not declined, paid or not.
export const applicationCountSql=(alias="r",seatHold=false)=>seatHold?heldSeatCountSql(alias):`(SELECT COUNT(*) FROM applications a WHERE a.slug=${alias}.slug AND a.batch=${alias}.batch AND a.review_state<>'declined')`;
export async function getSiteControls(){
 return cfg.DB?(await db().prepare("SELECT intake_paused,announcement FROM site_controls WHERE id=1").first<{intake_paused:number;announcement:string}>()??{intake_paused:0,announcement:""}):{intake_paused:0,announcement:""};
}
export async function getCourses(){
 let intakePaused=false, uploaded:Course[]=[], rows:Overrides[]=[], catalogue:{slug:string;visibility:string;definition:string|null}[]=[], limits:{slug:string;batch:string;application_limit:number;closes_at:string;applications:number;fee_paise:number|null}[]=[], faculty:{slug:string;batch:string;faculty:string}[]=[];
 type PublicFaculty={id:string;name:string;qualification:string;department:string;designation:string};
 const previousFaculty=new Map<string,PublicFaculty>();
 let assignments:{slug:string;batch:string;profile:PublicFaculty}[]=[],details=new Map<string,string>();
 if(cfg.DB){
  const seatHold=await flagEnabled(db(),"seat_hold");
   const [settings,banners,proposals,controls,catalogueRows,limitRows,assignedRows,detailRows,extrasRows]=await db().batch([
   db().prepare("SELECT * FROM course_settings"),
   db().prepare("SELECT slug,batch,faculty FROM course_banners WHERE faculty<>''"),
   db().prepare("SELECT p.id,p.title,p.track,p.format,p.summary,p.outcome,p.level,p.tools,p.days,f.name AS instructor,f.id AS faculty_id,f.qualification,f.department,f.designation,f.active AS faculty_active FROM faculty_proposals p JOIN faculty_profiles f ON p.faculty_id=f.id WHERE p.status='approved' ORDER BY p.created_at"),
   db().prepare("SELECT intake_paused FROM site_controls WHERE id=1"),
   db().prepare("SELECT * FROM course_catalogue"),
   // Seats used are only read for a batch that has a seat limit (below, `applications` matters only when application_limit is set),
   // so batches without a limit no longer cost an applications count on every page that lists courses.
   db().prepare("SELECT r.slug,r.batch,r.application_limit,r.closes_at,r.fee_paise,CASE WHEN r.application_limit>0 THEN "+applicationCountSql("r",seatHold)+" ELSE 0 END AS applications FROM batch_rules r"),
   db().prepare("SELECT a.slug,a.batch,f.id,f.name,f.qualification,f.department,f.designation FROM faculty_assignments a JOIN faculty_profiles f ON f.id=a.faculty_id WHERE f.active=1"),
   db().prepare("SELECT key,value FROM admin_settings WHERE key LIKE ?").bind(teachingDetailsPrefix+"%"),
   db().prepare("SELECT key,value FROM admin_settings WHERE key LIKE ?").bind(BATCH_EXTRAS_PREFIX+"%"),
  ]);
  assignments=(assignedRows.results as (PublicFaculty&{slug:string;batch:string})[]).map(({slug,batch,...profile})=>({slug,batch,profile}));
  details=new Map((detailRows.results as {key:string;value:string}[]).map(row=>[row.key,row.value]));
  rows=settings.results as Overrides[]; catalogue=catalogueRows.results as typeof catalogue; limits=limitRows.results as typeof limits;
  // Admission opens by itself at the saved opening time. The saved status is updated so every check agrees.
  {
   const extras=new Map((extrasRows.results as {key:string;value:string}[]).map(r=>[r.key,r.value])),nowMs=Date.now(),opened:Overrides[]=[];
   for(const r of rows)if(r.status==="soon"&&(catalogue.find(x=>x.slug===r.slug)?.visibility??"published")==="published"&&autoOpens(r.status,parseExtras(extras.get(batchExtrasKey(r.slug,r.batch))),nowMs))opened.push(r);
   if(opened.length){
    // Independent courses only open by the clock while their approval gate passes (STEP always passes).
    const {canOpenApplications}=await import("./course-approval");
    for(let i=opened.length-1;i>=0;i--)if(!(await canOpenApplications(opened[i].slug)).ok)opened.splice(i,1);
   }
   if(opened.length){
    await db().batch(opened.map(r=>db().prepare("UPDATE course_settings SET status='open' WHERE slug=? AND batch=? AND status='soon'").bind(r.slug,r.batch)));
    for(const r of opened)r.status="open";
   }
  }
  // Lazy batch steps (close at start, auto-complete, confirmed notice, waitlist roll). Throttled inside.
  await import("./batch-tick").then(m=>m.runBatchTick()).catch(()=>null);
  intakePaused=!!(controls.results[0] as {intake_paused:number}|undefined)?.intake_paused;
  faculty=banners.results as typeof faculty;
  uploaded=(proposals.results as {id:string;title:string;track:Course["track"];format:string;summary:string;outcome:string;level:string;tools:string;days:string;instructor:string;faculty_id:string;qualification:string;department:string;designation:string;faculty_active:number}[]).map(p=>{
   const slug="faculty-"+p.id;
   if(p.faculty_active)previousFaculty.set(slug,{id:p.faculty_id,name:p.instructor,qualification:p.qualification,department:p.department,designation:p.designation});
   return {
   slug,title:p.title,track:p.track,blurb:p.summary,outcome:p.outcome,level:p.level,tools:p.tools,days:JSON.parse(p.days) as Day[],instructor:p.instructor,...(p.format==="exclusive"?{exclusive:true as const}:{}),
  };});
 }
 const custom=catalogue.flatMap(r=>r.definition?[JSON.parse(r.definition) as Course]:[]);
 const now=new Date().toISOString();
 const [programLinks,subjectLinks]=await Promise.all([courseProgramLinks(),courseSubjectLinks()]);
 return [...uploaded,...custom].map(course=>{
  const o=rows.find(x=>x.slug===course.slug);
  const batch=o?.batch||"batch-1";
  const assignedFaculty=assignments.find(x=>x.slug===course.slug&&x.batch===batch)?.profile??previousFaculty.get(course.slug);
  const teachingDetails=readTeachingDetails(details.get(teachingDetailsPrefix+course.slug))??existingTeachingDetails[course.slug];
  const facultyProfile=assignedFaculty&&teachingDetails?.facultyId===assignedFaculty.id&&teachingDetails.qualification?
   {...assignedFaculty,qualification:teachingDetails.qualification}:assignedFaculty;
  const instructor=facultyProfile?.name||faculty.find(x=>x.slug===course.slug&&x.batch===(course.slug===CRASH_SLUG?"launch":batch))?.faculty.trim()||course.instructor;
  const savedStatus=validStatus.safeParse(o?.status).data??"soon";
  const status=savedStatus==="open"&&!applicationsOpen({status:savedStatus,schedule:o?.schedule??"",mode:o?.mode??""})?"soon":savedStatus;
  const rules=limits.find(r=>r.slug===course.slug&&r.batch===batch);
  const constraint=rules?.closes_at&&rules.closes_at<=now?"deadline":rules?.application_limit&&rules.applications>=rules.application_limit?"full":null;
  // Older saved batches may still use the original display title. Keep other custom titles.
  const title=course.slug===CRASH_SLUG&&o?.title?.trim().toLowerCase()==="c by horesh sir"?CRASH_TITLE:o?.title??course.title;
  const visibility=catalogue.find(x=>x.slug===course.slug)?.visibility??"published";
  return applyCourseCopy({...course,program:programLinks.get(course.slug)||course.program||DEFAULT_PROGRAM,track:(subjectLinks.get(course.slug) as Course["track"]|undefined)??course.track,instructor,facultyProfile,teachingDetails,intakePaused,visibility,intakeConstraint:constraint,feePaise:rules?.fee_paise??PAISE,needsInstructor:!!course.exclusive&&!course.instructor,title,blurb:o?.blurb??course.blurb,outcome:o?.outcome??course.outcome,days:o?.days?JSON.parse(o.days) as Day[]:course.days,schedule:o?.schedule||"",mode:o?.mode||"",batch,status},o?.blurb);
 });
}
export function publicCatalogue<T extends {slug:string;visibility?:string}>(courses:T[]){const bySlug=new Map(courses.map(c=>[c.slug,c]));return courses.filter(c=>c.visibility!=="draft"&&c.visibility!=="archived"&&c.visibility!=="deleted"&&(!cDayNumber(c.slug)||bySlug.get(CRASH_SLUG)?.visibility==="published"));}
export const lookup=async(slug:string)=>(await getCourses()).find(c=>c.slug===slug);
const encoder=new TextEncoder();
const hex=(bytes:ArrayBuffer)=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,"0")).join("");
export const digest=async(s:string)=>hex(await crypto.subtle.digest("SHA-256",encoder.encode(s)));
export async function signature(secret:string,body:string){
 const key=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 return hex(await crypto.subtle.sign("HMAC",key,encoder.encode(body)));
}
export function secureEqual(a:string,b:string){
 if(a.length!==b.length)return false;
 let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;
}
export const isAdminIdentity=(headers: Pick<Headers,"get">)=>!!(!headers.get(studentContactHeader)&&headers.get("oai-authenticated-user-id")&&cfg.SITE_ADMIN_EMAIL&&headers.get("oai-authenticated-user-email")?.toLowerCase()===cfg.SITE_ADMIN_EMAIL.toLowerCase());
export const isPortalAdmin=(h:Pick<Headers,"get">)=>!!(h.get(portalRoleHeader)==="admin"&&!h.get(studentContactHeader)&&h.get("oai-authenticated-user-id")&&h.get("oai-authenticated-user-email"));
export const authorizedAdmin=async(req:Request)=>{
 if(isPortalAdmin(req.headers))return true;
 const auth=req.headers.get("authorization")??"";
 return !!cfg.ADMIN_PASSWORD && cfg.ADMIN_PASSWORD.length>=16 && auth.startsWith("Bearer ") && secureEqual(await digest(auth.slice(7)),await digest(cfg.ADMIN_PASSWORD));
};
export const newToken=()=>hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
export async function getApplication(id:string,token:string){
 if(!/^SCS-[A-F0-9]{20}$/.test(id)||!/^[a-f0-9]{64}$/.test(token))return null;
 const row=await db().prepare("SELECT * FROM applications WHERE id = ?").bind(id).first<Application>();
 return row&&secureEqual(row.token_hash,await digest(token))?row:null;
}
export async function getOwnedApplication(id:string,userId:string){
 if(!/^SCS-[A-F0-9]{20}$/.test(id)||!userId)return null;
 return db().prepare("SELECT * FROM applications WHERE id=? AND (student_user_id=? OR (student_user_id IS NULL AND submitted_by_user_id=?))").bind(id,userId,userId).first<Application>();
}
// Pre-applications made when the C course was free have a zero amount; they owe the current full-course fee.
export const paymentAmount=(row:Pick<Application,"amount"|"slug"> & {payment_state?:string})=>row.payment_state==="waived"?0:row.amount===0&&row.slug===CRASH_SLUG?PAISE:row.amount;
export const createRef=()=>"SCS-"+crypto.randomUUID().replace(/-/g,"").slice(0,20).toUpperCase();
export async function gateway<T={id:string;order_id?:string;amount:number;currency:string;status:string}>(path:string,body?:Record<string,unknown>){
 const resp=await fetch("https://api.razorpay.com/v1/"+path,{method:body?"POST":"GET",redirect:"manual",headers:{Authorization:"Basic "+btoa(razorpay().keyId+":"+razorpay().keySecret),"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(8000)});
 if(!resp.ok)throw new Error("Gateway temporarily unavailable");
 return await resp.json() as T;
}
export async function markPaid(row:Application,paymentId:string){
 const mode=paymentMode();
 if(!mode||!row.order_id||row.payment_order_mode!==mode||!Number.isSafeInteger(row.amount)||row.amount<=0)return false;
 const next=mode==="test"?"test_paid":"paid";
 // A verified capture enrolls the student in every course, in test and live mode, unless the
 // application was declined. Only the first capture grants access, so repeated callbacks
 // cannot undo a later administrator revocation.
 const enroll=1;
 // Only the one statement that moves unpaid -> paid may enroll and notify. A repeated webhook, verify or reconcile
 // for the same payment (or one that lost a race) is a no-op that still reports success, and sends nothing again.
 const result=await db().prepare("UPDATE applications SET review_state=CASE WHEN ?=1 AND payment_state='unpaid' AND review_state<>'declined' THEN 'accepted' ELSE review_state END, class_access=CASE WHEN ?=1 AND payment_state='unpaid' AND review_state<>'declined' THEN 1 ELSE class_access END, payment_id=?, payment_state=? WHERE id=? AND order_id=? AND amount=? AND payment_order_mode=? AND payment_state='unpaid' AND payment_id IS NULL").bind(enroll,enroll,paymentId,next,row.id,row.order_id,row.amount,mode).run();
 if(result.meta.changes!==1){
  const same=await db().prepare("SELECT 1 AS ok FROM applications WHERE id=? AND order_id=? AND amount=? AND payment_order_mode=? AND payment_state=? AND payment_id=?").bind(row.id,row.order_id,row.amount,mode,next,paymentId).first();
  return !!same;
 }
 if(next==="paid"){const c=await lookup(row.slug).catch(()=>null);
  const m=paymentReceiptEmail({name:row.name,course:c?.title??row.slug,ref:row.id,paymentId,amountPaise:row.amount});await sendTransactional(row.email,m.subject,m.text);if(c)await import("./class-calendar-mail").then(x=>x.mailClassCalendarToStudent(c,row.email,row.name)).catch(()=>null);await whatsappNoticeForApplication(row.id,"PAYMENT_RECEIVED",n=>[n,String(row.amount/100),c?.title??row.slug,row.id]);}
 return result.meta.changes===1;
}
// A full refund processed in Razorpay ends the paid enrollment. Partial refunds are only logged.
export async function markRefunded(row:Application,paymentId:string){
 if(row.payment_id!==paymentId||(row.payment_state!=="paid"&&row.payment_state!=="test_paid"))return false;
 const result=await db().prepare("UPDATE applications SET payment_state='refunded',class_access=0 WHERE id=? AND payment_id=? AND payment_state IN ('paid','test_paid')").bind(row.id,paymentId).run();
 return result.meta.changes===1;
}

// True for the course's current batch and for any batch created from applicants (running or completed).
export async function batchIsLive(slug:string,batch:string){
 const c=await lookup(slug);
 if(c&&c.batch===batch)return true;
 return !!await db().prepare("SELECT 1 AS ok FROM batch_archive WHERE slug=? AND batch=? AND status IN ('running','completed')").bind(slug,batch).first();
}
