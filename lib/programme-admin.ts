import {db,getCourses} from "./enrollment";
import {DEFAULT_PROGRAM,getPrograms,programColourOk,programSlugOk,saveProgram,type Program} from "./programs";
import {deliveryModeList,facultyCategories,getPolicy,getProfile,programmeKinds,programmeStatuses,saveProfile,savePolicy,type Policy,type Profile} from "./programme-core";

export type Res={ok:true;message:string}|{ok:false;error:string};
const ok=(message:string):Res=>({ok:true,message}),no=(error:string):Res=>({ok:false,error});
const STEP_MSG="STEP is managed from the existing catalogue controls and is not changed here.";
const emailOk=(s:string)=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s);
const logoOk=(s:string)=>!s||(s.length<=500&&/^(https:\/\/[^\s]+|\/[^\s/][^\s]*)$/.test(s));
const audit=(actor:string,action:string,target:string,next:string)=>db().prepare("INSERT INTO admin_audit(actor,action,target,created_at,next) VALUES(?,?,?,?,?)").bind(actor,action,target,new Date().toISOString(),next);

export type ProgrammeInput={name:string;slug:string;code:string;kind:string;tagline:string;description:string;objectives:string;institution:string;audience:string;logoUrl:string;ownership:string;coordinatorEmail:string;certificateAuthority:string;colour:string;visible:boolean};

function checkInput(i:ProgrammeInput):string|null{
 const name=i.name.trim();
 if(name.length<2||name.length>60)return "Programme name must be 2 to 60 characters.";
 if(!programSlugOk(i.slug))return "Slug must start with a letter and use lowercase letters, numbers and hyphens (2 to 40 characters).";
 if(!programmeKinds.includes(i.kind as never))return "Choose a valid programme kind.";
 if(i.code.length>12)return "Code can be at most 12 characters.";
 if(i.tagline.length>120||i.audience.length>120)return "Tagline and audience can be at most 120 characters.";
 if(i.description.length>600)return "Description can be at most 600 characters.";
 if(i.objectives.length>1200)return "Objectives can be at most 1200 characters.";
 if(i.institution.length>120||i.ownership.length>120||i.certificateAuthority.length>120)return "Institution, ownership and certificate authority can be at most 120 characters.";
 if(i.coordinatorEmail&&!emailOk(i.coordinatorEmail.trim()))return "Coordinator email is not valid.";
 if(!logoOk(i.logoUrl.trim()))return "Logo must be an https:// link or a path on this site.";
 if(!programColourOk(i.colour))return "Colour must look like #1d4ed8.";
 return null;
}

export async function programmeCodeTaken(code:string,exceptSlug:string){
 if(!code)return false;
 return !!(await db().prepare("SELECT 1 x FROM programme_profiles WHERE upper(code)=? AND slug<>?").bind(code.trim().toUpperCase(),exceptSlug).first().catch(()=>null));
}

/** Creates a programme (hidden from the public pages unless `visible`), its profile and a default policy. */
export async function createProgramme(actor:string,i:ProgrammeInput):Promise<Res>{
 const slug=i.slug.trim().toLowerCase(),err=checkInput({...i,slug});
 if(err)return no(err);
 if(slug===DEFAULT_PROGRAM)return no(STEP_MSG);
 if((await getPrograms()).some(p=>p.slug===slug))return no("A programme with this slug already exists.");
 if(await programmeCodeTaken(i.code,slug))return no("This programme code is already used.");
 const saved=await saveProgram(actor,{slug,name:i.name,tagline:i.tagline,description:i.description,audience:i.audience,stageOrder:100,colour:i.colour,glb:false,visible:i.visible});
 if(!saved)return no("The programme could not be saved. Check the details.");
 const profile:Profile={slug,code:i.code,kind:i.kind,objectives:i.objectives,institution:i.institution,logoUrl:i.logoUrl,status:"active",ownership:i.ownership,coordinatorEmail:i.coordinatorEmail,certificateAuthority:i.certificateAuthority||"Short Course Studio"};
 if(!await saveProfile(actor,profile))return no("The programme profile could not be saved.");
 await savePolicy(actor,slug,{certificateAuthority:profile.certificateAuthority});
 await audit(actor,"create programme",slug,i.name.trim()).run();
 return ok("Programme created.");
}

