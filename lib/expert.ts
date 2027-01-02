import {authorizedAdmin,cfg,db,isPortalAdmin} from "./enrollment";
import {portalRoleHeader,studentContactHeader} from "./portal-session";
import {facultyCategories,getPolicy,INDEPENDENT_PROGRAM,programmeOfSlug} from "./programme-core";
import {setCourseProgram} from "./programs";
import {TRACKS} from "./courses";
import {MAX_COURSE_DAYS} from "./course-days";
import {markProposalRevision} from "./admin-controls";
import {proposalSlug,reviewProposal,type Faculty} from "./portals";
import {sendTransactional} from "./transactional-email";

// External expert onboarding and review (programme: SCS Independent).
// Experts reuse faculty_profiles (identity, sign-in by email) plus expert_profiles (review state).
// Payment details are NOT collected here: after approval the expert uses the existing faculty payout bank form.

export const expertStatuses=["submitted","under_review","additional_info_required","changes_requested","approved","rejected","suspended"] as const;
export type ExpertStatus=typeof expertStatuses[number];
export const expertStatusLabel:Record<ExpertStatus,string>={submitted:"Submitted",under_review:"Under review",additional_info_required:"Additional information required",changes_requested:"Changes requested",approved:"Approved",rejected:"Rejected",suspended:"Suspended"};
/** What a reviewer may do from each state. The expert moves back to "submitted" by answering a request. */
export const expertTransitions:Record<ExpertStatus,ExpertStatus[]>={
 submitted:["under_review","additional_info_required","changes_requested","approved","rejected"],
 under_review:["additional_info_required","changes_requested","approved","rejected"],
 additional_info_required:["under_review","approved","rejected"],
 changes_requested:["under_review","approved","rejected"],
 approved:["suspended"],
 suspended:["approved","rejected"],
 rejected:["under_review"],
};
const statusOk=(s:string):s is ExpertStatus=>(expertStatuses as readonly string[]).includes(s);
const iso=()=>new Date().toISOString();
const clean=(v:string,max:number)=>v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,"").trim().slice(0,max);
const emailOk=(s:string)=>/^[^@\s]{1,100}@[^@\s]+\.[^@\s]{2,}$/.test(s)&&s.length<=254;
const auditStmt=(actor:string,action:string,target:string,previous:string|null,next:string|null)=>db().prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) VALUES(?,?,?,?,?,?)").bind(actor,action,target,iso(),previous,next);
const uuidOk=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

// ---------- notifications (only through the existing transactional helper; swappable so tests never send) ----------
export type ExpertNotice={to:string;subject:string;text:string};
let sender:(n:ExpertNotice)=>Promise<boolean>=n=>sendTransactional(n.to,n.subject,n.text);
export const setExpertNotifier=(f:((n:ExpertNotice)=>Promise<boolean>)|null)=>{sender=f??(n=>sendTransactional(n.to,n.subject,n.text));};
async function emit(n:ExpertNotice){try{await sender(n);}catch{/* a failed notice never blocks a review */}}
async function reviewerEmails(){
 const out=new Set<string>();
 if(cfg.SITE_ADMIN_EMAIL)out.add(cfg.SITE_ADMIN_EMAIL.trim().toLowerCase());
 try{for(const r of (await db().prepare("SELECT email FROM programme_staff WHERE programme=? AND role='expert_reviewer' AND active=1").bind(INDEPENDENT_PROGRAM).all<{email:string}>()).results)out.add(r.email);}catch{/* no staff table yet */}
 return [...out];
}

// ---------- who may review ----------
/** Owner/admin, or an active staff member holding programme_staff role expert_reviewer. Returns the actor or null. */
export async function expertReviewer(req:Request):Promise<string|null>{
 const h=req.headers;
 if(await authorizedAdmin(req))return h.get("oai-authenticated-user-email")?.trim().toLowerCase()||"owner API";
 const email=h.get("oai-authenticated-user-email")?.trim().toLowerCase();
 if(!email||h.get(portalRoleHeader)!=="staff"||h.get(studentContactHeader)||!h.get("oai-authenticated-user-id"))return null;
 try{
  const ok=await db().prepare("SELECT 1 x FROM programme_staff s JOIN admin_staff a ON a.email=s.email AND a.active=1 WHERE s.email=? AND s.programme=? AND s.role='expert_reviewer' AND s.active=1").bind(email,INDEPENDENT_PROGRAM).first();
  return ok?email:null;
 }catch{return null;}
}
export const isOwnerSession=(req:Request)=>isPortalAdmin(req.headers);

