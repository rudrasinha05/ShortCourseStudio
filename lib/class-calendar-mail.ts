import {batchIsLive,db,enrolledSql,lookup} from "./enrollment";
import {flagEnabled} from "./feature-flags";
import {sendTransactional,classCalendarEmail} from "./transactional-email";
import {courseCalendarFile} from "./course-calendar";

// The class calendar travels in its own email, and only once every class has a saved date and time.
// It is never built from the batch start text, so nobody gets a calendar for dates that are not announced yet.
type Course=NonNullable<Awaited<ReturnType<typeof lookup>>>;
async function confirmedCalendar(course:Course){
 if(!await flagEnabled(db(),"calendar_ics"))return null;
 return courseCalendarFile(course,{confirmedOnly:true});
}
const attach=(f:{ics:string;filename:string})=>[{filename:f.filename,content:f.ics,contentType:"text/calendar; charset=utf-8; method=PUBLISH"}];
// One student, for example right after a late payment: sends only when the whole schedule is already saved.
export async function mailClassCalendarToStudent(course:Course,email:string,name:string){
 try{
  const cal=await confirmedCalendar(course);
  if(!cal)return false;
  const m=classCalendarEmail({name,course:course.title,batch:course.batch});
  return await sendTransactional(email,m.subject,m.text,attach(cal));
 }catch{return false;}
}
// Whole batch, after an admin saves the class schedule. The same saved schedule is mailed only once.
export async function mailClassCalendarToBatch(slug:string,batch:string){
 try{
  const base=await lookup(slug);
  if(!base||!await batchIsLive(slug,batch))return 0;
  const course={...base,batch};
  const cal=await confirmedCalendar(course);
  if(!cal)return 0;
  const key="calendar_mail:"+slug+":"+batch;
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(cal.ics.replace(/^DTSTAMP:.*$/gm,""))))).map(b=>b.toString(16).padStart(2,"0")).join("");
  const sent=await db().prepare("SELECT value FROM admin_settings WHERE key=?").bind(key).first<string>("value");
  if(sent===digest)return 0;
  const rows=(await db().prepare(`SELECT DISTINCT lower(a.email) AS email,a.name AS name FROM applications a WHERE a.slug=? AND a.batch=? AND ${enrolledSql("a.")} LIMIT 400`).bind(slug,batch).all<{email:string;name:string}>()).results;
  await db().prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at").bind(key,digest,new Date().toISOString()).run();
  let ok=0;
  for(let i=0;i<rows.length;i+=8){
   const results=await Promise.all(rows.slice(i,i+8).map(r=>{const m=classCalendarEmail({name:r.name,course:course.title,batch});return sendTransactional(r.email,m.subject,m.text,attach(cal));}));
   ok+=results.filter(Boolean).length;
  }
  return ok;
 }catch{return 0;}
}
