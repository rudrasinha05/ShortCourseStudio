import {readBatchStart} from "./batch-schedule";
import {canApply,cfg,db,getCourses,lookup} from "./enrollment";
import {CRASH_SLUG,CRASH_TITLE,isCShortCourse,C_LAUNCH_START,C_LAUNCH_SCHEDULE,TRACK_DETAILS} from "./courses";
export {CRASH_SLUG} from "./courses";

const CRASH_BATCH="launch";
const CRASH_PHOTO="/horesh-sir.webp";
export const crashCourse={
 slug:CRASH_SLUG,batch:CRASH_BATCH,title:CRASH_TITLE,
 blurb:"A short-term course in C programming, launching before the regular Short Course Studio catalogue.",
};
const empty={faculty:"",qualification:"",profile:"",photo:"",starts_at:"",timing:"",visible:1};
const crashDefaults={...empty,faculty:"Horesh Sir",qualification:"M.Tech from NSUT, Delhi",profile:"DSA Tech Trainer at GL Bajaj Institute of Technology & Management",photo:CRASH_PHOTO,starts_at:C_LAUNCH_START};
type BannerFields=typeof empty;
type BannerRecord=BannerFields&{slug:string;batch:string};
type SessionStart={slug:string;batch:string;starts_at:string};
const instant=(s:string)=>Date.parse(s+"+05:30");
function dateIsValid(value:string){
 if(!/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))return false;
 const d=new Date(value+"Z");
 return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,16)===value;
}
function photoIsValid(value:string,slug:string){
 if(!value)return true;
 if(slug===CRASH_SLUG&&value===CRASH_PHOTO)return true;
 try{
  const url=new URL(value);
  return url.protocol==="https:"&&!url.username&&!url.password;
 }catch{return false;}
}
function bannerFields(slug:string,saved:BannerFields|null|undefined):BannerFields{
 if(slug!==CRASH_SLUG)return saved??empty;
 return saved?{...saved,photo:saved.photo||crashDefaults.photo,starts_at:saved.starts_at||crashDefaults.starts_at}:crashDefaults;
}
export async function getBannerFields(slug:string,batch:string):Promise<BannerFields>{
 const saved=cfg.DB?await db().prepare("SELECT faculty,qualification,profile,photo,starts_at,timing,visible FROM course_banners WHERE slug=? AND batch=?").bind(slug,batch).first<BannerFields>():null;
 return bannerFields(slug,saved);
}
export async function saveBanner(slug:string,batch:string,val:(key:string)=>string){
 const actualBatch=slug===CRASH_SLUG?CRASH_BATCH:(await lookup(slug))?.batch;
 if(!actualBatch||actualBatch!==batch)return false;
 const faculty=val("faculty").trim(),qualification=val("qualification").trim(),profile=val("profile").trim(),photo=val("photo").trim(),start=val("startsAt").trim(),timing=val("timing").trim();
 if(faculty.length>100||qualification.length>150||profile.length>180||photo.length>1500||timing.length>180||!photoIsValid(photo,slug)||(start&&!dateIsValid(start)))return false;
 const visible=val("visible")==="yes"?1:0;
 await db().prepare("INSERT INTO course_banners (slug,batch,faculty,qualification,profile,photo,starts_at,timing,visible) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(slug,batch) DO UPDATE SET faculty=excluded.faculty,qualification=excluded.qualification,profile=excluded.profile,photo=excluded.photo,starts_at=excluded.starts_at,timing=excluded.timing,visible=excluded.visible").bind(slug,batch,faculty,qualification,profile,photo,start,timing,visible).run();
 return true;
}
type Courses=Awaited<ReturnType<typeof getCourses>>;
export async function getUpcomingBanners(courses:Courses,now=Date.now(),includeCatalogue=false,includePast=false){
 const [records,starts]=cfg.DB?await Promise.all([
  db().prepare("SELECT * FROM course_banners").all<BannerRecord>(),
  db().prepare("SELECT slug,batch,MIN(starts_at) AS starts_at FROM class_sessions WHERE starts_at <> '' GROUP BY slug,batch").all<SessionStart>()
 ]):[{results:[] as BannerRecord[]},{results:[] as SessionStart[]}];
 const cCourse=courses.find(c=>c.slug===CRASH_SLUG);
 const available=[...(cCourse?[{...crashCourse,title:cCourse.title,crash:true,status:cCourse?.status??"soon",mode:cCourse?.mode??"",schedule:cCourse?.schedule??"",intakePaused:cCourse.intakePaused,intakeConstraint:cCourse.intakeConstraint}]:[]),...courses.filter(c=>(includePast||c.status!=="closed")&&!isCShortCourse(c.slug)).map(c=>({...c,crash:false}))];
 const valid=available.flatMap(course=>{
  const saved=records.results.find(r=>r.slug===course.slug&&r.batch===course.batch);
  const f=bannerFields(course.slug,saved);
  if(!f.visible)return [];
  const original=courses.find(c=>c.slug===course.slug)!;
  const batchStart=original.schedule===C_LAUNCH_SCHEDULE?"":readBatchStart(original.schedule);
  const start=starts.results.find(s=>s.slug===course.slug&&s.batch===original.batch)?.starts_at||batchStart||f.starts_at||"";
  if(start&&!dateIsValid(start))return [];
  // A batch that has already begun leaves the slideshow, except the launch course while it still takes applications.
  const started=!!start&&instant(start)<=now;
  if(!includePast&&started&&!(course.crash&&canApply(original)))return [];
  const spotlight=(includePast&&(original.status==="closed"||started&&!canApply(original)))||(!start&&!course.crash&&!saved);
  if(spotlight&&!includeCatalogue)return [];
  const data=TRACK_DETAILS[original.track];
  const assigned=original.facultyProfile;
  const changedInstructor=assigned&&f.faculty.trim()!==assigned.name.trim();
  return [{...course,...f,faculty:assigned?.name||f.faculty||original.instructor||"",
   ...(changedInstructor?{qualification:assigned.qualification,profile:"",photo:""}:{}),start,started,when:start?instant(start):Infinity,
   track:original.track,tag:data.tag,trackLabel:data.label,exclusive:!!original.exclusive,spotlight}];
 });
 const announcements=valid.filter(x=>!x.spotlight).sort((a,b)=>(a.when-b.when)||(Number(b.crash)-Number(a.crash))||a.title.localeCompare(b.title));
 if(!includeCatalogue)return announcements;
 const seen=new Set(announcements.map(x=>x.track));
 const spotlights=valid.filter(x=>x.spotlight);
 const diverse=spotlights.filter(x=>{if(seen.has(x.track))return false;seen.add(x.track);return true;});
 const diverseSlugs=new Set(diverse.map(x=>x.slug));
 return [...announcements,...diverse,...spotlights.filter(x=>!diverseSlugs.has(x.slug))];
}
export function bannerStart(value:string){
 return new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(instant(value))+" IST";
}
