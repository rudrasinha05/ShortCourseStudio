import {db,enrolledSql,paymentMode} from "./enrollment";
import {normalizeAppFilters,refPattern,type AppFilters,type RecordRow} from "./form-workflows";
import {readLearningPreferences} from "./learning-preferences";

export const directoryPageSize=25;
type IdentityRow={id:string;name:string;email:string;college:string;created_at:string;form_answers:string;student_user_id:string|null};
type DirectoryRow=IdentityRow&{applications:number;enrollments:number;protectedCount:number;course_title_slugs:string};
export type HistoryRow=RecordRow&{student_user_id:string|null;payment_order_mode:string|null};
export type AppExceptionKind="wrong-mode"|"awaiting"|"refund-due"|"learning"|"support"|"all";
export const EXCEPTION_KINDS=["all","wrong-mode","awaiting","refund-due","learning","support"] as const;
export function normalizeExceptionKind(value:unknown):AppExceptionKind|""{
 return typeof value==="string"&&EXCEPTION_KINDS.includes(value as AppExceptionKind)?(value as AppExceptionKind):"";
}
export function contactDetails(raw:string){
 try{
  const details=JSON.parse(raw)?.details;
  const get=(value:unknown)=>typeof value==="string"?value.trim():"";
  return {phone:get(details?.phone),programme:get(details?.programme),year:get(details?.year)};
 }catch{return {phone:"",programme:"",year:""};}
}
const protectedExpr=(alias="")=>`(${alias}payment_state<>'unpaid' OR ${alias}payment_id IS NOT NULL OR ${alias}order_id IS NOT NULL OR ${alias}class_access<>0 OR ${alias}review_state='accepted' OR EXISTS(SELECT 1 FROM learning_records l WHERE l.application_id=${alias}id))`;
export async function listStudents({search,course,status,page}:{search:string;course:string;status:string;page:number}){
 const term=search.trim().toLowerCase();
 // Default view (no search, course or status filter): cut the page of people first, then count their applications.
 // The general query below has to look at every application to rank and count; this one reads one page.
 if(!term&&!course&&!status)return listStudentsPage(page);
 // The application email is the contact identity. A matching name is never used to merge applicants.
 // `matching` runs first and the ranking and counting only read the matching people (through the lower(trim(email)) index).
 const sql=`WITH matching AS (
  SELECT DISTINCT lower(trim(email)) AS contact FROM applications WHERE (?='' OR slug=?)
   AND (?='' OR instr(lower(id||' '||name||' '||email||' '||college||' '||
    CASE WHEN json_valid(form_answers) THEN COALESCE(json_extract(form_answers,'$.details.phone'),'') ELSE '' END),?)>0)
 ), ranked AS (
  SELECT id,name,email,college,created_at,form_answers,student_user_id,lower(trim(email)) AS contact,
   ROW_NUMBER() OVER (PARTITION BY lower(trim(email)) ORDER BY created_at DESC,id DESC) AS idx
  FROM applications WHERE lower(trim(email)) IN (SELECT contact FROM matching)
 ), groups AS (
  SELECT lower(trim(email)) AS contact,COUNT(*) AS applications,
   SUM(CASE WHEN ${enrolledSql()} THEN 1 ELSE 0 END) AS enrollments,
   SUM(CASE WHEN ${protectedExpr()} THEN 1 ELSE 0 END) AS protectedCount,
   GROUP_CONCAT(DISTINCT CASE WHEN ${enrolledSql()} THEN slug END) AS course_title_slugs
  FROM applications WHERE lower(trim(email)) IN (SELECT contact FROM matching) GROUP BY lower(trim(email))
 ), filtered AS (
  SELECT r.*,g.applications,g.enrollments,g.protectedCount,COALESCE(g.course_title_slugs,'') AS course_title_slugs
  FROM ranked r JOIN groups g ON g.contact=r.contact
  WHERE r.idx=1 AND (?='' OR (?='enrolled' AND g.enrollments>0) OR (?='not-enrolled' AND g.enrollments=0))
 )
 SELECT *,COUNT(*) OVER () AS total FROM filtered ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?`;
 const result=await db().prepare(sql).bind(course,course,term,term,status,status,status,directoryPageSize,(page-1)*directoryPageSize).all<DirectoryRow&{total:number}>();
 return {rows:result.results,total:result.results[0]?.total??0};
}

