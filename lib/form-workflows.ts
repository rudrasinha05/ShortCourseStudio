import {notify} from "./student-notifications";
import {formFields,getBatchRules} from "./admin-controls";
import {batchGate} from "./batch-gate";
import {canOpenApplications} from "./course-approval";
import {batchLocked,checkLatePass,consumeLatePass,latePassSeat} from "./batch-extras";
import {PAISE,registrationSlug} from "./courses";
import {applicationCountSql,applicationSchema,createRef,db,digest,editSchema,lookup,newToken} from "./enrollment";
import {flagEnabled} from "./feature-flags";
import {sendTransactional,applicationReceivedEmail,applicationDecisionEmail} from "./transactional-email";
import {whatsappNoticeForApplication} from "./whatsapp-notify";

export const REVIEW_STATES=["submitted","under_review","accepted","declined"] as const;
export const reviewLabels:Record<string,string>={submitted:"Submitted",under_review:"Under review",accepted:"Accepted",declined:"Declined"};
export type RecordRow={id:string;slug:string;batch:string;name:string;email:string;college:string;created_at:string;review_state:string;payment_state:string;payment_id:string|null;class_access:number;amount:number;form_answers:string;order_id:string|null};
export const accessCookie="scs_application";
export const refPattern=/^SCS-[A-F0-9]{20}$/;
export const codePattern=/^[a-f0-9]{64}$/;

export async function createApplication(input:unknown,owner:{id:string;email:string}) {
 const p=applicationSchema.safeParse(input);
 if(!p.success)return {error:"invalid" as const,status:400};
 const a={...p.data,slug:registrationSlug(p.data.slug)};
 // A matching email links the student dashboard. The authenticated submitter can also finish checkout.
 const studentUserId=owner.email===a.email?owner.id:null;
 const c=await lookup(a.slug);
 const latePass=!!(a.late&&c&&await checkLatePass(a.slug,c.batch,a.late,a.email));
 const seatPass=latePass&&!!a.late&&!!c&&await latePassSeat(a.slug,c.batch,a.late,a.email);
 {const gate=batchGate(c,"apply",a.batch,{latePass,seatPass});if(!gate.ok)return {error:gate.code==="paused"?"paused" as const:gate.code==="closed"?"closed" as const:"not-open" as const,status:409};}
 if(!c)return {error:"not-open" as const,status:409};
 // Independent (non-STEP) courses accept applications only while their approval gate passes. STEP is always allowed.
 if(!(await canOpenApplications(a.slug)).ok)return {error:"not-approved" as const,status:409};
 const rules=await getBatchRules(a.slug,c.batch);
 const fields=formFields(rules);
 if((fields.length||p.data.formVersion!==undefined)&&(p.data.formVersion??-1)!==rules.form_version)return {error:"form-changed" as const,status:409};
 const answers=fields.map(f=>({label:f.label,value:(p.data.answers?.[f.key]??"").trim()}));
 if(answers.some((answer,i)=>fields[i].required&&!answer.value))return {error:"invalid" as const,status:400};
 const id=createRef(),token=newToken(),needsInstructor=c.needsInstructor?1:0,now=new Date().toISOString();
 const seatHold=await flagEnabled(db(),"seat_hold");
 const r=await db().prepare("INSERT INTO applications (id,token_hash,slug,batch,name,email,college,created_at,amount,student_user_id,submitted_by_user_id,form_answers,privacy_version) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE COALESCE((SELECT form_version FROM batch_rules WHERE slug=? AND batch=?),0)=? AND COALESCE((SELECT fee_paise FROM batch_rules WHERE slug=? AND batch=?),?)=? AND NOT EXISTS (SELECT 1 FROM site_controls WHERE id=1 AND intake_paused=1) AND NOT EXISTS (SELECT 1 FROM course_catalogue WHERE slug=? AND visibility<>'published') AND NOT EXISTS (SELECT 1 FROM batch_rules r WHERE r.slug=? AND r.batch=? AND ((r.closes_at<>'' AND r.closes_at<=?"+(latePass?" AND 0=1":"")+") OR (r.application_limit>0"+(seatPass?" AND 0=1":"")+" AND "+applicationCountSql("r",seatHold)+">=r.application_limit))) AND EXISTS (SELECT 1 FROM course_settings WHERE slug=? AND batch=? AND status='open' AND trim(schedule)<>'' AND trim(mode)<>'' AND (?=0 OR EXISTS (SELECT 1 FROM course_banners AS banner WHERE banner.slug=course_settings.slug AND banner.batch=course_settings.batch AND trim(banner.faculty)<>''))) ON CONFLICT(slug,batch,email) DO NOTHING").bind(id,await digest(token),a.slug,c.batch,a.name,a.email,a.college,now,rules.fee_paise??PAISE,studentUserId,owner.id,JSON.stringify({version:rules.form_version,answers,...(p.data.details?{details:p.data.details}:{})}),p.data.privacyVersion??null,a.slug,c.batch,rules.form_version,a.slug,c.batch,PAISE,rules.fee_paise??PAISE,a.slug,a.slug,c.batch,now,a.slug,c.batch,needsInstructor).run();
 if(!r.meta.changes){const current=await lookup(a.slug);if(current?.intakePaused)return {error:"paused" as const,status:409};if(!batchGate(current,"apply",undefined,{latePass,seatPass}).ok||current?.batch!==c.batch)return {error:current?.status==="closed"?"closed" as const:"not-open" as const,status:409};const latest=await getBatchRules(a.slug,c.batch);if(latest.form_version!==rules.form_version||latest.fee_paise!==rules.fee_paise)return {error:"form-changed" as const,status:409};return {error:"duplicate" as const,status:409};}
 if(latePass&&a.late)await consumeLatePass(a.slug,c.batch,a.late,id);
 const waived=false; // College ID fee waivers were retired: every student follows the same fee and review path.
 {const due=!waived&&!!await db().prepare("SELECT 1 AS ok FROM applications WHERE id=? AND amount>0 AND payment_state='unpaid'").bind(id).first();const m=applicationReceivedEmail({name:a.name,course:c.title,ref:id,paymentDue:due});await sendTransactional(a.email,m.subject,m.text);await whatsappNoticeForApplication(id,"APPLICATION_RECEIVED",n=>[n,c.title,id]);}
 return {id,token,status:201,waived};
}

