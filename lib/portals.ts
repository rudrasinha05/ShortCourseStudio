import {facultyLinkFields,readFacultyLinks,writeFacultyLinks} from "./faculty-links";
import {z} from "zod";
import {parseTeachingDetails,teachingDetailsPrefix} from "./course-teaching-details";
import {cfg,db,enrolledSql,getCourses,lookup} from "./enrollment";
import {TRACKS,cDayNumber} from "./courses";
import {MAX_COURSE_DAYS} from "./course-days";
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
type StudentRow={id:string;slug:string;batch:string;review_state:string;payment_state:string;class_access:number};
export const teachingDays=[1,2,3,4,5] as const; // course outcomes CO1..CO5 (not the class days)
export const unitNumbers=(count:number)=>Array.from({length:Math.max(1,Math.min(MAX_COURSE_DAYS,Math.trunc(count)||0))},(_,i)=>i+1);
export const proposalSlug=(id:string)=>"faculty-"+id;
export const money=(paise:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(paise/100);
const field=(max:number)=>z.string().trim().min(2).max(max);
const safeLink=z.string().trim().max(700).refine(s=>{
 if(!s)return true;
 try{const u=new URL(s);return u.protocol==="https:"&&!u.username&&!u.password;}catch{return false;}
});
const facultySchema=z.object({name:field(100),email:z.string().trim().email().max(160).transform(s=>s.toLowerCase()),department:field(100),designation:field(100),qualification:z.string().trim().max(150),bio:z.string().trim().max(300)});
const proposalSchema=z.object({title:field(100),track:z.enum(TRACKS),format:z.enum(["regular","exclusive"]),summary:field(800),outcome:field(300),level:field(80),tools:field(250),syllabusUrl:safeLink,days:z.array(z.tuple([field(140),field(320)])).min(1).max(MAX_COURSE_DAYS)});
const uuid=z.string().uuid();

export async function facultyFor(user:Identity){
 return db().prepare("SELECT id,email,name,department,designation,qualification,bio,active FROM faculty_profiles WHERE email=? AND active=1").bind(user.email).first<Faculty>();
}

export async function provisionFacultyProfile(accountId:string){
 // Signup may create a profile, but an existing directory entry controls its own access.
 await db().prepare(`INSERT INTO faculty_profiles (id,email,name,department,designation,qualification,bio,active,created_at)
  SELECT a.id,a.email,trim(a.first_name || ' ' || a.last_name),o.department,o.designation,o.qualification,o.bio,1,?
  FROM faculty_accounts a JOIN faculty_onboarding o ON o.account_id=a.id
  WHERE a.id=? AND a.verified_at IS NOT NULL
  ON CONFLICT DO NOTHING`).bind(new Date().toISOString(),accountId).run();
}

export async function facultyStatusFor(email:string){
 return db().prepare("SELECT active FROM faculty_profiles WHERE email=?").bind(email.trim().toLowerCase()).first<{active:number}>();
}

export async function addFaculty(val:(name:string)=>string){
 const p=facultySchema.safeParse({name:val("name"),email:val("email"),department:val("department"),designation:val("designation"),qualification:val("qualification"),bio:val("bio")});
 if(!p.success)return "invalid";
 const f=p.data;
 const result=await db().prepare("INSERT INTO faculty_profiles (id,email,name,department,designation,qualification,bio,created_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING").bind(crypto.randomUUID(),f.email,f.name,f.department,f.designation,f.qualification,f.bio,new Date().toISOString()).run();
 return result.meta.changes?"faculty-added":"duplicate-email";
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
 return (await db().prepare("SELECT id,slug,batch,review_state,payment_state,class_access FROM applications WHERE student_user_id=? ORDER BY created_at DESC").bind(user.id).all<StudentRow>()).results;
}

export const maxSyllabusBytes=2*1024*1024;
export const syllabusKey=(id:string)=>"faculty-syllabi/"+id+".pdf";
export const proposalDetailFieldsFor=(units:number)=>[
 ["assignmentDetails","Assignment details"],
 ["facultyName","Faculty name"], ["email","Email ID"], ["phone","Phone number"],
 ["employer","Currently working at"], ["qualification","Highest qualification"],
 ["hours","Total hours"], ["daysCount","Number of days"], ["delivery","Mode of delivery"],
 ...teachingDays.map(day=>["co"+day,"CO"+day]),
 ...unitNumbers(units).flatMap(day=>[["theory"+day,"Unit "+day+" theory hours"],["lab"+day,"Unit "+day+" practical hours"]]),
 ["hardware","Hardware / lab requirements"], ["activities","Hands-on activities"], ["project","Mini-project / case study"],
 ["resources","Learning resources"], ["work","Relevant project or previous work"], ["portfolio","GitHub / portfolio / demonstration"],
 ["credential","Relevant publication or certification"], ["signedBy","Submitted by"], ["signedOn","Submission date"],
] as const;
export const proposalDetailFields=proposalDetailFieldsFor(5);
const submissionMetadata=z.object({title:field(100),track:z.enum(TRACKS),format:z.enum(["regular","exclusive"])});
function proposalFields(val:(name:string)=>string,units=5){
 return proposalSchema.safeParse({title:val("title"),track:val("track"),format:val("format"),summary:val("summary"),outcome:val("outcome"),level:val("level"),tools:val("tools"),syllabusUrl:val("syllabusUrl"),days:unitNumbers(units).map(d=>[val("topic"+d),val("practical"+d)])});
}
export const proposalAttachmentUrl=(id:string,kind:"form"|"assignments"|"details")=>"/api/faculty-syllabus?id="+id+"&kind="+kind;
const documentKey=(id:string,kind:string)=>kind==="syllabus"?syllabusKey(id):"faculty-syllabi/"+id+"/"+kind+(kind==="details"?".txt":".pdf");
export async function proposalAttachmentNames(id:string){
 const kinds=["form","assignments","details"] as const;
 const bucket=cfg.BUCKET;
 if(!bucket||!uuid.safeParse(id).success)return [];
 const stored=await Promise.all(kinds.map(kind=>bucket.head(documentKey(id,kind))));
 return kinds.filter((_,index)=>stored[index]);
}
export const pdfProposal=(p:Pick<Proposal,"days">)=>p.days==="[]";

export async function submitProposal(faculty:Faculty,val:(name:string)=>string,syllabus?:File,form?:File,assignments?:File):Promise<string|false>{
 const mode=val("submissionMode"),upload=mode==="pdf";
 if(mode&&mode!=="online"&&!upload)return false;
 if(upload&&!form)return false;
 const metadata=submissionMetadata.safeParse({title:val("title"),track:val("track"),format:val("format")});
 const units=Number(val("daysCount")),online=proposalFields(val,Number.isInteger(units)?units:5);
 if(!metadata.success||(!upload&&!online.success))return false;
 const x=!upload&&online.success?online.data:null;
 const files=[["syllabus",syllabus],["form",form],["assignments",assignments]] as const;
 for(const [,file] of files){
  if(file&&(file.size<5||file.size>maxSyllabusBytes||file.type!=="application/pdf"||await file.slice(0,5).text()!=="%PDF-"))return false;
 }
 if(mode==="online"){
  const counts=unitNumbers(units).flatMap(day=>[val("theory"+day),val("lab"+day)]);
  const hours=Number(val("hours")), days=Number(val("daysCount"));
  if(counts.some(v=>!/^\d+(?:\.\d{1,2})?$/.test(v)||Number(v)>500||!Number.isInteger(Number(v)*4))||
   !Number.isInteger(hours*4)||hours<=0||hours>500||counts.reduce((sum,value)=>sum+Number(value),0)!==hours||
   !Number.isInteger(days)||days<1||days>MAX_COURSE_DAYS||!["Online","Offline","Hybrid"].includes(val("delivery"))||
   !val("facultyName").trim()||!z.string().email().safeParse(val("email")).success||
   !teachingDays.every(day=>val("co"+day).trim())||!val("signedBy").trim()||!/^\d{4}-\d{2}-\d{2}$/.test(val("signedOn")))return false;
 }
 const details=mode==="online"?proposalDetailFieldsFor(units).map(([key,label])=>[label,val(key).trim()] as const).filter(([,value])=>value):[];
 if(details.some(([,value])=>value.length>800))return false;
 const id=crypto.randomUUID(),bucket=cfg.BUCKET,keys:string[]=[];
 if(!bucket&&(files.some(([,file])=>file)||details.length))return false;
 try{
  for(const [kind,file] of files){
   if(!file||!bucket)continue;
   const key=documentKey(id,kind);
   keys.push(key);
   await bucket.put(key,await file.arrayBuffer(),{httpMetadata:{contentType:"application/pdf"}});
  }
  if(details.length&&bucket){
   const key=documentKey(id,"details");
   keys.push(key);
   await bucket.put(key,details.map(([label,value])=>label+": "+value).join("\n\n"),{httpMetadata:{contentType:"text/plain; charset=utf-8"}});
  }
  const {title,track,format}=metadata.data;
  const url=syllabus?"/api/faculty-syllabus?id="+id:x?.syllabusUrl??"";
  const r=await db().prepare("INSERT INTO faculty_proposals (id,faculty_id,title,track,format,summary,outcome,level,tools,syllabus_url,days,created_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM faculty_profiles WHERE id=? AND active=1)").bind(id,faculty.id,title,track,format,x?.summary??"",x?.outcome??"",x?.level??"",x?.tools??"",url,JSON.stringify(x?.days??[]),new Date().toISOString(),faculty.id).run();
  if(r.meta.changes)return id;
 }catch(error){
  if(keys.length&&bucket)await bucket.delete(keys);
  throw error;
 }
 if(keys.length&&bucket)await bucket.delete(keys);
 return false;
}

export async function proposalDocument(id:string,user:Identity|null,admin:boolean,kind="syllabus"){
 if(!["syllabus","form","assignments","details"].includes(kind)||!uuid.safeParse(id).success||(!user&&!admin)||!cfg.BUCKET)return null;
 const row=await db().prepare("SELECT p.syllabus_url,f.email,f.active FROM faculty_proposals p JOIN faculty_profiles f ON f.id=p.faculty_id WHERE p.id=?").bind(id).first<{syllabus_url:string;email:string;active:number}>();
 if(!row||(kind==="syllabus"&&row.syllabus_url!=="/api/faculty-syllabus?id="+id)||(!admin&&(!row.active||row.email!==user?.email)))return null;
 return cfg.BUCKET.get(documentKey(id,kind));
}

export async function reviewProposal(id:string,decision:string,val?:(name:string)=>string){
 if(!uuid.safeParse(id).success||!["approved","declined"].includes(decision))return false;
 const d=db(), slug=proposalSlug(id);
 const guard="status='submitted' AND EXISTS (SELECT 1 FROM faculty_profiles f WHERE f.id=faculty_proposals.faculty_id AND f.active=1)";
 if(decision==="declined")return !!(await d.prepare("UPDATE faculty_proposals SET status='declined' WHERE id=? AND status='submitted'").bind(id).run()).meta.changes;
 const pending=await d.prepare("SELECT title,track,format,days,faculty_id FROM faculty_proposals WHERE id=? AND "+guard).bind(id).first<Pick<Proposal,"title"|"track"|"format"|"days"|"faculty_id">>();
 if(!pending)return false;
 const lectures=pdfProposal(pending)?Number(val?.("lectureCount")):(JSON.parse(pending.days) as unknown[]).length;
 const catalogue=pdfProposal(pending)&&val?proposalFields(key=>key==="title"||key==="track"||key==="format"?pending[key]:val(key),Number.isInteger(lectures)?lectures:5):null;
 if(pdfProposal(pending)&&!catalogue?.success)return false;
 const x=catalogue?.success?catalogue.data:null;
 const timing=val?parseTeachingDetails(val("hours"),String(lectures)):undefined;
 const qualification=val?.("qualification").trim();
 if((pdfProposal(pending)&&!qualification)||(qualification&&qualification.length>150))return false;
 const teachingDetails=timing?{...timing,facultyId:pending.faculty_id,qualification:qualification||undefined}:undefined;
 if((pdfProposal(pending)||val?.("hours")||val?.("lectureCount"))&&!teachingDetails)return false;
 const update=x?d.prepare("UPDATE faculty_proposals SET status='approved',summary=?,outcome=?,level=?,tools=?,days=? WHERE id=? AND "+guard).bind(x.summary,x.outcome,x.level,x.tools,JSON.stringify(x.days),id):d.prepare("UPDATE faculty_proposals SET status='approved' WHERE id=? AND "+guard).bind(id);
 const results=await d.batch([
  d.prepare("INSERT INTO faculty_assignments (slug,batch,faculty_id) SELECT ?,'batch-1',faculty_id FROM faculty_proposals WHERE id=? AND "+guard).bind(slug,id),
  ...(teachingDetails?[d.prepare("INSERT INTO admin_settings(key,value,updated_at) SELECT ?,?,? FROM faculty_proposals WHERE id=? AND "+guard+" ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at").bind(teachingDetailsPrefix+slug,JSON.stringify(teachingDetails),new Date().toISOString(),id)]:[]),
  update
 ]);
 return !!results.at(-1)?.meta.changes;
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

/** Assign (or change) the faculty of one batch without touching recorded income. Returns "none" | "same" | "saved" | "blocked". */
export async function assignFacultyToBatch(slug:string,batch:string,faculty:string,actor="admin"){
 if(!faculty)return "none" as const;
 if(!uuid.safeParse(faculty).success)return "blocked" as const;
 const row=await db().prepare("SELECT faculty_id,earned,paid FROM faculty_assignments WHERE slug=? AND batch=?").bind(slug,batch).first<{faculty_id:string;earned:number;paid:number}>();
 if(row?.faculty_id===faculty)return "same" as const;
 const rupees=(n:number)=>(n/100).toFixed(2);
 const ok=await recordAssignment(n=>({slug,batch,faculty,earned:rupees(row?.earned??0),paid:rupees(row?.paid??0)} as Record<string,string>)[n]??"",actor);
 return ok?"saved" as const:"blocked" as const;
}

export const FACULTY_NOT_ASSIGNED="unassigned";

export async function unassignBatchFaculty(slug:string,batch:string,actor:string){
 if(cDayNumber(slug)||(await lookup(slug))?.batch!==batch)return false;
 const d=db(),now=new Date().toISOString();
 const current="COALESCE((SELECT batch FROM course_settings WHERE slug=?),'batch-1')=?";
 const [marker]=await d.batch([
  d.prepare(`INSERT INTO admin_settings(key,value,updated_at)
   SELECT ?,'1',? WHERE ${current}
   ON CONFLICT(key) DO UPDATE SET updated_at=excluded.updated_at`).bind("batch_faculty_unassigned:"+slug+"/"+batch,now,slug,batch),
  d.prepare(`INSERT INTO faculty_payout_log(slug,batch,faculty_id,actor,created_at,earned_before,earned_after,paid_before,paid_after)
   SELECT slug,batch,faculty_id,?,?,earned,earned,paid,paid FROM faculty_assignments
   WHERE slug=? AND batch=? AND (earned<>0 OR paid<>0) AND ${current}`).bind(actor,now,slug,batch,slug,batch),
  d.prepare(`DELETE FROM faculty_assignments WHERE slug=? AND batch=? AND ${current}`).bind(slug,batch,slug,batch),
  d.prepare(`INSERT INTO admin_audit(actor,action,target,created_at,next)
   SELECT ?,'change batch faculty',?,?,? WHERE changes()>0`).bind(actor,slug+"/"+batch,now,FACULTY_NOT_ASSIGNED),
 ]);
 return !!marker.meta.changes;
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
 const [assignments,proposals,progress,payouts,income]=await d.batch([
  d.prepare("SELECT slug,batch,faculty_id,earned,paid FROM faculty_assignments WHERE faculty_id=? ORDER BY slug,batch").bind(faculty.id),
  d.prepare("SELECT p.*, r.note AS revision_note FROM faculty_proposals p LEFT JOIN faculty_proposal_review r ON r.proposal_id=p.id WHERE p.faculty_id=? ORDER BY p.created_at DESC").bind(faculty.id),
  d.prepare("SELECT p.slug,p.batch,p.day FROM faculty_progress p JOIN faculty_assignments a ON p.slug=a.slug AND p.batch=a.batch WHERE a.faculty_id=? ORDER BY p.day").bind(faculty.id),
  d.prepare("SELECT slug,batch,created_at,earned_before,earned_after,paid_before,paid_after FROM faculty_payout_log WHERE faculty_id=? ORDER BY id DESC LIMIT 50").bind(faculty.id),
  d.prepare(`SELECT slug,batch,faculty_id,earned,paid FROM faculty_assignments WHERE faculty_id=?
   UNION ALL
   SELECT p.slug,p.batch,p.faculty_id,p.earned_after,p.paid_after FROM faculty_payout_log p
   WHERE p.faculty_id=? AND (p.earned_after<>0 OR p.paid_after<>0)
   AND p.id=(SELECT max(last.id) FROM faculty_payout_log last WHERE last.slug=p.slug AND last.batch=p.batch AND last.faculty_id=p.faculty_id)
   AND NOT EXISTS(SELECT 1 FROM faculty_assignments a WHERE a.slug=p.slug AND a.batch=p.batch AND a.faculty_id=p.faculty_id)
   ORDER BY slug,batch`).bind(faculty.id,faculty.id)
 ]);
 return {assignments:assignments.results as Assignment[],proposals:proposals.results as Proposal[],progress:progress.results as Progress[],payouts:payouts.results as Payout[],income:income.results as Assignment[]};
}

export type Payout={slug:string;batch:string;created_at:string;earned_before:number;earned_after:number;paid_before:number;paid_after:number};
export async function adminDashboard(){
 const d=db();
 const [faculty,assignments,proposals,students,progress]=await d.batch([
  d.prepare("SELECT id,email,name,department,designation,qualification,bio,active FROM faculty_profiles ORDER BY active DESC,name,email"),
  d.prepare("SELECT slug,batch,faculty_id,earned,paid FROM faculty_assignments ORDER BY slug,batch"),
  d.prepare("SELECT p.*, r.note AS revision_note FROM faculty_proposals p LEFT JOIN faculty_proposal_review r ON r.proposal_id=p.id ORDER BY CASE WHEN p.status='submitted' THEN 0 WHEN p.status='revision_requested' THEN 1 ELSE 2 END,p.created_at DESC"),
  d.prepare("SELECT COUNT(DISTINCT COALESCE(student_user_id,lower(email))) AS students,COUNT(*) AS applications,COALESCE(SUM(CASE WHEN "+enrolledSql()+" THEN 1 ELSE 0 END),0) AS enrolled FROM applications"),
  d.prepare("SELECT slug,batch,day FROM faculty_progress ORDER BY day")
 ]);
 return {faculty:faculty.results as Faculty[],assignments:assignments.results as Assignment[],proposals:proposals.results as Proposal[],students:students.results[0] as {students:number;applications:number;enrolled:number},progress:progress.results as Progress[]};
}

// Faculty edit their own profile. Sign-in email is never changed here.
export async function updateOwnFacultyProfile(facultyId:string,val:(name:string)=>string,hasField:(name:string)=>boolean){
 const name=val("name").trim(),department=val("department").trim(),designation=val("designation").trim(),qualification=val("qualification").trim(),bio=val("bio").trim();
 if([name,department,designation].some(x=>x.length<2||x.length>100)||qualification.length>150||bio.length>300)return false;
 const submittedLinks=facultyLinkFields.some(({name})=>hasField(name));
 const parsed=readFacultyLinks(name=>submittedLinks?val(name):"");
 if(parsed.invalid)return false;
 const links=parsed.links;
 const d=db();
 const profile=d.prepare("UPDATE faculty_profiles SET name=?,department=?,designation=?,qualification=?,bio=? WHERE id=? AND active=1").bind(name,department,designation,qualification,bio,facultyId);
 const [result]=await d.batch(submittedLinks?[profile,writeFacultyLinks(facultyId,links)]:[profile]);
 return !!result.meta.changes;
}
