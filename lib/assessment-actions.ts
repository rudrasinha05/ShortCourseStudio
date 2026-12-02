import {db,lookup} from "./enrollment";
import {saveAssessment,resetAttempt} from "./assessments";
import type {Faculty} from "./portals";
import {audit} from "./admin-controls";

type Reader=(name:string)=>string;
// Faculty edit tests only for batches assigned to them.
export async function saveFacultyAssessment(faculty:Faculty,slug:string,batch:string,day:string,title:string,questions:string,pass:string,minutes="30"){
 if(slug.length>90||batch.length>30)return false;
 const owns=await db().prepare("SELECT 1 AS ok FROM faculty_assignments a JOIN faculty_profiles f ON f.id=a.faculty_id WHERE a.slug=? AND a.batch=? AND a.faculty_id=? AND f.active=1").bind(slug,batch,faculty.id).first();
 return owns?saveAssessment(slug,batch,day,title,questions,pass,minutes):false;
}
export async function saveAdminAssessment(_actor:string,val:Reader){
 const slug=val("slug"),batch=val("batch"),c=await lookup(slug);
 if(!c||c.batch!==batch)return false;
 const ok=await saveAssessment(slug,batch,val("day"),val("title"),val("questions"),val("pass"),val("minutes"));
 if(ok)await audit(_actor,"save day test",slug+"/"+batch+"/day"+val("day"));
 return ok;
}
export async function resetAdminAttempt(_actor:string,val:Reader){
 const id=val("id"),day=Number(val("day"));
 return Number.isInteger(day)&&day>=1&&day<=5&&id.length<80?resetAttempt(id,day):false;
}