export async function saveCourse(slug:string,input:unknown,expectedBatch?:string){
 const p=editSchema.safeParse(input);
 if(!p.success)return "invalid";
 const course=await lookup(slug);
 if(!course)return "invalid";
 const a=p.data;
 if(expectedBatch&&course.batch!==expectedBatch)return "course-batch-stale";
 if(await batchLocked(slug,course.batch))return "batch-locked";
 if(a.status==="open"&&course.visibility!=="published")return "invalid";
 if(a.status==="open"&&registrationSlug(slug)!==slug)return "parent-course";
 if(a.status==="open"&&course.status!=="open"&&!(await canOpenApplications(slug)).ok)return "invalid";
 const result=await db().prepare("INSERT INTO course_settings (slug,title,blurb,outcome,days,schedule,mode,batch,status) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET title=excluded.title,blurb=excluded.blurb,outcome=excluded.outcome,days=excluded.days,schedule=excluded.schedule,mode=excluded.mode,batch=excluded.batch,status=excluded.status WHERE ?='' OR course_settings.batch=?").bind(slug,a.title,a.blurb,a.outcome,JSON.stringify(a.days),a.schedule,a.mode,a.batch,a.status,expectedBatch??"",expectedBatch??"").run();
 return result.meta.changes?null:"course-batch-stale";
}

export const paymentLabels = {unpaid:"Unpaid",paid:"Paid",test_paid:"Test paid",waived:"Fee waived",refunded:"Refunded"} as const;
export type AppFilters={q?:string;reference?:string;applicant?:string;college?:string;review?:string;payment?:string;batch?:string};