// ---------- registration ----------
export type ExpertInput={name:string;phone:string;email:string;organisation:string;designation:string;qualification:string;experience:string;expertise:string;category:string;availability:string;portfolioUrl:string;declaration:string};
export type ExpertForm={name:string;phone:string;email:string;organisation:string;designation:string;qualification:string;experience:string;expertise:string;category:string;availability:string;portfolio:string};
type Checked={ok:true;v:ExpertForm}|{ok:false;error:string};
const httpsLink=(s:string)=>{if(!s)return true;try{const u=new URL(s);return u.protocol==="https:"&&!u.username&&!u.password&&s.length<=500;}catch{return false;}};
export async function checkExpertInput(i:ExpertInput,allowEmailChange=true):Promise<Checked>{
 const policy=await getPolicy(INDEPENDENT_PROGRAM);
 const v:ExpertForm={name:clean(i.name,100),phone:clean(i.phone,28),email:clean(i.email,254).toLowerCase(),organisation:clean(i.organisation,120),designation:clean(i.designation,100),
  qualification:clean(i.qualification,150),experience:clean(i.experience,600),expertise:clean(i.expertise,600),category:clean(i.category,40),availability:clean(i.availability,300),portfolio:clean(i.portfolioUrl,500)};
 const bad=(error:string):Checked=>({ok:false,error});
 if(v.name.length<2)return bad("name");
 if(!/^\+?[\d ()-]+$/.test(v.phone)||!/^\+?\d{7,15}$/.test(v.phone.replace(/[ ()-]/g,"")))return bad("phone");
 v.phone=v.phone.replace(/[ ()-]/g,"");
 if(allowEmailChange&&!emailOk(v.email))return bad("email");
 if(v.organisation.length<2)return bad("organisation");
 if(v.designation.length<2)return bad("designation");
 if(v.qualification.length<2)return bad("qualification");
 if(v.experience.length<5)return bad("experience");
 if(v.expertise.length<5)return bad("expertise");
 if(!(policy.facultyCategories.length?policy.facultyCategories:[...facultyCategories]).includes(v.category))return bad("category");
 if(v.availability.length<2)return bad("availability");
 if(!httpsLink(v.portfolio))return bad("portfolio");
 if(i.declaration!=="yes")return bad("declaration");
 return {ok:true,v};
}
/** Creates the faculty profile (so the expert can sign in with this email) and the expert review record. */
export async function registerExpert(i:ExpertInput):Promise<{ok:true;id:string}|{ok:false;error:string}>{
 const policy=await getPolicy(INDEPENDENT_PROGRAM);
 if(!policy.externalExperts)return {ok:false,error:"closed"};
 const c=await checkExpertInput(i);
 if(!c.ok)return c;
 const v=c.v,d=db();
 // Never convert an existing STEP faculty member into a gated expert.
 const existing=await d.prepare("SELECT f.id,(SELECT COUNT(*) FROM expert_profiles e WHERE e.faculty_id=f.id) AS expert FROM faculty_profiles f WHERE f.email=?").bind(v.email).first<{id:string;expert:number}>();
 if(existing)return {ok:false,error:existing.expert?"duplicate":"exists"};
 const id=crypto.randomUUID(),now=iso();
 try{
  await d.batch([
   d.prepare("INSERT INTO faculty_profiles(id,email,name,department,designation,qualification,bio,active,created_at) VALUES(?,?,?,?,?,?,?,1,?)").bind(id,v.email,v.name,v.organisation,v.designation,v.qualification,"",now),
   d.prepare("INSERT INTO expert_profiles(faculty_id,category,organisation,phone,experience,expertise,availability,portfolio_url,declaration_at,review_status,demo_required,updated_at) VALUES(?,?,?,?,?,?,?,?,?,'submitted',?,?)")
    .bind(id,v.category,v.organisation,v.phone,v.experience,v.expertise,v.availability,v.portfolio,now,policy.demoRequired?1:0,now),
   d.prepare("INSERT INTO expert_reviews(faculty_id,status,reviewer,comment,created_at) VALUES(?,?,?,?,?)").bind(id,"submitted","expert:"+v.email,"Registration submitted",now),
   auditStmt("expert:"+v.email,"register expert",id,null,"submitted"),
  ]);
 }catch{return {ok:false,error:"duplicate"};}
 await emit({to:v.email,subject:"We received your expert registration",text:"Hello "+v.name+",\n\nThank you for registering as an expert with Short Course Studio. Our team will review your details and write to you. You can check the status any time after signing in to the Instructor Portal with this email address.\n\nShort Course Studio"});
 for(const to of await reviewerEmails())await emit({to,subject:"New expert registration to review",text:"A new expert registration ("+v.name+") is waiting in the expert review desk."});
 return {ok:true,id};
}

