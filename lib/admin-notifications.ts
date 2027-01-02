import {db} from "./enrollment";
import {adminTarget} from "./admin-navigation";

// Admin notification centre. Read-only: it summarises what needs attention and what just happened,
// straight from the existing tables, so it needs no new storage and cannot drift out of date.
export type Attention={key:string;label:string;count:number;href:string};
export type Activity={at:string;kind:string;text:string;href:string};

const n=async(sql:string)=>{try{return (await db().prepare(sql).first<{n:number}>())?.n??0;}catch{return 0;}};
const rows=async<T>(sql:string)=>{try{return (await db().prepare(sql).all<T>()).results??[];}catch{return [] as T[];}};

export async function attentionItems():Promise<Attention[]>{
 const [apps,paid,support,data,refunds,disputes,marks,conduct,proctor,proposals]=await Promise.all([
  n("SELECT COUNT(*) AS n FROM applications WHERE review_state='submitted'"),
  n("SELECT COUNT(*) AS n FROM applications WHERE review_state='submitted' AND payment_state IN ('paid','test_paid')"),
  n("SELECT COUNT(*) AS n FROM applicant_support WHERE status='open'"),
  n("SELECT COUNT(*) AS n FROM student_data_requests WHERE status='requested'"),
  n("SELECT COUNT(*) AS n FROM payment_refunds WHERE status IN ('requested','pending','pending_admin')"),
  n("SELECT COUNT(*) AS n FROM payment_disputes WHERE status='open'"),
  n("SELECT COUNT(*) AS n FROM marks_disputes WHERE status='open'"),
  n("SELECT COUNT(*) AS n FROM conduct_reports WHERE status='open'"),
  n("SELECT COUNT(*) AS n FROM proctoring_flag_reviews WHERE status='pending'"),
  n("SELECT COUNT(*) AS n FROM faculty_proposals WHERE status IN ('submitted','pending')"),
 ]);
 const items:Attention[]=[
  {key:"apps",label:"New applications waiting for review",count:apps,href:"/admin?section=students"},
  {key:"paid",label:"Paid applications not yet reviewed",count:paid,href:"/admin?section=students"},
  {key:"support",label:"Open student support requests",count:support,href:"/admin/support-threads"},
  {key:"data",label:"Student data requests",count:data,href:"/admin/data-requests"},
  {key:"refunds",label:"Refund requests to decide",count:refunds,href:"/admin?section=finance&view=refunds"},
  {key:"disputes",label:"Open payment disputes",count:disputes,href:"/admin?section=finance&view=chargebacks"},
  {key:"marks",label:"Marks disputes",count:marks,href:"/admin?section=academics"},
  {key:"proctor",label:"Proctoring flags to review",count:proctor,href:"/admin?section=academics"},
  {key:"conduct",label:"Conduct reports from instructors",count:conduct,href:"/admin/conduct-reports"},
  {key:"proposals",label:"Instructor course proposals",count:proposals,href:adminTarget("faculty-proposals",{})},
 ];
 return items;
}
export const totalAttention=(a:Attention[])=>a.reduce((s,x)=>s+x.count,0);
export async function attentionTotal(){return totalAttention(await attentionItems());}

export async function recentActivity(limit=40):Promise<Activity[]>{
 const [apps,support,data,disputes,refunds,mail,audit,proposals]=await Promise.all([
  rows<{created_at:string;name:string;slug:string;payment_state:string}>("SELECT created_at,name,slug,payment_state FROM applications ORDER BY created_at DESC LIMIT 15"),
  rows<{created_at:string;application_id:string;type:string}>("SELECT created_at,application_id,type FROM applicant_support ORDER BY created_at DESC LIMIT 10"),
  rows<{created_at:string;kind:string}>("SELECT created_at,kind FROM student_data_requests ORDER BY created_at DESC LIMIT 5"),
  rows<{opened_at:string;status:string}>("SELECT opened_at,status FROM payment_disputes ORDER BY opened_at DESC LIMIT 5"),
  rows<{created_at:string;status:string;kind:string}>("SELECT created_at,status,kind FROM payment_refunds ORDER BY created_at DESC LIMIT 5"),
  rows<{created_at:string;sender:string;subject:string;sent:number;recipients:number}>("SELECT created_at,sender,subject,sent,recipients FROM mail_log ORDER BY created_at DESC LIMIT 5"),
  rows<{created_at:string;actor:string;action:string;target:string}>("SELECT created_at,actor,action,target FROM admin_audit ORDER BY id DESC LIMIT 15"),
  rows<{created_at:string;title:string;status:string}>("SELECT created_at,title,status FROM faculty_proposals ORDER BY created_at DESC LIMIT 10"),
 ]);
 const out:Activity[]=[
  ...apps.map(a=>({at:a.created_at,kind:"Application",text:(a.name||"A student")+" applied for "+a.slug+(a.payment_state==="paid"?" (paid)":""),href:"/admin?section=students"})),
  ...support.map(s=>({at:s.created_at,kind:"Support",text:"New "+s.type+" request on "+s.application_id,href:"/admin/support-threads"})),
  ...data.map(d=>({at:d.created_at,kind:"Data request",text:"Student asked for: "+d.kind,href:"/admin/data-requests"})),
  ...disputes.map(d=>({at:d.opened_at,kind:"Dispute",text:"Payment dispute ("+d.status+")",href:"/admin?section=finance&view=chargebacks"})),
  ...refunds.map(r=>({at:r.created_at,kind:"Refund",text:"Refund "+r.kind+" ("+r.status+")",href:"/admin?section=finance&view=refunds"})),
  ...mail.map(m=>({at:m.created_at,kind:"Mail",text:m.sender+" sent “"+m.subject+"” to "+m.sent+" of "+m.recipients,href:"/admin/mail"})),
  ...proposals.map(p=>({at:p.created_at,kind:"Instructor proposal",text:"Course proposal “"+p.title+"” ("+p.status.replace(/_/g," ")+")",href:adminTarget("faculty-proposals",{})})),
  ...audit.map(a=>({at:a.created_at,kind:"Admin change",text:a.actor+": "+a.action+(a.target?" ("+a.target.slice(0,60)+")":""),href:"/admin?section=reports"})),
 ];
 return out.filter(x=>x.at).sort((a,b)=>b.at<a.at?-1:b.at>a.at?1:0).slice(0,limit);
}

export type PendingApp={id:string;name:string;email:string;slug:string;batch:string;payment_state:string;review_state:string;created_at:string};
export const pendingApplications=()=>rows<PendingApp>("SELECT id,name,email,slug,batch,payment_state,review_state,created_at FROM applications WHERE review_state IN ('submitted','under_review') ORDER BY (payment_state IN ('paid','test_paid')) DESC, created_at DESC LIMIT 25");