export function normalizeAppFilters(input:AppFilters) {
 const field=(value:unknown, length:number)=>typeof value==="string"?value.trim().slice(0,length):"";
 const review=field(input.review,30),payment=field(input.payment,30),batch=field(input.batch,30).toLowerCase();
 return {
  q:field(input.q,120),reference:field(input.reference,30),applicant:field(input.applicant,160),college:field(input.college,140),
  review:review==="pending"||REVIEW_STATES.some(state=>state===review)?review:"",
  payment:Object.hasOwn(paymentLabels,payment)?payment:"",
  batch:/^[a-z0-9-]{1,30}$/.test(batch)?batch:"",
 };
}

export async function listApplications(slug="",page=1,filters:AppFilters={}) {
 const f=normalizeAppFilters(filters);
 const q=f.q.toLowerCase(),reference=f.reference.toUpperCase(),applicant=f.applicant.toLowerCase(),college=f.college.toLowerCase();
 const {review,payment,batch}=f;
 const result=await db().prepare(`SELECT id,slug,batch,name,email,college,created_at,review_state,payment_state,payment_id,class_access,amount,form_answers,order_id
  FROM applications
  WHERE (?='' OR slug=?)
   AND (?='' OR instr(lower(id||' '||name||' '||email||' '||college),?)>0)
   AND (?='' OR instr(upper(id),?)>0)
   AND (?='' OR instr(lower(name),?)>0 OR instr(lower(email),?)>0)
   AND (?='' OR instr(lower(college),?)>0)
   AND (?='' OR (?='pending' AND review_state IN ('submitted','under_review')) OR review_state=?)
   AND (?='' OR payment_state=?) AND (?='' OR lower(batch)=?)
  ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET ?`)
 .bind(slug,slug,q,q,reference,reference,applicant,applicant,applicant,college,college,review,review,review,payment,payment,batch,batch,(page-1)*50).all<RecordRow>();
 return {rows:result.results.slice(0,50),next:result.results.length>50};
}

export async function updateReview(id:string,status:string){
 if(!refPattern.test(id)||!REVIEW_STATES.some(x=>x===status))return false;
 const r=await db().prepare("UPDATE applications SET review_state=?,class_access=CASE WHEN ?='accepted' THEN class_access ELSE 0 END WHERE id=?").bind(status,status,id).run();
 if(r.meta.changes===1&&(status==="accepted"||status==="declined")){
  const a=await db().prepare("SELECT student_user_id,name,email,slug FROM applications WHERE id=?").bind(id).first<{student_user_id:string|null;name:string;email:string;slug:string}>();
  if(a){const c=await lookup(a.slug).catch(()=>null);const m=applicationDecisionEmail({name:a.name,course:c?.title??a.slug,ref:id,accepted:status==="accepted"});await sendTransactional(a.email,m.subject,m.text);if(status==="accepted")await whatsappNoticeForApplication(id,"APPLICATION_ACCEPTED",n=>[n,c?.title??a.slug]);else await whatsappNoticeForApplication(id,"APPLICATION_STATUS",n=>[n,c?.title??a.slug,"Not accepted"]);}
  if(a?.student_user_id?.startsWith("student:"))await notify(a.student_user_id.slice(8),"application","Application "+status,status==="accepted"?"Your application was accepted. Check your applications for payment and class access.":"Your application was not accepted this time.","/student?view=applications");
 }
 return r.meta.changes===1;
}

const columns=["id","slug","batch","name","email","college","created_at","review_state","payment_state","payment_id"] as const;
export function csvCell(value:unknown){
 let s=String(value??"");
 if(/^\s*[=+\-@]/.test(s)||/^[\r\t\n]/.test(s))s="'"+s;
 return '"'+s.replace(/"/g,'""')+'"';
}
export function csv(rows:RecordRow[]){return rows.map(row=>columns.map(k=>csvCell(row[k])).join(",")).join("\r\n");}
export const csvHeader=columns.join(",");
