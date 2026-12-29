import {env} from "cloudflare:workers";
import {DEFAULT_PROGRAM,getProgram,setCourseProgram} from "./programs";
import {coordinatesProgramme,getPolicy,getProfile,programmeOfSlug,type Policy} from "./programme-core";

const db=()=>{const d=(env as Cloudflare.Env).DB;if(!d)throw new Error("Missing data binding");return d;};
const auditStmt=(actor:string,action:string,target:string,previous:string|null,next:string)=>db().prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) VALUES(?,?,?,?,?,?)").bind(actor,action,target,new Date().toISOString(),previous,next);

/** Course approval workflow for every programme except STEP. STEP courses never use it and are always allowed. */
export const stages=["created","programme_selected","curriculum_ready","instructor_identified","expert_approved","terms_approved","delivery_approved","announcement_configured","applications_open"] as const;
export type Stage=typeof stages[number];
export const origins=["scs","expert"] as const;
export const stageLabels:Record<Stage,string>={created:"Created",programme_selected:"Programme selected",curriculum_ready:"Curriculum ready",instructor_identified:"Instructor identified",expert_approved:"Expert approved",terms_approved:"Terms approved (commercial confirmation)",delivery_approved:"Delivery approved",announcement_configured:"Announcement configured",applications_open:"Applications open"};
export const stageIndex=(s:string)=>stages.indexOf(s as Stage);
export type Approval={slug:string;origin:string;stage:Stage;facultyId:string;approvedFee:number|null;note:string;updatedBy:string;updatedAt:string};
export type Gate={ok:boolean;reason:string};
/** Who is acting. The owner can do everything; a programme coordinator only inside their own programme. */
export type Who={owner:boolean;email?:string|null};
const OPEN_FROM=stageIndex("terms_approved");

type Row={slug:string;origin:string;stage:string;faculty_id:string;approved_fee:number|null;note:string;updated_by:string;updated_at:string};
const fromRow=(r:Row):Approval=>({slug:r.slug,origin:r.origin,stage:(stageIndex(r.stage)<0?"created":r.stage) as Stage,facultyId:r.faculty_id,approvedFee:r.approved_fee,note:r.note,updatedBy:r.updated_by,updatedAt:r.updated_at});
export async function getApproval(slug:string):Promise<Approval|null>{
 try{const r=await db().prepare("SELECT * FROM course_approvals WHERE slug=?").bind(slug).first<Row>();return r?fromRow(r):null;}catch{return null;}
}
export const isIndependentCourse=async(slug:string)=>(await programmeOfSlug(slug))!==DEFAULT_PROGRAM;

/** A programme can take new courses only when it exists and is active. STEP is always usable. */
export async function programmeUsable(slug:string):Promise<boolean>{
 if(!slug||typeof slug!=="string")return false;
 if(slug===DEFAULT_PROGRAM)return true;
 if(!(await getProgram(slug)))return false;
 const p=await getProfile(slug);
 return !!p&&p.status==="active";
}
/** Active programmes a course can be placed in (name, slug), for the Select Programme dropdown. */
export async function selectableProgrammes(){
 const {getPrograms}=await import("./programs");
 const out:{slug:string;name:string}[]=[];
 for(const p of await getPrograms())if(await programmeUsable(p.slug))out.push({slug:p.slug,name:p.name});
 return out;
}

/** Duration and delivery limits from the programme policy. Returns a message when the course breaks them, otherwise null. */
export function policyProblem(policy:Policy,input:{days:number;delivery:string}){
 if(policy.minDays>0&&input.days<policy.minDays)return "This programme needs at least "+policy.minDays+" days.";
 if(policy.maxDays>0&&input.days>policy.maxDays)return "This programme allows at most "+policy.maxDays+" days.";
 const mode=input.delivery.trim().toLowerCase();
 if(mode&&!policy.deliveryModes.includes(mode))return "This programme does not allow "+mode+" delivery.";
 return null;
}