// ---------- reading ----------
export type ExpertRow={faculty_id:string;name:string;email:string;designation:string;qualification:string;category:string;organisation:string;phone:string;experience:string;expertise:string;availability:string;portfolio_url:string;declaration_at:string;review_status:ExpertStatus;demo_required:number;updated_at:string};
const expertSelect="SELECT e.faculty_id,f.name,f.email,f.designation,f.qualification,e.category,e.organisation,e.phone,e.experience,e.expertise,e.availability,e.portfolio_url,e.declaration_at,e.review_status,e.demo_required,e.updated_at FROM expert_profiles e JOIN faculty_profiles f ON f.id=e.faculty_id";
export async function listExperts(status?:string){
 const rows=status&&statusOk(status)
  ?await db().prepare(expertSelect+" WHERE e.review_status=? ORDER BY e.updated_at DESC LIMIT 200").bind(status).all<ExpertRow>()
  :await db().prepare(expertSelect+" ORDER BY CASE e.review_status WHEN 'submitted' THEN 0 WHEN 'under_review' THEN 1 ELSE 2 END,e.updated_at DESC LIMIT 200").all<ExpertRow>();
 return rows.results;
}
export async function expertCounts(){
 const m:Record<string,number>={};
 for(const r of (await db().prepare("SELECT review_status s,COUNT(*) n FROM expert_profiles GROUP BY review_status").all<{s:string;n:number}>()).results)m[r.s]=r.n;
 return m;
}
export const getExpert=(facultyId:string)=>uuidOk(facultyId)?db().prepare(expertSelect+" WHERE e.faculty_id=?").bind(facultyId).first<ExpertRow>():Promise.resolve(null);
export type ExpertReview={id:number;status:string;reviewer:string;comment:string;created_at:string};
export async function expertHistory(facultyId:string){
 return (await db().prepare("SELECT id,status,reviewer,comment,created_at FROM expert_reviews WHERE faculty_id=? ORDER BY id").bind(facultyId).all<ExpertReview>()).results;
}
export async function expertStatusOf(facultyId:string){
 return (await db().prepare("SELECT review_status s FROM expert_profiles WHERE faculty_id=?").bind(facultyId).first<{s:ExpertStatus}>())?.s??null;
}
export async function isApprovedExpert(facultyId:string){return (await expertStatusOf(facultyId))==="approved";}
/** True for STEP faculty (no expert row) and for approved experts; false for every other expert state. */
export async function isAssignable(facultyId:string){const s=await expertStatusOf(facultyId);return s===null||s==="approved";}
/** Active faculty who may be assigned to a batch right now (pickers must use this). */
export async function assignableFaculty(){
 return (await db().prepare("SELECT f.id,f.name,f.email FROM faculty_profiles f WHERE f.active=1 AND NOT EXISTS (SELECT 1 FROM expert_profiles ep WHERE ep.faculty_id=f.id AND ep.review_status<>'approved') ORDER BY f.name,f.email").all<{id:string;name:string;email:string}>()).results;
}