// The unfiltered directory: one row per person (their newest application), newest first. Same rows, order and counts as the general query.
async function listStudentsPage(page:number){
 const d=db();
 const [newest,count]=await Promise.all([
  d.prepare(`SELECT a.id,a.name,a.email,a.college,a.created_at,a.form_answers,a.student_user_id,lower(trim(a.email)) AS contact
   FROM applications a
   WHERE a.id=(SELECT b.id FROM applications b WHERE lower(trim(b.email))=lower(trim(a.email)) ORDER BY b.created_at DESC,b.id DESC LIMIT 1)
   ORDER BY a.created_at DESC,a.id DESC LIMIT ? OFFSET ?`).bind(directoryPageSize,(page-1)*directoryPageSize).all<IdentityRow&{contact:string}>(),
  d.prepare("SELECT COUNT(DISTINCT lower(trim(email))) AS n FROM applications").first<{n:number}>(),
 ]);
 const people=newest.results;
 if(!people.length)return {rows:[] as DirectoryRow[],total:count?.n??0};
 const marks=people.map(()=>"?").join(",");
 const groups=(await d.prepare(`SELECT lower(trim(email)) AS contact,COUNT(*) AS applications,
   SUM(CASE WHEN ${enrolledSql()} THEN 1 ELSE 0 END) AS enrollments,
   SUM(CASE WHEN ${protectedExpr()} THEN 1 ELSE 0 END) AS protectedCount,
   GROUP_CONCAT(DISTINCT CASE WHEN ${enrolledSql()} THEN slug END) AS course_title_slugs
  FROM applications WHERE lower(trim(email)) IN (${marks}) GROUP BY lower(trim(email))`).bind(...people.map(p=>p.contact)).all<{contact:string;applications:number;enrollments:number;protectedCount:number;course_title_slugs:string|null}>()).results;
 const byContact=new Map(groups.map(g=>[g.contact,g]));
 return {rows:people.map(p=>{const g=byContact.get(p.contact);return {...p,applications:g?.applications??0,enrollments:g?.enrollments??0,protectedCount:g?.protectedCount??0,course_title_slugs:g?.course_title_slugs??""};}) as DirectoryRow[],total:count?.n??0};
}

export async function getStudentHistory(reference:string){
 if(!refPattern.test(reference))return null;
 const d=db();
 const rows=(await d.prepare(`SELECT id,slug,batch,name,email,college,created_at,review_state,payment_state,payment_id,class_access,amount,form_answers,order_id,payment_order_mode,student_user_id
  FROM applications WHERE lower(trim(email))=(SELECT lower(trim(email)) FROM applications WHERE id=?)
  ORDER BY created_at DESC,id DESC`).bind(reference).all<HistoryRow>()).results;
 if(!rows.length)return null;
 const accountId=rows.find(r=>r.student_user_id)?.student_user_id;
 const stored=accountId?await d.prepare("SELECT preferences FROM student_learning_profiles WHERE user_id=?").bind(accountId).first<string>("preferences"):null;
 const preferences=readLearningPreferences(stored)??rows.map(r=>readLearningPreferences(r.form_answers,true)).find(p=>p!==null)??null;
 const contact=rows.map(r=>contactDetails(r.form_answers));
 return {
  student:rows[0],rows,preferences,
  phone:contact.find(d=>d.phone)?.phone??"",
  programme:contact[0].programme||contact.find(d=>d.programme)?.programme||"",
  year:contact[0].year||contact.find(d=>d.year)?.year||"",
 };
}

export async function listRegisteredStudentAccounts(page:number){
 const limit=15,offset=(Math.max(1,page)-1)*limit;
 const d=db();
 const [result,total]=await Promise.all([
  // The page of accounts is cut first, so the two per-person counts run for 15 rows, not for every account
  // (a SELECT-list subquery is evaluated before ORDER BY/LIMIT: with ~100,000 accounts that was ~100,000 scans of applications).
  d.prepare(`SELECT a.id,a.full_name,a.email,a.created_at,
   (SELECT COUNT(*) FROM applications p WHERE lower(trim(p.email))=lower(trim(a.email))) AS applications,
   (SELECT COUNT(*) FROM applications p WHERE lower(trim(p.email))=lower(trim(a.email)) AND ${protectedExpr("p.")}) AS protectedCount
   FROM (SELECT id,full_name,email,created_at FROM student_accounts ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?) a
   ORDER BY a.created_at DESC,a.id DESC`)
  .bind(limit,offset).all<{id:string;full_name:string;email:string;created_at:number;applications:number;protectedCount:number}>(),
  d.prepare("SELECT COUNT(*) AS total FROM student_accounts").first<{total:number}>(),
 ]);
 return {rows:result.results,total:total?.total??0,pageSize:limit};
}

export type ApplicationAttemptRow={day:number;correct:number;total:number;score_percent:number;submitted_at:number;status:string;violations:number};
export type ApplicationSupportRow={id:string;application_id:string;type:string;message:string;status:string;response:string;created_at:string;updated_at:string};
export type ApplicationAuditRow={id:number;actor:string;action:string;target:string;created_at:string;previous:string|null;next:string|null};

export async function getApplicationExtras(applicationId:string){
 if(!refPattern.test(applicationId))return {attempts:[],support:[],audit:[]};
 const d=db();
 const [attempts,support,audit]=await Promise.all([
  d.prepare("SELECT day,correct,total,score_percent,submitted_at,status,violations FROM assessment_attempts WHERE application_id=? ORDER BY day").bind(applicationId).all<ApplicationAttemptRow>(),
  d.prepare("SELECT id,application_id,type,message,status,response,created_at,updated_at FROM applicant_support WHERE application_id=? ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END,created_at DESC").bind(applicationId).all<ApplicationSupportRow>(),
  d.prepare("SELECT id,actor,action,target,created_at,previous,next FROM admin_audit WHERE target=? ORDER BY id DESC LIMIT 20").bind(applicationId).all<ApplicationAuditRow>(),
 ]);
 return {attempts:attempts.results,support:support.results,audit:audit.results};
}

