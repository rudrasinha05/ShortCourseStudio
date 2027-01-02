import {env} from "cloudflare:workers";

const db=()=>{const d=(env as Cloudflare.Env).DB;if(!d)throw new Error("Missing data binding");return d;};

// A programme is a named stream of courses for one audience (for example STEP for B.Tech students).
// Every course belongs to exactly one programme; a course with no saved link belongs to STEP.
export type Program={slug:string;name:string;tagline:string;description:string;audience:string;stageOrder:number;colour:string;glb:boolean;visible:boolean};
export const DEFAULT_PROGRAM="step";
export const STEP_PROGRAM:Program={slug:"step",name:"STEP",tagline:"Skill Training and Enhancement Program",description:"Instructor-led, industry-aligned certification courses with hands-on training and CodeChef-verified assessments.",audience:"B.Tech students",stageOrder:50,colour:"#0f766e",glb:true,visible:true};
export const programSlugOk=(s:string)=>/^[a-z][a-z0-9-]{1,39}$/.test(s);
export const programColourOk=(s:string)=>/^#[0-9a-fA-F]{6}$/.test(s);
type Row={slug:string;name:string;tagline:string;description:string;audience:string;stage_order:number;colour:string;glb:number;visible:number};
const fromRow=(r:Row):Program=>({slug:r.slug,name:r.name,tagline:r.tagline,description:r.description,audience:r.audience,stageOrder:r.stage_order,colour:r.colour,glb:!!r.glb,visible:!!r.visible});

/** Every programme, earliest stage first. Falls back to STEP alone if the table is missing. */
export async function getPrograms():Promise<Program[]>{
 try{
  const rows=(await db().prepare("SELECT * FROM programs ORDER BY stage_order,name").all<Row>()).results.map(fromRow);
  return rows.length?rows:[STEP_PROGRAM];
 }catch{return [STEP_PROGRAM];}
}
export const visiblePrograms=async()=>(await getPrograms()).filter(p=>p.visible);
export async function getProgram(slug:string){return (await getPrograms()).find(p=>p.slug===slug)??(slug===DEFAULT_PROGRAM?STEP_PROGRAM:undefined);}
/** Course slug to programme slug, for every course that has an explicit link. */
export async function courseProgramLinks():Promise<Map<string,string>>{
 try{return new Map((await db().prepare("SELECT slug,program FROM course_programs").all<{slug:string;program:string}>()).results.map(r=>[r.slug,r.program]));}
 catch{return new Map();}
}
export const programOfCourse=(c:{program?:string}|undefined)=>c?.program||DEFAULT_PROGRAM;
export const programName=(programs:Program[],slug?:string)=>programs.find(p=>p.slug===(slug||DEFAULT_PROGRAM))?.name??"STEP";

export async function saveProgram(actor:string,p:{slug:string;name:string;tagline:string;description:string;audience:string;stageOrder:number;colour:string;glb:boolean;visible:boolean}){
 const name=p.name.trim(),tagline=p.tagline.trim(),description=p.description.trim(),audience=p.audience.trim();
 if(!programSlugOk(p.slug)||name.length<2||name.length>60||tagline.length>120||description.length>600||audience.length>120||!programColourOk(p.colour)||!Number.isFinite(p.stageOrder))return false;
 const d=db(),now=new Date().toISOString();
 await d.batch([
  d.prepare("INSERT INTO programs(slug,name,tagline,description,audience,stage_order,colour,glb,visible,created_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET name=excluded.name,tagline=excluded.tagline,description=excluded.description,audience=excluded.audience,stage_order=excluded.stage_order,colour=excluded.colour,glb=excluded.glb,visible=excluded.visible")
   .bind(p.slug,name,tagline,description,audience,Math.trunc(p.stageOrder),p.colour,p.glb?1:0,p.visible?1:0,now),
  d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,next) VALUES(?,?,?,?,?)").bind(actor,"save program",p.slug,now,name),
 ]);
 return true;
}
/** Moves one course into a programme. The programme must exist. */
export async function setCourseProgram(actor:string,slug:string,program:string){
 const d=db();
 if(!(await getPrograms()).some(p=>p.slug===program))return false;
 // Inactive or archived programmes keep their history but cannot take new courses.
 if(program!==DEFAULT_PROGRAM){
  const st=await d.prepare("SELECT status FROM programme_profiles WHERE slug=?").bind(program).first<string>("status").catch(()=>null);
  const already=await d.prepare("SELECT 1 x FROM course_programs WHERE slug=? AND program=?").bind(slug,program).first().catch(()=>null);
  if(st&&st!=="active"&&!already)return false;
 }
 const now=new Date().toISOString();
 await d.batch([
  d.prepare("INSERT INTO course_programs(slug,program) VALUES(?,?) ON CONFLICT(slug) DO UPDATE SET program=excluded.program").bind(slug,program),
  d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,next) VALUES(?,?,?,?,?)").bind(actor,"set course program",slug,now,program),
 ]);
 return true;
}

/** Subject (track) overrides saved by admin. Falls back to the track the course was created with. */
export async function courseSubjectLinks():Promise<Map<string,string>>{
 try{return new Map((await db().prepare("SELECT slug,track FROM course_subjects").all<{slug:string;track:string}>()).results.map(r=>[r.slug,r.track]));}
 catch{return new Map();}
}
export async function setCourseSubject(actor:string,slug:string,track:string){
 const {TRACKS}=await import("./courses");
 if(!(TRACKS as readonly string[]).includes(track))return false;
 const d=db(),now=new Date().toISOString();
 await d.batch([
  d.prepare("INSERT INTO course_subjects(slug,track) VALUES(?,?) ON CONFLICT(slug) DO UPDATE SET track=excluded.track").bind(slug,track),
  d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,next) VALUES(?,?,?,?,?)").bind(actor,"set course subject",slug,now,track),
 ]);
 return true;
}