// ---------- review ----------
export type ReviewResult="saved"|"invalid"|"comment"|"transition"|"demo"|"missing"|"stale";
const eventText:Record<string,string>={
 under_review:"Your registration is now under review.",additional_info_required:"We need some more information from you.",changes_requested:"We have asked for changes to your registration.",
 approved:"Your registration is approved. You can now add your payout details and submit course proposals from the Instructor Portal.",rejected:"We are unable to approve your registration.",suspended:"Your expert access has been suspended.",
};
/** Reviewer moves an expert to a new status. A comment is required for every move and is stored in the history. */
export async function reviewExpert(actor:string,facultyId:string,to:string,comment:string,demoDone=false):Promise<ReviewResult>{
 const note=clean(comment,1000);
 if(!uuidOk(facultyId)||!statusOk(to))return "invalid";
 const row=await getExpert(facultyId);
 if(!row)return "missing";
 if(!expertTransitions[row.review_status].includes(to))return "transition";
 if(note.length<3)return "comment";
 if(to==="approved"&&row.review_status!=="suspended"){
  const policy=await getPolicy(INDEPENDENT_PROGRAM);
  if((row.demo_required||policy.demoRequired)&&!demoDone)return "demo";
 }
 const now=iso();
 const r=await db().batch([
  db().prepare("UPDATE expert_profiles SET review_status=?,updated_at=? WHERE faculty_id=? AND review_status=?").bind(to,now,facultyId,row.review_status),
  db().prepare("INSERT INTO expert_reviews(faculty_id,status,reviewer,comment,created_at) SELECT ?,?,?,?,? WHERE changes()=1").bind(facultyId,to,actor,note,now),
  db().prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) SELECT ?,?,?,?,?,? WHERE changes()=1").bind(actor,"expert "+to,facultyId,now,row.review_status,to),
 ]);
 if(!r[0].meta.changes)return "stale";
 await emit({to:row.email,subject:"Expert registration: "+expertStatusLabel[to],text:"Hello "+row.name+",\n\n"+eventText[to]+"\n\nReviewer comment: "+note+"\n\nSign in to the Instructor Portal to see the details.\n\nShort Course Studio"});
 return "saved";
}
export async function setDemoRequired(actor:string,facultyId:string,on:boolean):Promise<ReviewResult>{
 if(!uuidOk(facultyId))return "invalid";
 const now=iso();
 const r=await db().batch([
  db().prepare("UPDATE expert_profiles SET demo_required=?,updated_at=? WHERE faculty_id=?").bind(on?1:0,now,facultyId),
  db().prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) SELECT ?,?,?,?,?,? WHERE changes()=1").bind(actor,"expert demo flag",facultyId,now,on?"off":"on",on?"on":"off"),
 ]);
 return r[0].meta.changes?"saved":"missing";
}
/** The expert answers an information or change request (or fixes details) and goes back to "submitted". Email and approval state cannot be changed here. */
export async function resubmitExpert(facultyId:string,i:ExpertInput,reply:string):Promise<ReviewResult>{
 const row=await getExpert(facultyId);
 if(!row)return "missing";
 if(row.review_status!=="additional_info_required"&&row.review_status!=="changes_requested")return "transition";
 const note=clean(reply,1000);
 if(note.length<3)return "comment";
 const c=await checkExpertInput({...i,email:row.email},false);
 if(!c.ok)return "invalid";
 const v=c.v,now=iso();
 const r=await db().batch([
  db().prepare("UPDATE expert_profiles SET category=?,organisation=?,phone=?,experience=?,expertise=?,availability=?,portfolio_url=?,declaration_at=?,review_status='submitted',updated_at=? WHERE faculty_id=? AND review_status IN ('additional_info_required','changes_requested')").bind(v.category,v.organisation,v.phone,v.experience,v.expertise,v.availability,v.portfolio,now,now,facultyId),
  db().prepare("UPDATE faculty_profiles SET name=?,department=?,designation=?,qualification=? WHERE id=? AND changes()=1").bind(v.name,v.organisation,v.designation,v.qualification,facultyId),
  db().prepare("INSERT INTO expert_reviews(faculty_id,status,reviewer,comment,created_at) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM expert_profiles WHERE faculty_id=? AND review_status='submitted' AND updated_at=?)").bind(facultyId,"submitted","expert:"+row.email,note,now,facultyId,now),
  db().prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM expert_profiles WHERE faculty_id=? AND review_status='submitted' AND updated_at=?)").bind("expert:"+row.email,"expert resubmitted",facultyId,now,row.review_status,"submitted",facultyId,now),
 ]);
 if(!r[0].meta.changes)return "stale";
 for(const to of await reviewerEmails())await emit({to,subject:"Expert registration updated",text:row.name+" has answered the review request. It is waiting in the expert review desk."});
 return "saved";
}