export type ApplicationRowWithMode=RecordRow&{payment_order_mode:string|null};
export async function listExceptionApplications(kind:AppExceptionKind,slug="",page=1,filters:AppFilters={}){
 const f=normalizeAppFilters(filters);
 const q=f.q.toLowerCase(),reference=f.reference.toUpperCase(),applicant=f.applicant.toLowerCase(),college=f.college.toLowerCase();
 const {review,payment,batch}=f;
 const mode=paymentMode()??"";
 const wrongModeSql=`(payment_state='unpaid' AND order_id IS NOT NULL AND (payment_id IS NULL OR payment_id NOT LIKE 'offline:%') AND COALESCE(payment_order_mode,'')<>?)`;
 const awaitingSql=`(payment_state='unpaid' AND review_state<>'declined' AND order_id IS NOT NULL AND (payment_id IS NULL OR payment_id NOT LIKE 'offline:%'))`;
 const refundDueSql=`(review_state='declined' AND payment_state IN ('paid','test_paid'))`;
 const learningSql=`(EXISTS(SELECT 1 FROM assessment_attempts t WHERE t.application_id=applications.id AND (t.violations>0 OR t.status IN ('terminated','expired'))) OR EXISTS(SELECT 1 FROM learning_records l WHERE l.application_id=applications.id AND (l.result='not_passed' OR (l.result='passed' AND l.certificate_id IS NULL))))`;
 const supportSql=`EXISTS(SELECT 1 FROM applicant_support s WHERE s.application_id=applications.id AND s.status='open')`;
 const condition=kind==="wrong-mode"?wrongModeSql:kind==="awaiting"?awaitingSql:kind==="refund-due"?refundDueSql:kind==="learning"?learningSql:kind==="support"?supportSql:`(${wrongModeSql} OR ${awaitingSql} OR ${refundDueSql} OR ${learningSql} OR ${supportSql})`;
 const needsMode=kind==="wrong-mode"||kind==="all";
 const result=await db().prepare(`SELECT id,slug,batch,name,email,college,created_at,review_state,payment_state,payment_id,class_access,amount,form_answers,order_id,payment_order_mode
  FROM applications
  WHERE ${condition}
   AND (?='' OR slug=?)
   AND (?='' OR instr(lower(id||' '||name||' '||email||' '||college),?)>0)
   AND (?='' OR instr(upper(id),?)>0)
   AND (?='' OR instr(lower(name),?)>0 OR instr(lower(email),?)>0)
   AND (?='' OR instr(lower(college),?)>0)
   AND (?='' OR (?='pending' AND review_state IN ('submitted','under_review')) OR review_state=?)
   AND (?='' OR payment_state=?) AND (?='' OR lower(batch)=?)
  ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET ?`)
 .bind(...(needsMode?[mode]:[]),slug,slug,q,q,reference,reference,applicant,applicant,applicant,college,college,review,review,review,payment,payment,batch,batch,(page-1)*50).all<ApplicationRowWithMode>();
 return {rows:result.results.slice(0,50),next:result.results.length>50};
}

export async function applicationFlagsFor(ids:string[]){
 const map=new Map<string,{paymentOrderMode:string|null;openSupport:number;learningAlerts:number}>();
 if(!ids.length)return map;
 const placeholders=ids.map(()=>"?").join(",");
 const d=db();
 const [modes,supports,attempts,learning]=await Promise.all([
  d.prepare(`SELECT id,payment_order_mode FROM applications WHERE id IN (${placeholders})`).bind(...ids).all<{id:string;payment_order_mode:string|null}>(),
  d.prepare(`SELECT application_id,COUNT(*) AS n FROM applicant_support WHERE status='open' AND application_id IN (${placeholders}) GROUP BY application_id`).bind(...ids).all<{application_id:string;n:number}>(),
  d.prepare(`SELECT application_id,COUNT(*) AS n FROM assessment_attempts WHERE (violations>0 OR status IN ('terminated','expired')) AND application_id IN (${placeholders}) GROUP BY application_id`).bind(...ids).all<{application_id:string;n:number}>(),
  d.prepare(`SELECT application_id,result,certificate_id FROM learning_records WHERE application_id IN (${placeholders})`).bind(...ids).all<{application_id:string;result:string;certificate_id:string|null}>(),
 ]);
 for(const id of ids)map.set(id,{paymentOrderMode:null,openSupport:0,learningAlerts:0});
 for(const m of modes.results){const e=map.get(m.id);if(e)e.paymentOrderMode=m.payment_order_mode;}
 for(const s of supports.results){const e=map.get(s.application_id);if(e)e.openSupport=s.n;}
 for(const a of attempts.results){const e=map.get(a.application_id);if(e)e.learningAlerts+=a.n;}
 for(const l of learning.results){const e=map.get(l.application_id);if(e&&(l.result==="not_passed"||(l.result==="passed"&&!l.certificate_id)))e.learningAlerts+=1;}
 return map;
}