/** Is this instructor available and approved for the programme right now? */
export async function expertAvailability(facultyId:string,programme:string):Promise<Gate>{
 if(!facultyId)return {ok:false,reason:"No instructor is set for this course."};
 const d=db();
 let fp:{active:number}|null=null;
 try{fp=await d.prepare("SELECT active FROM faculty_profiles WHERE id=?").bind(facultyId).first<{active:number}>();}catch{fp=null;}
 if(!fp)return {ok:false,reason:"The instructor profile was not found."};
 if(!fp.active)return {ok:false,reason:"The instructor is suspended or inactive."};
 const policy=await getPolicy(programme);
 let ep:{review_status:string;category:string}|null=null;
 try{ep=await d.prepare("SELECT review_status,category FROM expert_profiles WHERE faculty_id=?").bind(facultyId).first<{review_status:string;category:string}>();}catch{ep=null;}
 if(ep){
  if(ep.review_status!=="approved")return {ok:false,reason:"The instructor's expert review is '"+ep.review_status+"', not approved."};
  if(policy.facultyCategories.length&&!policy.facultyCategories.includes(ep.category))return {ok:false,reason:"The instructor's category ('"+ep.category+"') is not allowed for this programme."};
  return {ok:true,reason:""};
 }
 if(!policy.expertApprovalRequired)return {ok:true,reason:""};
 return {ok:false,reason:"The instructor has no approved expert review."};
}
/** True when an approved engagement terms row exists for the course (area D table; a missing table counts as no). */
export async function approvedTermsExist(slug:string){
 try{return !!(await db().prepare("SELECT 1 x FROM engagement_terms t JOIN course_engagements e ON e.id=t.engagement_id WHERE e.slug=? AND t.approval='approved' LIMIT 1").bind(slug).first());}catch{return false;}
}

function evaluate(a:Approval|null,expert:Gate|null):Gate{
 if(!a)return {ok:false,reason:"This course has no approval record yet. Start its approval workflow first."};
 if(stageIndex(a.stage)<OPEN_FROM)return {ok:false,reason:"Approval is at '"+stageLabels[a.stage]+"'. It must reach 'Terms approved' before applications can open."};
 if(!a.facultyId)return {ok:false,reason:"No instructor is set for this course."};
 return expert??{ok:true,reason:""};
}
/**
 * THE gate. Applications of a non-STEP course may only open when the approval stage reached terms_approved or later,
 * an instructor is set and that instructor is an approved, active expert. STEP courses always pass.
 * If the instructor became unavailable after approval, the course drops back to 'instructor_identified' (audited).
 * Applications that are already open are never deleted or edited; only a new round is refused.
 */
export async function canOpenApplications(slug:string):Promise<Gate>{
 try{
  const programme=await programmeOfSlug(slug);
  if(programme===DEFAULT_PROGRAM)return {ok:true,reason:""};
  if(!(await programmeUsable(programme)))return {ok:false,reason:"The course's programme is not active."};
  const a=await getApproval(slug);
  const pre=evaluate(a,null);
  if(!pre.ok)return pre;
  const expert=await expertAvailability(a!.facultyId,programme);
  if(!expert.ok){
   if(stageIndex(a!.stage)>stageIndex("instructor_identified")){
    const r=await db().prepare("UPDATE course_approvals SET stage='instructor_identified',updated_by='system',updated_at=? WHERE slug=? AND stage=?").bind(new Date().toISOString(),slug,a!.stage).run();
    if(r.meta.changes)await auditStmt("system","course approval returned to instructor_identified",slug,a!.stage,expert.reason).run();
   }
   return expert;
  }
  return {ok:true,reason:""};
 }catch{return {ok:false,reason:"The approval check could not be completed. Applications stay closed."};}
}

/** Creates the approval row if missing. Origin is scs (admin-created) or expert (instructor-initiated). */
export async function ensureApproval(actor:string,slug:string,origin:"scs"|"expert"="scs",facultyId=""){
 const now=new Date().toISOString();
 const r=await db().prepare("INSERT INTO course_approvals(slug,origin,stage,faculty_id,approved_fee,note,updated_by,updated_at) VALUES(?,?,?,?,NULL,'',?,?) ON CONFLICT(slug) DO NOTHING").bind(slug,origin,"programme_selected",facultyId,actor,now).run();
 if(r.meta.changes)await auditStmt(actor,"course approval started",slug,null,"programme_selected").run();
 return r.meta.changes>0;
}

