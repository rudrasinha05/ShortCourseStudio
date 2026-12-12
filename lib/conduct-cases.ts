// Scenarios C: confidential conduct and complaint log (flag `conduct_cases`, default OFF). Administrators only.
// The audit log records only the case id, never the complaint text.
import {db} from "./enrollment";

export const SUBJECT_KINDS=["student","staff","faculty"] as const;
export const CASE_STATUSES=["open","investigating","closed"] as const;
export type ConductCase={id:string;subject_kind:string;subject_ref:string;summary:string;status:string;outcome:string;opened_by:string;created_at:string;updated_at:string};
const clip=(v:string,n:number)=>v.replace(/\s+/g," ").trim().slice(0,n);

export const listConductCases=async(limit=100)=>(await db().prepare("SELECT id,subject_kind,subject_ref,summary,status,outcome,opened_by,created_at,updated_at FROM conduct_cases ORDER BY CASE status WHEN 'closed' THEN 1 ELSE 0 END,created_at DESC LIMIT ?").bind(Math.max(1,Math.min(200,limit))).all<ConductCase>()).results;

export async function openConductCase(actor:string,input:{kind:string;subject:string;summary:string}):Promise<{ok:true;id:string}|{ok:false;error:string}>{
 const kind=(SUBJECT_KINDS as readonly string[]).includes(input.kind)?input.kind:"",subject=clip(input.subject,254),summary=clip(input.summary,2000);
 if(!kind)return {ok:false,error:"Choose who the case is about."};
 if(subject.length<3)return {ok:false,error:"Enter the person's name or email."};
 if(summary.length<10)return {ok:false,error:"Write a short summary of at least 10 characters."};
 const id="cc_"+crypto.randomUUID().replace(/-/g,"").slice(0,20),now=new Date().toISOString(),d=db();
 await d.batch([
  d.prepare("INSERT INTO conduct_cases(id,subject_kind,subject_ref,summary,status,outcome,opened_by,created_at,updated_at) VALUES(?,?,?,?,'open','',?,?,?)").bind(id,kind,subject,summary,actor,now,now),
  d.prepare("INSERT INTO admin_audit(actor,action,target,created_at) VALUES(?,?,?,?)").bind(actor,"open conduct case","conduct-case:"+id,now),
 ]);
 return {ok:true,id};
}

export async function updateConductCase(actor:string,id:string,status:string,rawOutcome:string):Promise<{ok:true}|{ok:false;error:string}>{
 if(!/^cc_[a-f0-9]{20}$/.test(id))return {ok:false,error:"Unknown case."};
 if(!(CASE_STATUSES as readonly string[]).includes(status))return {ok:false,error:"Unknown status."};
 const outcome=clip(rawOutcome,1000);
 if(status==="closed"&&outcome.length<5)return {ok:false,error:"Write the outcome before closing a case."};
 const d=db(),now=new Date().toISOString();
 const [w]=await d.batch([
  d.prepare("UPDATE conduct_cases SET status=?,outcome=?,updated_at=? WHERE id=?").bind(status,outcome,now,id),
  d.prepare("INSERT INTO admin_audit(actor,action,target,created_at) SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM conduct_cases WHERE id=?)").bind(actor,"update conduct case ("+status+")","conduct-case:"+id,now,id),
 ]);
 return w.meta.changes?{ok:true}:{ok:false,error:"Unknown case."};
}
