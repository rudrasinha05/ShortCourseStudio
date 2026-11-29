import {z} from "zod";
import {cfg,db,getCourses} from "./enrollment";
import {TRACKS,cDayNumber,CRASH_SLUG} from "./courses";
import {codePattern,refPattern} from "./form-workflows";
import {getApplication} from "./enrollment";

export type Identity={id:string;email:string};
export function requestIdentity(h:Pick<Headers,"get">):Identity|null{
 const id=h.get("oai-authenticated-user-id"),email=h.get("oai-authenticated-user-email")?.trim().toLowerCase();
 return id&&email?{id,email}:null;
}

export type Faculty={id:string;email:string;name:string;department:string;designation:string;qualification:string;bio:string;active:number};
export type Proposal={id:string;faculty_id:string;title:string;track:string;format:string;summary:string;outcome:string;level:string;tools:string;syllabus_url:string;days:string;status:string;created_at:string;revision_note?:string};
export type Assignment={slug:string;batch:string;faculty_id:string;earned:number;paid:number};
export type Progress={slug:string;batch:string;day:number};
type StudentRow={id:string;slug:string;batch:string;review_state:string;payment_state:string;class_access:number;amount:number;order_id:string|null;payment_order_mode:string|null};
export const teachingDays=[1,2,3,4,5] as const;
export const proposalSlug=(id:string)=>"faculty-"+id;
export const money=(paise:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(paise/100);
const field=(max:number)=>z.string().trim().min(2).max(max);
const safeLink=z.string().trim().max(700).refine(s=>{
 if(!s)return true;
 try{const u=new URL(s);return u.protocol==="https:"&&!u.username&&!u.password;}catch{return false;}
});
const facultyDetails=z.object({name:field(100),department:field(100),designation:field(100),qualification:field(150),bio:field(300)});
const proposalSchema=z.object({title:field(100),track:z.enum(TRACKS),format:z.enum(["regular","exclusive"]),summary:field(450),outcome:field(300),level:field(80),tools:field(250),syllabusUrl:safeLink,days:z.array(z.tuple([field(140),field(320)])).length(5)});
const uuid=z.string().uuid();

export async function facultyFor(user:Identity){
 return db().prepare("SELECT id,email,name,department,designation,qualification,bio,active FROM faculty_profiles WHERE email=? AND active=1").bind(user.email).first<Faculty>();
}

export async function hasFacultyProfile(email:string){
 return !!await db().prepare("SELECT 1 FROM faculty_profiles WHERE email=?").bind(email).first();
}

type FacultySubmission=z.infer<typeof facultyDetails>&{revision:string;submitted_at:number};
type FacultyRegistration={id:string;email:string;first_name:string;last_name:string;username:string;verified_at:number|null};
const submissionFields="s.revision,s.name,s.department,s.designation,s.qualification,s.bio,s.submitted_at";
export async function facultyProfileSubmission(accountId:string){
 return db().prepare("SELECT "+submissionFields+" FROM faculty_profile_submissions s WHERE s.account_id=?").bind(accountId).first<FacultySubmission>();
}
export async function pendingFacultyRegistrations(){
 const {results}=await db().prepare(`SELECT a.id,a.email,a.first_name,a.last_name,a.username,a.verified_at,${submissionFields}
  FROM faculty_accounts a LEFT JOIN faculty_profile_submissions s ON s.account_id=a.id
  WHERE NOT EXISTS (SELECT 1 FROM faculty_profiles f WHERE f.email=a.email)
  ORDER BY s.submitted_at IS NULL,a.verified_at IS NULL,s.submitted_at DESC,a.created_at DESC,a.id`).all<FacultyRegistration&({revision:null}|FacultySubmission)>();
 return results.map(({id,email,first_name,last_name,username,verified_at,...s})=>({id,email,first_name,last_name,username,verified_at,submission:s.revision?s:null}));
}

const readFacultyDetails=(val:(name:string)=>string)=>({name:val("name"),department:val("department"),designation:val("designation"),qualification:val("qualification"),bio:val("bio")});
export async function submitFacultyProfile(accountId:string,val:(name:string)=>string){
 const p=facultyDetails.safeParse(readFacultyDetails(val));
 if(!p.success)return "profile-invalid";
 const f=p.data;
 const result=await db().prepare(`INSERT INTO faculty_profile_submissions (account_id,revision,name,department,designation,qualification,bio,submitted_at)
  SELECT a.id,?,?,?,?,?,?,? FROM faculty_accounts a WHERE a.id=? AND a.verified_at IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM faculty_profiles f WHERE f.email=a.email)
  ON CONFLICT(account_id) DO UPDATE SET revision=excluded.revision,name=excluded.name,department=excluded.department,
  designation=excluded.designation,qualification=excluded.qualification,bio=excluded.bio,submitted_at=excluded.submitted_at`)
  .bind(crypto.randomUUID(),f.name,f.department,f.designation,f.qualification,f.bio,Date.now(),accountId).run();
 return result.meta.changes?"profile-saved":"profile-closed";
}

export async function approveFacultyRegistration(val:(name:string)=>string){
 const id=val("id"),revision=val("revision");
 if(!uuid.safeParse(id).success||!uuid.safeParse(revision).success)return "faculty-approval-unavailable";
 const result=await db().prepare(`INSERT INTO faculty_profiles (id,email,name,department,designation,qualification,bio,created_at)
  SELECT ?,a.email,s.name,s.department,s.designation,s.qualification,s.bio,?
  FROM faculty_accounts a JOIN faculty_profile_submissions s ON s.account_id=a.id
  WHERE a.id=? AND a.verified_at IS NOT NULL AND s.revision=?
  ON CONFLICT(email) DO NOTHING`).bind(crypto.randomUUID(),new Date().toISOString(),id,revision).run();
 return result.meta.changes?"faculty-approved":"faculty-approval-unavailable";
}

export async function setFacultyActive(id:string,active:string){
 if(!uuid.safeParse(id).success||!["yes","no"].includes(active))return false;
 return !!(await db().prepare("UPDATE faculty_profiles SET active=? WHERE id=?").bind(active==="yes"?1:0,id).run()).meta.changes;
}

export async function claimApplication(user:Identity,reference:string,trackingCode:string){
 const id=reference.trim().toUpperCase(),token=trackingCode.trim().toLowerCase();
 if(!refPattern.test(id)||!codePattern.test(token))return false;
 const row=await getApplication(id,token);
 if(!row||row.email.toLowerCase()!==user.email)return false;
 return !!(await db().prepare("UPDATE applications SET student_user_id=? WHERE id=? AND lower(email)=? AND (student_user_id IS NULL OR student_user_id=? OR (?=1 AND student_user_id NOT LIKE 'student:%'))").bind(user.id,id,user.email,user.id,Number(user.id.startsWith("student:"))).run()).meta.changes;
}

export async function studentApplications(user:Identity){
 return (await db().prepare("SELECT id,slug,batch,review_state,payment_state,class_access,amount,order_id,payment_order_mode FROM applications WHERE student_user_id=? ORDER BY created_at DESC").bind(user.id).all<StudentRow>()).results;
}

export async function studentSubmittedApplications(user:Identity){
 // Match the receipt and payment screens: only the recorded submitter
 // may reopen a saved application until it is linked to an account.
 return (await db().prepare("SELECT id,slug,batch,review_state,payment_state,class_access,amount,order_id,payment_order_mode FROM applications WHERE student_user_id IS NULL AND submitted_by_user_id=? ORDER BY created_at DESC").bind(user.id).all<StudentRow>()).results;
}

export const maxSyllabusBytes=2*1024*1024;
export const syllabusKey=(id:string)=>"faculty-syllabi/"+id+".pdf";
export async function submitProposal(faculty:Faculty,val:(name:string)=>string,syllabus?:File){
 const p=proposalSchema.safeParse({title:val("title"),track:val("track"),format:val("format"),summary:val("summary"),outcome:val("outcome"),level:val("level"),tools:val("tools"),syllabusUrl:val("syllabusUrl"),days:teachingDays.map(d=>[val("topic"+d),val("practical"+d)])});
 if(!p.success)return false;
 const id=crypto.randomUUID(),x=p.data,key=syllabusKey(id);
 const bucket=cfg.BUCKET;
 if(syllabus){
  if(!bucket||syllabus.size<5||syllabus.size>maxSyllabusBytes||syllabus.type!=="application/pdf")return false;
  if(await syllabus.slice(0,5).text()!=="%PDF-")return false;
  await bucket.put(key,await syllabus.arrayBuffer(),{httpMetadata:{contentType:"application/pdf"}});
 }
 try{
 const r=await db().prepare("INSERT INTO faculty_proposals (id,faculty_id,title,track,format,summary,outcome,level,tools,syllabus_url,days,created_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM faculty_profiles WHERE id=? AND active=1)").bind(id,faculty.id,x.title,x.track,x.format,x.summary,x.outcome,x.level,x.tools,syllabus?"/api/faculty-syllabus?id="+id:x.syllabusUrl,JSON.stringify(x.days),new Date().toISOString(),faculty.id).run();
 if(!r.meta.changes&&syllabus&&bucket)await bucket.delete(key);
 return !!r.meta.changes;
 }catch(error){
  if(syllabus&&bucket)await bucket.delete(key);
  throw error;
 }
}

export async function proposalDocument(id:string,user:Identity|null,admin:boolean){
 if(!uuid.safeParse(id).success||(!user&&!admin)||!cfg.BUCKET)return null;
 const row=await db().prepare("SELECT p.syllabus_url,f.email,f.active FROM faculty_proposals p JOIN faculty_profiles f ON f.id=p.faculty_id WHERE p.id=?").bind(id).first<{syllabus_url:string;email:string;active:number}>();
 if(!row||row.syllabus_url!=="/api/faculty-syllabus?id="+id||(!admin&&(!row.active||row.email!==user?.email)))return null;
 return cfg.BUCKET.get(syllabusKey(id));
}

export async function reviewProposal(id:string,decision:string){
 if(!uuid.safeParse(id).success||!["approved","declined"].includes(decision))return false;
 const d=db(), slug=proposalSlug(id);
 const guard="status='submitted' AND EXISTS (SELECT 1 FROM faculty_profiles f WHERE f.id=faculty_proposals.faculty_id AND f.active=1)";
 if(decision==="declined")return !!(await d.prepare("UPDATE faculty_proposals SET status='declined' WHERE id=? AND status='submitted'").bind(id).run()).meta.changes;
 const results=await d.batch([
  d.prepare("INSERT INTO faculty_assignments (slug,batch,faculty_id) SELECT ?,'batch-1',faculty_id FROM faculty_proposals WHERE id=? AND "+guard).bind(slug,id),
  d.prepare("UPDATE faculty_proposals SET status='approved' WHERE id=? AND "+guard).bind(id)
 ]);
 return !!results[1].meta.changes;
}

function paise(value:string){
 if(!/^\d{1,8}(?:\.\d{1,2})?$/.test(value.trim()))return null;
 const [whole,fraction=""]=value.trim().split(".");
 return Number(whole)*100+Number(fraction.padEnd(2,"0"));
}

export async function recordAssignment(val:(name:string)=>string,actor="owner API"){
 const slug=val("slug"),batch=val("batch"),faculty=val("faculty"),earned=paise(val("earned")),paid=paise(val("paid"));
 if(!uuid.safeParse(faculty).success||earned===null||paid===null||paid>earned||cDayNumber(slug))return false;
 const course=(await getCourses()).find(c=>c.slug===slug&&c.batch===batch);
 if(!course)return false;
 const d=db();
 const write=d.prepare(`INSERT INTO faculty_assignments (slug,batch,faculty_id,earned,paid)
   SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM faculty_profiles WHERE id=? AND active=1)
   AND COALESCE((SELECT batch FROM course_settings WHERE slug=?),'batch-1')=?
   ON CONFLICT(slug,batch) DO UPDATE SET faculty_id=excluded.faculty_id,earned=excluded.earned,paid=excluded.paid
   WHERE faculty_assignments.faculty_id=excluded.faculty_id OR (
     faculty_assignments.earned=0 AND faculty_assignments.paid=0 AND NOT EXISTS
       (SELECT 1 FROM faculty_progress p WHERE p.slug=excluded.slug AND p.batch=excluded.batch)
   )`).bind(slug,batch,faculty,earned,paid,faculty,slug,batch);
 const log=d.prepare(`INSERT INTO faculty_payout_log(slug,batch,faculty_id,actor,created_at,earned_before,earned_after,paid_before,paid_after)
 SELECT ?,?,?,?,?,COALESCE(a.earned,0),?,COALESCE(a.paid,0),?
 FROM (SELECT 1) seed LEFT JOIN faculty_assignments a ON a.slug=? AND a.batch=?
 WHERE (COALESCE(a.earned,0)<>? OR COALESCE(a.paid,0)<>?)
 AND EXISTS (SELECT 1 FROM faculty_profiles WHERE id=? AND active=1)
 AND COALESCE((SELECT batch FROM course_settings WHERE slug=?),'batch-1')=?
 AND (a.faculty_id IS NULL OR a.faculty_id=? OR (a.earned=0 AND a.paid=0 AND NOT EXISTS
 (SELECT 1 FROM faculty_progress p WHERE p.slug=? AND p.batch=?)))`).bind(slug,batch,faculty,actor,new Date().toISOString(),earned,paid,slug,batch,earned,paid,faculty,slug,batch,faculty,slug,batch);
 const [,r]=await d.batch([log,write]);
 return !!r.meta.changes;
}

export async function setProgress(faculty:Faculty,slug:string,batch:string,day:string,done:string){
 if(!/^[1-5]$/.test(day)||!["yes","no"].includes(done)||slug.length>90||batch.length>30)return false;
 const args=[slug,batch,Number(day)] as const;
 const owns="EXISTS (SELECT 1 FROM faculty_assignments a JOIN faculty_profiles f ON f.id=a.faculty_id WHERE a.slug=? AND a.batch=? AND a.faculty_id=? AND f.active=1)";
 const d=db();
 if(done==="no")return !!(await d.prepare("DELETE FROM faculty_progress WHERE slug=? AND batch=? AND day=? AND "+owns).bind(...args,slug,batch,faculty.id).run()).meta.changes;
 return !!(await d.prepare("INSERT INTO faculty_progress (slug,batch,day,completed_at) SELECT ?,?,?,? WHERE "+owns+" ON CONFLICT(slug,batch,day) DO NOTHING").bind(...args,new Date().toISOString(),slug,batch,faculty.id).run()).meta.changes;
}

export async function facultyDashboard(faculty:Faculty){
 const d=db();
 const [assignments,proposals,progress,payouts]=await d.batch([
  d.prepare("SELECT slug,batch,faculty_id,earned,paid FROM faculty_assignments WHERE faculty_id=? ORDER BY slug,batch").bind(faculty.id),
  d.prepare("SELECT p.*, r.note AS revision_note FROM faculty_proposals p LEFT JOIN faculty_proposal_review r ON r.proposal_id=p.id WHERE p.faculty_id=? ORDER BY p.created_at DESC").bind(faculty.id),
  d.prepare("SELECT p.slug,p.batch,p.day FROM faculty_progress p JOIN faculty_assignments a ON p.slug=a.slug AND p.batch=a.batch WHERE a.faculty_id=? ORDER BY p.day").bind(faculty.id),
  d.prepare("SELECT slug,batch,created_at,earned_before,earned_after,paid_before,paid_after FROM faculty_payout_log WHERE faculty_id=? ORDER BY id DESC LIMIT 50").bind(faculty.id)
 ]);
 return {assignments:assignments.results as Assignment[],proposals:proposals.results as Proposal[],progress:progress.results as Progress[],payouts:payouts.results as Payout[]};
}

export type Payout={slug:string;batch:string;created_at:string;earned_before:number;earned_after:number;paid_before:number;paid_after:number};
export async function adminDashboard(){
 const d=db();
 const [faculty,assignments,proposals,students,progress]=await d.batch([
  d.prepare("SELECT id,email,name,department,designation,qualification,bio,active FROM faculty_profiles ORDER BY active DESC,name,email"),
  d.prepare("SELECT slug,batch,faculty_id,earned,paid FROM faculty_assignments ORDER BY slug,batch"),
  d.prepare("SELECT * FROM faculty_proposals ORDER BY CASE WHEN status='submitted' THEN 0 ELSE 1 END,created_at DESC"),
  d.prepare("SELECT COUNT(DISTINCT COALESCE(student_user_id,lower(email))) AS students,COUNT(*) AS applications,COALESCE(SUM(CASE WHEN review_state='accepted' AND class_access=1 AND (slug<>? OR payment_state='paid') THEN 1 ELSE 0 END),0) AS enrolled FROM applications").bind(CRASH_SLUG),
  d.prepare("SELECT slug,batch,day FROM faculty_progress ORDER BY day")
 ]);
 return {faculty:faculty.results as Faculty[],assignments:assignments.results as Assignment[],proposals:proposals.results as Proposal[],students:students.results[0] as {students:number;applications:number;enrolled:number},progress:progress.results as Progress[]};
}