/** Full admins edit everything; a coordinator may only change the descriptive fields of their own programme. */
export async function updateProgramme(actor:string,slug:string,i:ProgrammeInput,scope:"admin"|"coordinator"):Promise<Res>{
 if(slug===DEFAULT_PROGRAM)return no(STEP_MSG);
 const program=(await getPrograms()).find(p=>p.slug===slug),profile=await getProfile(slug);
 if(!program||!profile)return no("Programme not found.");
 const next:ProgrammeInput=scope==="admin"?{...i,slug}:{
  name:program.name,slug,code:profile.code,kind:profile.kind,colour:program.colour,visible:program.visible,ownership:profile.ownership,coordinatorEmail:profile.coordinatorEmail,certificateAuthority:profile.certificateAuthority,
  tagline:i.tagline,description:i.description,objectives:i.objectives,institution:i.institution,audience:i.audience,logoUrl:i.logoUrl};
 const err=checkInput(next);
 if(err)return no(err);
 if(await programmeCodeTaken(next.code,slug))return no("This programme code is already used.");
 if(scope==="admin"&&next.kind!==profile.kind&&next.kind==="independent"){
  const pol=await getPolicy(slug);
  if(pol.payment!=="full_upfront"||pol.installments)return no("Independent programmes need full upfront payment. Change the payment rule in the policy first.");
 }
 if(!await saveProgram(actor,{slug,name:next.name,tagline:next.tagline,description:next.description,audience:next.audience,stageOrder:program.stageOrder,colour:next.colour,glb:program.glb,visible:next.visible}))return no("The programme could not be saved. Check the details.");
 if(!await saveProfile(actor,{slug,code:next.code,kind:next.kind,objectives:next.objectives,institution:next.institution,logoUrl:next.logoUrl,status:profile.status,ownership:next.ownership,coordinatorEmail:next.coordinatorEmail,certificateAuthority:next.certificateAuthority||"Short Course Studio"}))return no("The programme profile could not be saved.");
 if(next.certificateAuthority&&next.certificateAuthority!==profile.certificateAuthority)await savePolicy(actor,slug,{certificateAuthority:next.certificateAuthority});
 return ok("Programme saved.");
}

/** Activate, deactivate or archive. Nothing is ever deleted; an inactive or archived programme is hidden from public pages and takes no new courses. */
export async function setProgrammeStatus(actor:string,slug:string,status:string):Promise<Res>{
 if(slug===DEFAULT_PROGRAM)return no(STEP_MSG);
 if(!programmeStatuses.includes(status as never))return no("Unknown status.");
 const program=(await getPrograms()).find(p=>p.slug===slug),profile=await getProfile(slug);
 if(!program||!profile)return no("Programme not found.");
 if(profile.status===status)return no("The programme is already "+status+".");
 if(!await saveProfile(actor,{...profile,status}))return no("The status could not be saved.");
 if(status!=="active"&&program.visible)await saveProgram(actor,{...program,visible:false});
 await audit(actor,"set programme status",slug,profile.status+" -> "+status).run();
 return ok("Programme is now "+status+".");
}

export type PolicyForm={get(k:string):string|null;getAll(k:string):string[]};
const wholeNumber=(s:string|null)=>{const t=(s??"").trim();return t===""?0:/^\d{1,6}$/.test(t)?Number(t):NaN;};
/** Reads the policy form. Returns an error text, or the policy fields. */
export function policyFromForm(f:PolicyForm):{error:string}|{policy:Omit<Policy,"certificateAuthority">}{
 const on=(k:string)=>f.get(k)==="yes";
 const p:Omit<Policy,"certificateAuthority">={
  minPaid:wholeNumber(f.get("minPaid")),maxCapacity:wholeNumber(f.get("maxCapacity")),minDays:wholeNumber(f.get("minDays")),maxDays:wholeNumber(f.get("maxDays")),
  deliveryModes:f.getAll("deliveryModes"),facultyCategories:f.getAll("facultyCategories"),externalExperts:on("externalExperts"),expertApprovalRequired:on("expertApprovalRequired"),demoRequired:on("demoRequired"),
  payment:f.get("payment")==="installments"?"installments":"full_upfront",installments:on("installments"),discounts:on("discounts"),
  attendancePercent:wholeNumber(f.get("attendancePercent")),certificatePassMark:wholeNumber(f.get("certificatePassMark")),rescheduleAllowed:on("rescheduleAllowed"),notify:on("notify")};
 for(const [k,v] of Object.entries({minPaid:p.minPaid,maxCapacity:p.maxCapacity,minDays:p.minDays,maxDays:p.maxDays,attendancePercent:p.attendancePercent,certificatePassMark:p.certificatePassMark}))if(Number.isNaN(v))return {error:"Enter whole numbers only for "+k+"."};
 return {policy:p};
}

