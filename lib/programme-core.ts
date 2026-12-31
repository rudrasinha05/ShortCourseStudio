import {env} from "cloudflare:workers";
import {DEFAULT_PROGRAM,courseProgramLinks,getProgram} from "./programs";

const db=()=>{const d=(env as Cloudflare.Env).DB;if(!d)throw new Error("Missing data binding");return d;};
const audit=(actor:string,action:string,target:string,next:string)=>db().prepare("INSERT INTO admin_audit(actor,action,target,created_at,next) VALUES(?,?,?,?,?)").bind(actor,action,target,new Date().toISOString(),next);

export const INDEPENDENT_PROGRAM="scs-independent";
export const programmeStatuses=["active","inactive","archived"] as const;
export const programmeKinds=["institutional","independent","corporate","certification","other"] as const;
export const facultyCategories=["academic","industry","subject_expert","corporate_trainer","independent_educator","researcher","other"] as const;
export const deliveryModeList=["online","offline","hybrid"] as const;

export type Profile={slug:string;code:string;kind:string;objectives:string;institution:string;logoUrl:string;status:string;ownership:string;coordinatorEmail:string;certificateAuthority:string};
/** Every programme rule lives here, never in code. Missing keys fall back to these defaults. */
export type Policy={minPaid:number;maxCapacity:number;minDays:number;maxDays:number;deliveryModes:string[];facultyCategories:string[];
 externalExperts:boolean;expertApprovalRequired:boolean;demoRequired:boolean;payment:"full_upfront"|"installments";installments:boolean;
 discounts:boolean;attendancePercent:number;certificatePassMark:number;rescheduleAllowed:boolean;notify:boolean;certificateAuthority:string};
export const defaultPolicy:Policy={minPaid:0,maxCapacity:0,minDays:0,maxDays:0,deliveryModes:[...deliveryModeList],facultyCategories:[...facultyCategories],
 externalExperts:false,expertApprovalRequired:true,demoRequired:false,payment:"full_upfront",installments:false,discounts:true,attendancePercent:0,certificatePassMark:0,rescheduleAllowed:true,notify:true,certificateAuthority:"Short Course Studio"};

export async function getProfile(slug:string):Promise<Profile|null>{
 try{
  const r=await db().prepare("SELECT * FROM programme_profiles WHERE slug=?").bind(slug).first<Record<string,string>>();
  if(!r)return (await getProgram(slug))?{slug,code:"",kind:"other",objectives:"",institution:"",logoUrl:"",status:"active",ownership:"",coordinatorEmail:"",certificateAuthority:"Short Course Studio"}:null;
  return {slug,code:r.code,kind:r.kind,objectives:r.objectives,institution:r.institution,logoUrl:r.logo_url,status:r.status,ownership:r.ownership,coordinatorEmail:r.coordinator_email,certificateAuthority:r.certificate_authority};
 }catch{return null;}
}
export async function saveProfile(actor:string,p:Profile){
 if(!/^[a-z][a-z0-9-]{1,39}$/.test(p.slug)||!programmeStatuses.includes(p.status as never)||!programmeKinds.includes(p.kind as never)||p.code.length>12||p.objectives.length>1200||p.institution.length>120||p.ownership.length>120||p.certificateAuthority.length>120||(p.coordinatorEmail&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.coordinatorEmail)))return false;
 const now=new Date().toISOString();
 await db().batch([
  db().prepare("INSERT INTO programme_profiles(slug,code,kind,objectives,institution,logo_url,status,ownership,coordinator_email,certificate_authority,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET code=excluded.code,kind=excluded.kind,objectives=excluded.objectives,institution=excluded.institution,logo_url=excluded.logo_url,status=excluded.status,ownership=excluded.ownership,coordinator_email=excluded.coordinator_email,certificate_authority=excluded.certificate_authority,updated_at=excluded.updated_at")
   .bind(p.slug,p.code.trim().toUpperCase(),p.kind,p.objectives.trim(),p.institution.trim(),p.logoUrl.trim(),p.status,p.ownership.trim(),p.coordinatorEmail.trim().toLowerCase(),p.certificateAuthority.trim()||"Short Course Studio",now),
  audit(actor,"save programme profile",p.slug,p.status),
 ]);
 return true;
}
export async function getPolicy(slug:string):Promise<Policy>{
 try{
  const j=await db().prepare("SELECT json FROM programme_policies WHERE slug=?").bind(slug).first<string>("json");
  return {...defaultPolicy,...(j?JSON.parse(j):{})};
 }catch{return {...defaultPolicy};}
}
/** Saves a full policy as a new version. Existing applicants keep the terms they applied under (see applications), so only new rounds read the new version. */
export async function savePolicy(actor:string,slug:string,input:Partial<Policy>){
 const p={...(await getPolicy(slug)),...input};
 const num=(n:number,max:number)=>Number.isInteger(n)&&n>=0&&n<=max;
 if(!num(p.minPaid,100000)||!num(p.maxCapacity,100000)||!num(p.minDays,365)||!num(p.maxDays,365)||(p.maxCapacity>0&&p.minPaid>p.maxCapacity)||!num(p.attendancePercent,100)||!num(p.certificatePassMark,100)
  ||!p.deliveryModes.every(m=>deliveryModeList.includes(m as never))||!p.facultyCategories.every(m=>facultyCategories.includes(m as never))||!["full_upfront","installments"].includes(p.payment))return false;
 // Independent programmes are always paid in full upfront, whichever caller saves the policy.
 if((p.payment!=="full_upfront"||p.installments)&&(await getProfile(slug))?.kind==="independent")return false;
 const now=new Date().toISOString();
 await db().batch([
  db().prepare("INSERT INTO programme_policies(slug,json,version,updated_by,updated_at) VALUES(?,?,1,?,?) ON CONFLICT(slug) DO UPDATE SET json=excluded.json,version=version+1,updated_by=excluded.updated_by,updated_at=excluded.updated_at").bind(slug,JSON.stringify(p),actor,now),
  audit(actor,"save programme policy",slug,JSON.stringify({minPaid:p.minPaid,maxCapacity:p.maxCapacity})),
 ]);
 return true;
}
/** Programme a course belongs to (STEP when no link is saved, so old courses keep working). */
export async function programmeOfSlug(slug:string){return (await courseProgramLinks()).get(slug)||DEFAULT_PROGRAM;}
export const isIndependent=(programme:string)=>programme!==DEFAULT_PROGRAM;
export async function policyForCourse(slug:string){return getPolicy(await programmeOfSlug(slug));}

/** Programme-scoped authorisation. Owner and full admins pass; a programme coordinator passes only for their own programme. */
export async function coordinatesProgramme(email:string|null|undefined,programme:string){
 if(!email)return false;
 try{return !!(await db().prepare("SELECT 1 x FROM programme_staff WHERE email=? AND programme=? AND active=1").bind(email.trim().toLowerCase(),programme).first());}catch{return false;}
}
export async function setProgrammeStaff(actor:string,email:string,programme:string,role:string,active:boolean){
 const e=email.trim().toLowerCase();
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)||!["coordinator","expert_reviewer","finance"].includes(role)||!(await getProgram(programme)))return false;
 const now=new Date().toISOString();
 await db().batch([
  db().prepare("INSERT INTO programme_staff(email,programme,role,active,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(email,programme) DO UPDATE SET role=excluded.role,active=excluded.active,updated_at=excluded.updated_at").bind(e,programme,role,active?1:0,now),
  audit(actor,"set programme staff",e,programme+":"+role+":"+(active?"on":"off")),
 ]);
 return true;
}