async function mayAct(who:Who,slug:string){
 if(who.owner)return true;
 return coordinatesProgramme(who.email,await programmeOfSlug(slug));
}
type AdvanceInput={faculty?:string;fee?:number;note?:string};
/** Moves one step forward. Only the owner or the programme coordinator may. Every step's own condition is checked here. */
export async function advanceStage(actor:string,slug:string,who:Who,input:AdvanceInput={}):Promise<Gate&{stage?:Stage}>{
 const no=(reason:string)=>({ok:false,reason});
 const programme=await programmeOfSlug(slug);
 if(programme===DEFAULT_PROGRAM)return no("STEP courses do not use the approval workflow.");
 if(!(await mayAct(who,slug)))return no("Only the owner or this programme's coordinator can change approval.");
 let a=await getApproval(slug);
 if(!a){await ensureApproval(actor,slug);a=await getApproval(slug);}
 if(!a)return no("The approval record could not be created.");
 const next=stages[stageIndex(a.stage)+1];
 if(!next)return no("Applications are already open for this course.");
 let faculty=a.facultyId,fee=a.approvedFee;
 if(input.faculty!==undefined&&input.faculty.trim()){
  if(stageIndex(a.stage)>=stageIndex("instructor_identified")&&input.faculty.trim()!==a.facultyId)return no("The instructor can only be changed by going back to 'Curriculum ready' first.");
  faculty=input.faculty.trim();
 }
 if(input.fee!==undefined&&Number.isFinite(input.fee)){
  if(!Number.isInteger(input.fee)||input.fee<0||input.fee>1000000)return no("Enter the approved fee as a whole number of rupees.");
  fee=input.fee;
 }
 if(next==="programme_selected"&&!(await programmeUsable(programme)))return no("The programme is not active.");
 if(next==="curriculum_ready"){
  const {lookup}=await import("./enrollment");
  if(!(await lookup(slug)))return no("The course has no curriculum yet.");
 }
 if(next==="instructor_identified"&&!faculty)return no("Choose the instructor first.");
 if(next==="instructor_identified"){
  const p=await db().prepare("SELECT 1 x FROM faculty_profiles WHERE id=?").bind(faculty).first();
  if(!p)return no("That instructor was not found.");
 }
 if(next==="expert_approved"){const e=await expertAvailability(faculty,programme);if(!e.ok)return no(e.reason);}
 if(next==="terms_approved"){
  if(!fee||fee<1)return no("Record the approved fee before confirming terms.");
  if(!who.owner&&!(await approvedTermsExist(slug)))return no("Only the owner can confirm commercial terms unless approved engagement terms exist.");
 }
 if(next==="applications_open"){
  const g=evaluate({...a,stage:"terms_approved",facultyId:faculty},await expertAvailability(faculty,programme));
  if(!g.ok)return g;
 }
 const note=input.note!==undefined?input.note.trim().slice(0,500):a.note;
 const r=await db().prepare("UPDATE course_approvals SET stage=?,faculty_id=?,approved_fee=?,note=?,updated_by=?,updated_at=? WHERE slug=? AND stage=?").bind(next,faculty,fee,note,actor,new Date().toISOString(),slug,a.stage).run();
 if(!r.meta.changes)return no("The approval changed while you were saving. Reload and try again.");
 await auditStmt(actor,"course approval advanced",slug,a.stage,next).run();
 return {ok:true,reason:"",stage:next};
}
/** Moves back (one step, or to an earlier stage). A reason is required and is audited. */
export async function regressStage(actor:string,slug:string,who:Who,reason:string,to?:string):Promise<Gate&{stage?:Stage}>{
 const no=(r:string)=>({ok:false,reason:r});
 if((await programmeOfSlug(slug))===DEFAULT_PROGRAM)return no("STEP courses do not use the approval workflow.");
 if(!(await mayAct(who,slug)))return no("Only the owner or this programme's coordinator can change approval.");
 const a=await getApproval(slug);
 if(!a)return no("This course has no approval record.");
 const why=reason.trim().slice(0,500);
 if(why.length<3)return no("Give a short reason for going back.");
 const i=stageIndex(a.stage),target=to?stageIndex(to):i-1;
 if(target<1||target>=i)return no("There is no earlier stage to go back to.");
 const r=await db().prepare("UPDATE course_approvals SET stage=?,note=?,updated_by=?,updated_at=? WHERE slug=? AND stage=?").bind(stages[target],why,actor,new Date().toISOString(),slug,a.stage).run();
 if(!r.meta.changes)return no("The approval changed while you were saving. Reload and try again.");
 await auditStmt(actor,"course approval moved back",slug,a.stage,stages[target]+": "+why).run();
 return {ok:true,reason:"",stage:stages[target]};
}
/** Records the fee shown on an independent course's announcement as its approved fee (rupees). */
export async function recordAnnouncementFee(actor:string,slug:string,rupees:number){
 if(!Number.isInteger(rupees)||rupees<1||await programmeOfSlug(slug)===DEFAULT_PROGRAM)return false;
 const a=await getApproval(slug);
 if(!a)return false;
 const r=await db().prepare("UPDATE course_approvals SET approved_fee=?,updated_by=?,updated_at=? WHERE slug=?").bind(rupees,actor,new Date().toISOString(),slug).run();
 if(r.meta.changes&&a.approvedFee!==rupees)await auditStmt(actor,"course approved fee recorded",slug,a.approvedFee===null?null:String(a.approvedFee),String(rupees)).run();
 return !!r.meta.changes;
}

