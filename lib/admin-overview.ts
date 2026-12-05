import {db,enrolledSql,paidStatesSql} from "./enrollment";
import {batchReports} from "./admin-controls";

const ist=(s:string)=>Date.parse(s.length===16?s+":00+05:30":s+"+05:30");
type Session={slug:string;batch:string;day:number;starts_at:string;ends_at:string;live_url:string};

// Everything the admin Overview page shows beyond the basic counts.
export async function overviewData(){
 const d=db(),now=Date.now(),weekAgo=new Date(now-7*86400000).toISOString();
 const [totals,sessions,tests,recent,audit,proposals,withTest,reports]=await Promise.all([
  d.prepare(`SELECT
   (SELECT COUNT(*) FROM applications) AS applications,
   (SELECT COUNT(*) FROM applications WHERE created_at>=?) AS newWeek,
   (SELECT COUNT(*) FROM applications WHERE review_state IN ('submitted','under_review')) AS pending,
   (SELECT COUNT(*) FROM applications WHERE ${enrolledSql()}) AS enrolled,
   (SELECT COALESCE(SUM(amount),0) FROM applications WHERE payment_state IN (${paidStatesSql()})) AS verified,
   (SELECT COUNT(*) FROM student_accounts) AS students,
   (SELECT COUNT(*) FROM faculty_profiles WHERE active=1) AS faculty,
   (SELECT COUNT(*) FROM applicant_support WHERE status='open') AS support`).bind(weekAgo).first<{applications:number;newWeek:number;pending:number;enrolled:number;verified:number;students:number;faculty:number;support:number}>(),
  d.prepare("SELECT slug,batch,day,starts_at,ends_at,live_url FROM class_sessions WHERE starts_at<>'' ORDER BY starts_at LIMIT 300").all<Session>(),
  d.prepare("SELECT COUNT(*) AS taken,AVG(score_percent) AS avg,SUM(CASE WHEN violations>0 THEN 1 ELSE 0 END) AS flagged FROM assessment_attempts").first<{taken:number;avg:number|null;flagged:number|null}>(),
  d.prepare("SELECT id,name,slug,batch,review_state,payment_state,created_at FROM applications ORDER BY created_at DESC LIMIT 6").all<{id:string;name:string;slug:string;batch:string;review_state:string;payment_state:string;created_at:string}>(),
  d.prepare("SELECT id,actor,action,target,created_at FROM admin_audit ORDER BY id DESC LIMIT 6").all<{id:number;actor:string;action:string;target:string;created_at:string}>(),
  d.prepare("SELECT COUNT(*) AS n FROM faculty_proposals WHERE status='submitted'").first<{n:number}>(),
  d.prepare("SELECT slug,batch,day FROM assessments").all<{slug:string;batch:string;day:number}>(),
  batchReports(),
 ]);
 const live:Session[]=[],today:Session[]=[],week:Session[]=[];
 const dayKey=(t:number)=>new Date(t+19800000).toISOString().slice(0,10);
 for(const s of sessions.results){
  const a=ist(s.starts_at),b=s.ends_at?ist(s.ends_at):a+3600000;
  if(Number.isNaN(a))continue;
  if(a<=now&&now<b)live.push(s);
  else if(a>now&&dayKey(a)===dayKey(now))today.push(s);
  else if(a>now&&a<=now+7*86400000)week.push(s);
 }
 const upcoming=[...today,...week];
 const tested=new Set(withTest.results.map(t=>t.slug+"|"+t.batch+"|"+t.day));
 const noLink=upcoming.filter(s=>!s.live_url);
 const noTest=upcoming.filter(s=>!tested.has(s.slug+"|"+s.batch+"|"+s.day));
 return {totals,live,today,week,noLink,noTest,tests,recent:recent.results,audit:audit.results,proposals:proposals?.n??0,reports};
}