/** Validates then saves a policy as a new version. Only new rounds read it; existing applications keep the terms they applied under. */
export async function savePolicyChecked(actor:string,slug:string,input:Omit<Policy,"certificateAuthority">):Promise<Res>{
 if(slug===DEFAULT_PROGRAM)return no(STEP_MSG);
 const profile=await getProfile(slug);
 if(!profile||!(await getPrograms()).some(p=>p.slug===slug))return no("Programme not found.");
 const p=input;
 if(p.maxCapacity>0&&p.minPaid>p.maxCapacity)return no("Minimum paid enrolments cannot be more than the maximum capacity.");
 if(p.maxDays>0&&p.minDays>p.maxDays)return no("Minimum course days cannot be more than the maximum.");
 if(p.attendancePercent>100||p.certificatePassMark>100)return no("Attendance and pass mark are percentages from 0 to 100.");
 if(!p.deliveryModes.length||!p.deliveryModes.every(m=>deliveryModeList.includes(m as never)))return no("Choose at least one valid delivery mode.");
 if(!p.facultyCategories.length||!p.facultyCategories.every(m=>facultyCategories.includes(m as never)))return no("Choose at least one valid instructor category.");
 if((p.payment==="installments")!==p.installments)return no("Payment must be either full upfront with installments off, or installments with installments on.");
 if(profile.kind==="independent"&&(p.payment!=="full_upfront"||p.installments))return no("Installments are disabled for independent programmes. Payment is full upfront.");
 if(!await savePolicy(actor,slug,{...p,certificateAuthority:profile.certificateAuthority}))return no("The policy could not be saved. Check the numbers.");
 return ok("Policy saved as a new version. It applies to new rounds only; existing applicants keep their terms.");
}

export type ProgrammeSummary={program:Program;profile:Profile;courses:number};
export async function programmeSummaries(only?:string[]):Promise<ProgrammeSummary[]>{
 const [programs,all]=await Promise.all([getPrograms(),getCourses().catch(()=>[])]);
 const live=all.filter(c=>c.visibility!=="deleted");
 const out:ProgrammeSummary[]=[];
 for(const program of programs){
  if(only&&!only.includes(program.slug))continue;
  const profile=await getProfile(program.slug);
  if(!profile)continue;
  out.push({program,profile,courses:live.filter(c=>(c.program||DEFAULT_PROGRAM)===program.slug).length});
 }
 return out;
}

export type ProgrammeDetail={program:Program;profile:Profile;policy:Policy;policyMeta:{version:number;updatedBy:string;updatedAt:string}|null;
 courses:{slug:string;title:string;batch:string;status:string;visibility:string}[];faculty:{id:string;name:string;email:string;courses:string[]}[];staff:{email:string;role:string;active:boolean}[]};
export async function programmeDetail(slug:string):Promise<ProgrammeDetail|null>{
 const program=(await getPrograms()).find(p=>p.slug===slug),profile=await getProfile(slug);
 if(!program||!profile)return null;
 const d=db();
 const [policy,meta,all,staff]=await Promise.all([
  getPolicy(slug),
  d.prepare("SELECT version,updated_by,updated_at FROM programme_policies WHERE slug=?").bind(slug).first<{version:number;updated_by:string;updated_at:string}>().catch(()=>null),
  getCourses().catch(()=>[]),
  d.prepare("SELECT email,role,active FROM programme_staff WHERE programme=? ORDER BY active DESC,role,email").bind(slug).all<{email:string;role:string;active:number}>().then(r=>r.results).catch(()=>[]),
 ]);
 const courses=all.filter(c=>c.visibility!=="deleted"&&(c.program||DEFAULT_PROGRAM)===slug).map(c=>({slug:c.slug,title:c.title,batch:c.batch,status:c.status,visibility:c.visibility??"published"}));
 const slugs=new Set(courses.map(c=>c.slug)),byFaculty=new Map<string,{id:string;name:string;email:string;courses:Set<string>}>();
 const assigned=await d.prepare("SELECT f.id,f.name,f.email,a.slug FROM faculty_assignments a JOIN faculty_profiles f ON f.id=a.faculty_id").all<{id:string;name:string;email:string;slug:string}>().then(r=>r.results).catch(()=>[]);
 const approved=await d.prepare("SELECT f.id,f.name,f.email,a.slug FROM course_approvals a JOIN faculty_profiles f ON f.id=a.faculty_id WHERE a.faculty_id<>''").all<{id:string;name:string;email:string;slug:string}>().then(r=>r.results).catch(()=>[]);
 for(const r of [...assigned,...approved])if(slugs.has(r.slug)){const e=byFaculty.get(r.id)??{id:r.id,name:r.name,email:r.email,courses:new Set<string>()};e.courses.add(r.slug);byFaculty.set(r.id,e);}
 return {program,profile,policy,policyMeta:meta?{version:meta.version,updatedBy:meta.updated_by,updatedAt:meta.updated_at}:null,courses,
  faculty:[...byFaculty.values()].map(f=>({...f,courses:[...f.courses]})),staff:staff.map(s=>({email:s.email,role:s.role,active:!!s.active}))};
}
