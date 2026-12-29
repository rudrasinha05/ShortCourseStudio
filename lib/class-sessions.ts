import {batchIsLive,db,isPaidState,lookup,paidStatesSql,type Application} from "./enrollment";
import {CRASH_SLUG} from "./courses";
import {refPattern} from "./form-workflows";
import {notify} from "./student-notifications";import {recordLinkChanges,snapshotLinks} from "./batch-operations";

type Session={day:number;starts_at:string;ends_at:string;live_url:string;replay_url:string};
import {courseDayCount,dayList,validDay} from "./course-days";
// One class link (for example a recurring Webex meeting) can serve every day of a batch. A day's own link wins.
const sharedKey=(slug:string,batch:string)=>"class_link:"+slug+":"+batch;
export async function getSharedClassLink(slug:string,batch:string){
 return (await db().prepare("SELECT value FROM admin_settings WHERE key=?").bind(sharedKey(slug,batch)).first<string>("value"))??"";
}
export async function getClassSessions(slug:string,batch:string,raw=false){
 const [rows,shared]=await Promise.all([db().prepare("SELECT day,starts_at,ends_at,live_url,replay_url FROM class_sessions WHERE slug=? AND batch=? ORDER BY day").bind(slug,batch).all<Session>().then(r=>r.results),getSharedClassLink(slug,batch)]);
const days=dayList(await courseDayCount(slug));
 return days.map(day=>{const r=rows.find(x=>x.day===day)??{day,starts_at:"",ends_at:"",live_url:"",replay_url:""};return raw?r:{...r,live_url:r.live_url||shared};});
}
async function saveSharedClassLink(slug:string,batch:string,url:string){
 if(!safeUrl(url))return false;
 const d=db();
 if(!url){await d.prepare("DELETE FROM admin_settings WHERE key=?").bind(sharedKey(slug,batch)).run();return true;}
 await d.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at").bind(sharedKey(slug,batch),url,new Date().toISOString()).run();
 return true;
}
function localTime(s:string){
 if(!/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s))return false;
 const d=new Date(s+"Z");
 return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,16)===s;
}
export function safeUrl(s:string){
 if(s.length>1500||/[\u0000-\u0020\u007f]/.test(s))return false;
 if(!s)return true;
 try{const url=new URL(s);return url.protocol==="https:"&&!!url.hostname&&!url.username&&!url.password;}
 catch{return false;}
}
export async function saveClassSessions(slug:string,batch:string,val:(key:string)=>string){
 const course=await lookup(slug);
 if(!course||!await batchIsLive(slug,batch))return false;
 const shared=val("sharedLive").trim();
 if(!safeUrl(shared))return false;
 const sessions=dayList(await courseDayCount(slug)).map(day=>({day,start:val("start"+day).trim(),end:val("end"+day).trim(),live:val("live"+day).trim(),replay:val("replay"+day).trim()}));
 if(sessions.some(({start,end,live,replay})=>!safeUrl(live)||!safeUrl(replay)||((start||end||live)&&(!localTime(start)||!localTime(end)||start>=end))))return false;
 const d=db(),before=await snapshotLinks(slug,batch),oldTimes=(await getClassSessions(slug,batch,true)) as Session[];
 await d.batch(sessions.map(({day,start,end,live,replay})=>d.prepare("INSERT INTO class_sessions (slug,batch,day,starts_at,ends_at,live_url,replay_url) SELECT ?,?,?,?,?,?,? WHERE (COALESCE((SELECT batch FROM course_settings WHERE slug=?),'batch-1')=? OR EXISTS(SELECT 1 FROM batch_archive WHERE slug=? AND batch=? AND status='running')) ON CONFLICT(slug,batch,day) DO UPDATE SET starts_at=excluded.starts_at,ends_at=excluded.ends_at,live_url=excluded.live_url,replay_url=excluded.replay_url").bind(slug,batch,day,start,end,live,replay,slug,batch,slug,batch)));
 const saved=await batchIsLive(slug,batch);if(saved&&val("sharedLive")!==undefined)await saveSharedClassLink(slug,batch,shared);if(saved)await recordLinkChanges(slug,batch,before,sessions.map(s=>[s.day,s.live]),"admin");
 if(saved)await import("./batch-tick").then(async m=>{const moved=m.describeTimeChange(oldTimes,sessions.map(s=>({day:s.day,starts_at:s.start,ends_at:s.end})));if(moved.length)await m.announceBatch(slug,batch,"Class time changed","The class schedule was updated. "+moved.slice(0,6).join("; ")+". Check your dashboard calendar.");}).catch(()=>null);
 if(saved)await import("./class-calendar-mail").then(m=>m.mailClassCalendarToBatch(slug,batch)).catch(()=>null);
 return saved;
}
// A faculty member may update only one day of an assigned batch.
export async function saveFacultySession(facultyId:string,slug:string,batch:string,day:string,val:(key:string)=>string){
 if(!validDay(Number(day))||!/^[a-z0-9-]{1,90}$/.test(slug)||!batch||batch.length>30)return false;
 const start=val("start").trim(),end=val("end").trim(),live=val("live").trim(),replay=val("replay").trim();
 if(!safeUrl(live)||!safeUrl(replay)||((start||end||live)&&(!localTime(start)||!localTime(end)||start>=end)))return false;
 const before=await snapshotLinks(slug,batch);const owns="EXISTS (SELECT 1 FROM faculty_assignments a JOIN faculty_profiles f ON f.id=a.faculty_id WHERE a.slug=? AND a.batch=? AND a.faculty_id=? AND f.active=1)";
 const result=await db().prepare("INSERT INTO class_sessions (slug,batch,day,starts_at,ends_at,live_url,replay_url) SELECT ?,?,?,?,?,?,? WHERE "+owns+" ON CONFLICT(slug,batch,day) DO UPDATE SET starts_at=excluded.starts_at,ends_at=excluded.ends_at,live_url=excluded.live_url,replay_url=excluded.replay_url").bind(slug,batch,Number(day),start,end,live,replay,slug,batch,facultyId).run();
 if(result.meta.changes)await recordLinkChanges(slug,batch,before,[[Number(day),live]],"faculty:"+facultyId);return !!result.meta.changes;
}
export async function setClassAccess(id:string,grant:string){
 if(!refPattern.test(id)||(grant!=="yes"&&grant!=="no"))return false;
 const value=grant==="yes"?1:0;
 const result=await db().prepare("UPDATE applications SET class_access=? WHERE id=? AND (?=0 OR (review_state='accepted' AND (slug<>? OR payment_state IN ("+paidStatesSql()+",'waived'))))").bind(value,id,value,CRASH_SLUG).run();
 if(result.meta.changes===1&&value===1){const a=await db().prepare("SELECT student_user_id,slug FROM applications WHERE id=?").bind(id).first<{student_user_id:string|null;slug:string}>();if(a?.student_user_id?.startsWith("student:"))await notify(a.student_user_id.slice(8),"access","Class access granted","You can now see your class timeline, links and materials.","/student?view=courses");}
 return result.meta.changes===1;
}
export const hasClassAccess=(row:Pick<Application,"review_state"|"class_access"|"slug"|"payment_state">)=>row.review_state==="accepted"&&row.class_access===1&&(row.slug!==CRASH_SLUG||isPaidState(row.payment_state)||row.payment_state==="waived")&&(row.payment_state!=="test_paid"||isPaidState("test_paid"));
export function formatClassTime(s:string){
 return new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(s+"+05:30"));
}

// Current India Standard Time as YYYY-MM-DDTHH:mm, for "today’s class" cards.
export const istNow=()=>new Date(Date.now()+5.5*3600*1000).toISOString().slice(0,16);