// ---------- course proposals (Model B) ----------
export type ProposalInput={title:string;track:string;description:string;objectives:string;curriculum:string;duration:string;delivery:string;prerequisites:string;assessment:string;proposedDates:string;price:string;links:string;tools:string};
type PChecked={ok:true;title:string;track:string;description:string;objectives:string;days:[string,string][];duration:string;delivery:string;prerequisites:string;assessment:string;proposedDates:string;pricePaise:number;links:string;tools:string}|{ok:false;error:string};
/** Curriculum: one line per class day. "Topic" or "Topic | practical work". */
export function parseCurriculum(raw:string):[string,string][]{
 return raw.split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map(l=>{const [t,...p]=l.split("|");return [clean(t,140),clean(p.join("|"),320)||"Practical session"] as [string,string];}).filter(([t])=>t.length>=2);
}
export async function checkProposal(i:ProposalInput):Promise<PChecked>{
 const policy=await getPolicy(INDEPENDENT_PROGRAM);
 const bad=(error:string):PChecked=>({ok:false,error});
 const title=clean(i.title,100),description=clean(i.description,800),objectives=clean(i.objectives,300),duration=clean(i.duration,80),prerequisites=clean(i.prerequisites,80),assessment=clean(i.assessment,300),
  proposedDates=clean(i.proposedDates,200),tools=clean(i.tools,250)||"To be confirmed";
 if(title.length<3)return bad("title");
 if(!(TRACKS as readonly string[]).includes(i.track))return bad("track");
 if(description.length<20)return bad("description");
 if(objectives.length<10)return bad("objectives");
 const days=parseCurriculum(i.curriculum);
 if(days.length<1||days.length>MAX_COURSE_DAYS)return bad("curriculum");
 if(duration.length<2)return bad("duration");
 if(!policy.deliveryModes.includes(i.delivery))return bad("delivery");
 if(prerequisites.length<2)return bad("prerequisites");
 if(assessment.length<5)return bad("assessment");
 const priceText=i.price.trim().replace(/,/g,"");
 if(priceText&&!/^\d{1,7}(?:\.\d{1,2})?$/.test(priceText))return bad("price");
 const [w="0",f=""]=priceText.split(".");
 const pricePaise=priceText?Number(w)*100+Number(f.padEnd(2,"0")):0;
 const links=i.links.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
 if(links.length>5||links.some(l=>!httpsLink(l)))return bad("links");
 return {ok:true,title,track:i.track,description,objectives,days,duration,delivery:i.delivery,prerequisites,assessment,proposedDates,pricePaise,links:links.join("\n"),tools};
}
/** Only an approved expert can propose a course. The proposal joins the existing faculty proposal queue and stays in the independent programme. */
export async function submitExpertProposal(faculty:Pick<Faculty,"id"|"email"|"name">,i:ProposalInput):Promise<{ok:true;id:string}|{ok:false;error:string}>{
 if(!await isApprovedExpert(faculty.id))return {ok:false,error:"not-approved"};
 const c=await checkProposal(i);
 if(!c.ok)return c;
 const id=crypto.randomUUID(),now=iso(),d=db();
 const r=await d.batch([
  d.prepare("INSERT INTO faculty_proposals(id,faculty_id,title,track,format,summary,outcome,level,tools,syllabus_url,days,status,created_at) SELECT ?,?,?,?,'regular',?,?,?,?,'',?,'submitted',? WHERE EXISTS (SELECT 1 FROM expert_profiles WHERE faculty_id=? AND review_status='approved') AND EXISTS (SELECT 1 FROM faculty_profiles WHERE id=? AND active=1)")
   .bind(id,faculty.id,c.title,c.track,c.description,c.objectives,c.prerequisites,c.tools,JSON.stringify(c.days),now,faculty.id,faculty.id),
  d.prepare("INSERT INTO expert_proposal_details(proposal_id,objectives,curriculum,duration,delivery,prerequisites,assessment,proposed_dates,price_paise,links,updated_at) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE changes()=1")
   .bind(id,c.objectives,c.days.map(([t,p])=>t+" | "+p).join("\n"),c.duration,c.delivery,c.prerequisites,c.assessment,c.proposedDates,c.pricePaise,c.links,now),
  d.prepare("INSERT INTO expert_proposal_reviews(proposal_id,status,reviewer,comment,created_at) SELECT ?,'submitted',?,'Proposal submitted',? WHERE EXISTS (SELECT 1 FROM faculty_proposals WHERE id=?)").bind(id,"expert:"+faculty.email,now,id),
 ]);
 if(!r[0].meta.changes)return {ok:false,error:"not-approved"};
 await setCourseProgram("expert:"+faculty.email,proposalSlug(id),INDEPENDENT_PROGRAM).catch(()=>false);
 for(const to of await reviewerEmails())await emit({to,subject:"New expert course proposal",text:faculty.name+" submitted a course proposal: "+c.title+"."});
 return {ok:true,id};
}
/** The expert answers a change request on their own proposal. */
export async function reviseExpertProposal(faculty:Pick<Faculty,"id"|"email">,id:string,i:ProposalInput,reply:string):Promise<"saved"|"invalid"|"comment"|"missing">{
 if(!uuidOk(id))return "missing";
 const note=clean(reply,1000);
 if(note.length<3)return "comment";
 const c=await checkProposal(i);
 if(!c.ok)return "invalid";
 const d=db(),now=iso();
 const r=await d.batch([
  d.prepare("UPDATE faculty_proposals SET title=?,track=?,summary=?,outcome=?,level=?,tools=?,days=?,status='submitted' WHERE id=? AND faculty_id=? AND status='revision_requested' AND EXISTS (SELECT 1 FROM expert_profiles WHERE faculty_id=? AND review_status='approved')")
   .bind(c.title,c.track,c.description,c.objectives,c.prerequisites,c.tools,JSON.stringify(c.days),id,faculty.id,faculty.id),
  d.prepare("UPDATE expert_proposal_details SET objectives=?,curriculum=?,duration=?,delivery=?,prerequisites=?,assessment=?,proposed_dates=?,price_paise=?,links=?,updated_at=? WHERE proposal_id=? AND changes()=1")
   .bind(c.objectives,c.days.map(([t,p])=>t+" | "+p).join("\n"),c.duration,c.delivery,c.prerequisites,c.assessment,c.proposedDates,c.pricePaise,c.links,now,id),
  d.prepare("INSERT INTO expert_proposal_reviews(proposal_id,status,reviewer,comment,created_at) SELECT ?,'submitted',?,?,? WHERE EXISTS (SELECT 1 FROM faculty_proposals WHERE id=? AND status='submitted' AND faculty_id=?)").bind(id,"expert:"+faculty.email,note,now,id,faculty.id),
 ]);
 return r[0].meta.changes?"saved":"missing";
}
export type ProposalDecision="approved"|"changes_requested"|"rejected";
/** Reviewer decision on an expert proposal. Approve/reject reuse the existing proposal review, so an unapproved expert can never get an assignment from it. */
export async function decideExpertProposal(actor:string,id:string,decision:string,comment:string):Promise<"saved"|"invalid"|"comment"|"missing"|"blocked">{
 if(!uuidOk(id)||!["approved","changes_requested","rejected"].includes(decision))return "invalid";
 const note=clean(comment,1000);
 if(note.length<3)return "comment";
 const d=db();
 const p=await d.prepare("SELECT p.id,p.status,f.email,f.name,p.title FROM faculty_proposals p JOIN faculty_profiles f ON f.id=p.faculty_id JOIN expert_profiles e ON e.faculty_id=f.id WHERE p.id=?").bind(id).first<{id:string;status:string;email:string;name:string;title:string}>();
 if(!p)return "missing";
 if(p.status!=="submitted")return "blocked";
 const ok=decision==="approved"?await reviewProposal(id,"approved"):decision==="rejected"?await reviewProposal(id,"declined"):await markProposalRevision(actor,id,note);
 if(!ok)return "blocked";
 const now=iso();
 await d.batch([
  d.prepare("INSERT INTO expert_proposal_reviews(proposal_id,status,reviewer,comment,created_at) VALUES(?,?,?,?,?)").bind(id,decision,actor,note,now),
  auditStmt(actor,"expert proposal "+decision,id,"submitted",decision),
 ]);
 await emit({to:p.email,subject:"Course proposal "+(decision==="approved"?"approved":decision==="rejected"?"not approved":"needs changes")+": "+p.title,text:"Hello "+p.name+",\n\nReviewer comment: "+note+"\n\nSign in to the Instructor Portal to see the details.\n\nShort Course Studio"});
 return "saved";
}
export type ExpertProposalRow={id:string;faculty_id:string;title:string;track:string;status:string;summary:string;created_at:string;expert:string;objectives:string|null;curriculum:string|null;duration:string|null;delivery:string|null;prerequisites:string|null;assessment:string|null;proposed_dates:string|null;price_paise:number|null;links:string|null;note:string|null};
const proposalSelect="SELECT p.id,p.faculty_id,p.title,p.track,p.status,p.summary,p.created_at,f.name AS expert,d.objectives,d.curriculum,d.duration,d.delivery,d.prerequisites,d.assessment,d.proposed_dates,d.price_paise,d.links,r.note FROM faculty_proposals p JOIN faculty_profiles f ON f.id=p.faculty_id JOIN expert_profiles e ON e.faculty_id=f.id LEFT JOIN expert_proposal_details d ON d.proposal_id=p.id LEFT JOIN faculty_proposal_review r ON r.proposal_id=p.id";
export async function listExpertProposals(facultyId?:string){
 const q=facultyId?db().prepare(proposalSelect+" WHERE p.faculty_id=? ORDER BY p.created_at DESC").bind(facultyId):db().prepare(proposalSelect+" ORDER BY CASE p.status WHEN 'submitted' THEN 0 ELSE 1 END,p.created_at DESC LIMIT 200");
 return (await q.all<ExpertProposalRow>()).results;
}
export async function proposalHistory(id:string){
 return (await db().prepare("SELECT status,reviewer,comment,created_at FROM expert_proposal_reviews WHERE proposal_id=? ORDER BY id").bind(id).all<{status:string;reviewer:string;comment:string;created_at:string}>()).results;
}

// ---------- faculty portal summary ----------
/** Assigned programmes, courses and batches with earnings. Scoped strictly by faculty_assignments of this faculty. */
export async function expertWorkspace(facultyId:string){
 const rows=(await db().prepare("SELECT slug,batch,earned,paid FROM faculty_assignments WHERE faculty_id=? ORDER BY slug,batch").bind(facultyId).all<{slug:string;batch:string;earned:number;paid:number}>()).results;
 const out=new Map<string,{programme:string;items:{slug:string;batch:string;earned:number;paid:number}[]}>();
 for(const r of rows){
  const programme=await programmeOfSlug(r.slug);
  if(!out.has(programme))out.set(programme,{programme,items:[]});
  out.get(programme)!.items.push(r);
 }
 return {groups:[...out.values()],earned:rows.reduce((n,r)=>n+r.earned,0),paid:rows.reduce((n,r)=>n+r.paid,0),batches:rows.length};
}