/** Why a course's programme cannot change any more (empty list means it can). */
export async function programmeLockReasons(slug:string):Promise<string[]>{
 const d=db(),why:string[]=[];
 const n=async(sql:string,...a:string[])=>{try{return (await d.prepare(sql).bind(...a).first<number>("n"))??0;}catch{return 0;}};
 const apps=await n("SELECT COUNT(*) n FROM applications WHERE slug=?",slug);
 if(apps)why.push(apps+" application(s)");
 const paid=await n("SELECT COUNT(*) n FROM applications WHERE slug=? AND payment_state<>'unpaid'",slug);
 if(paid)why.push(paid+" payment record(s)");
 const certs=await n("SELECT COUNT(*) n FROM learning_records l JOIN applications a ON a.id=l.application_id WHERE a.slug=? AND l.certificate_id IS NOT NULL",slug);
 if(certs)why.push(certs+" certificate(s)");
 const live=await n("SELECT COUNT(*) n FROM course_settings WHERE slug=? AND status='open'",slug)+await n("SELECT COUNT(*) n FROM batch_archive WHERE slug=? AND status='running'",slug);
 if(live)why.push("an active or running batch");
 return why;
}
/** Owner-only, audited, and refused once the course has applications, payments, certificates or an active/running batch. */
export async function reassignProgramme(actor:string,slug:string,program:string,owner:boolean):Promise<Gate>{
 const no=(reason:string)=>({ok:false,reason});
 if(!owner)return no("Only the owner can change a course's programme.");
 if(!(await programmeUsable(program)))return no("Choose an active programme.");
 const from=await programmeOfSlug(slug);
 if(from===program)return {ok:true,reason:""};
 const lock=await programmeLockReasons(slug);
 if(lock.length)return no("The programme cannot change because the course has "+lock.join(", ")+".");
 if(!(await setCourseProgram(actor,slug,program)))return no("The programme could not be saved.");
 await auditStmt(actor,"course programme reassigned",slug,from,program).run();
 if(program!==DEFAULT_PROGRAM){
  const a=await getApproval(slug);
  if(!a)await ensureApproval(actor,slug);
  else if(stageIndex(a.stage)>stageIndex("programme_selected")){
   await db().prepare("UPDATE course_approvals SET stage='programme_selected',updated_by=?,updated_at=? WHERE slug=?").bind(actor,new Date().toISOString(),slug).run();
   await auditStmt(actor,"course approval reset by programme change",slug,a.stage,"programme_selected").run();
  }
 }
 return {ok:true,reason:""};
}
