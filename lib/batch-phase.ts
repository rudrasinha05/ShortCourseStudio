// Pure rules for where a batch is in its life. No database here, so every rule is unit tested.
// Two separate meters: the batch phase (its life) and the admission state (can new people join now).

export const BATCH_EXTRAS_PREFIX="batch-plus:";
export const batchExtrasKey=(slug:string,batch:string)=>BATCH_EXTRAS_PREFIX+slug+":"+batch;
export const ARCHIVE_AFTER_DAYS=90;
export const LATE_PASS_HOURS=48;
export const WAITLIST_OFFER_HOURS=24;

export type LatePass={h:string;email:string;exp:string;app?:string};
export type BatchExtras={
 opensAt?:string;       // ISO time. Admission opens by itself at this time.
 minStudents?:number;   // Needed to run. Admin is alerted when the deadline is near and fewer are enrolled.
 attendanceMin?:number; // Percent of class days a student must attend to earn the certificate.
 completedAt?:string;   // Set when the batch is marked completed. Locks settings.
 cancelledAt?:string;
 passes?:LatePass[];
 lateApps?:string[];    // Applications admitted after the deadline.
};

const iso=(v:unknown)=>typeof v==="string"&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():undefined;
const pct=(v:unknown)=>typeof v==="number"&&Number.isInteger(v)&&v>=1&&v<=100?v:undefined;
export function parseExtras(raw:string|null|undefined):BatchExtras{
 if(!raw)return {};
 let j:Record<string,unknown>;
 try{const p=JSON.parse(raw);if(!p||typeof p!=="object"||Array.isArray(p))return {};j=p as Record<string,unknown>;}catch{return {};}
 const out:BatchExtras={};
 const o=iso(j.opensAt);if(o)out.opensAt=o;
 if(typeof j.minStudents==="number"&&Number.isInteger(j.minStudents)&&j.minStudents>=1&&j.minStudents<=100000)out.minStudents=j.minStudents;
 const a=pct(j.attendanceMin);if(a)out.attendanceMin=a;
 const c=iso(j.completedAt);if(c)out.completedAt=c;
 const x=iso(j.cancelledAt);if(x)out.cancelledAt=x;
 if(Array.isArray(j.passes))out.passes=j.passes.flatMap(p=>{
  const q=p as Record<string,unknown>;
  return typeof q?.h==="string"&&typeof q.email==="string"&&iso(q.exp)?[{h:q.h,email:q.email,exp:iso(q.exp)!,...(typeof q.app==="string"?{app:q.app}:{})}]:[];
 }).slice(-200);
 if(Array.isArray(j.lateApps))out.lateApps=j.lateApps.filter((x):x is string=>typeof x==="string").slice(-500);
 return out;
}

export type PhaseInput={status:string;startAt?:number;intakePaused?:boolean;intakeConstraint?:string|null;visibility?:string};
export type Phase="draft"|"scheduled"|"running"|"completed"|"archived"|"cancelled";
export type Admission="not-yet-open"|"open"|"closed"|"full"|"paused";

const day=86400000;

export function batchPhase(c:PhaseInput,x:BatchExtras,now:number):Phase{
 if(x.cancelledAt)return "cancelled";
 if(x.completedAt)return now>=Date.parse(x.completedAt)+ARCHIVE_AFTER_DAYS*day?"archived":"completed";
 if(c.visibility&&c.visibility!=="published")return "draft";
 if(c.startAt!==undefined&&Number.isFinite(c.startAt)&&c.startAt<=now&&c.status!=="soon")return "running";
 return "scheduled";
}
export function admissionState(c:PhaseInput,x:BatchExtras):Admission{
 if(x.cancelledAt||x.completedAt)return "closed";
 if(c.intakePaused)return "paused";
 if(c.status==="closed")return "closed";
 if(c.status==="soon")return "not-yet-open";
 if(c.intakeConstraint==="deadline")return "closed";
 if(c.intakeConstraint==="full")return "full";
 return "open";
}
// A batch the admin saved as "soon" opens by itself once its opening time arrives. Never reopens a closed batch.
export const autoOpens=(savedStatus:string,x:BatchExtras,now:number)=>savedStatus==="soon"&&!!x.opensAt&&Date.parse(x.opensAt)<=now&&!x.completedAt&&!x.cancelledAt;

export const isLocked=(x:BatchExtras)=>!!x.completedAt;

// Minimum-students warning: only inside the last 3 days before the deadline (or after it).
export function minStudentsAlert(x:BatchExtras,enrolled:number,closesAt:string,now:number){
 if(!x.minStudents||enrolled>=x.minStudents||x.completedAt||x.cancelledAt)return null;
 const close=closesAt?Date.parse(closesAt):NaN;
 if(!Number.isFinite(close)||close-now>3*day)return null;
 return close<=now?"deadline-passed" as const:"deadline-near" as const;
}

// Certificate attendance rule. No rule means everyone is eligible.
export function attendanceEligibility(attended:number,total:number,min?:number){
 if(!min||total<=0)return {eligible:true,percent:total>0?Math.round(attended*100/total):0,min:min??0};
 const percent=Math.round(attended*100/total);
 return {eligible:percent>=min,percent,min};
}

export const lateAdmitted=(x:BatchExtras,applicationId:string)=>!!x.lateApps?.includes(applicationId);
export function validPass(x:BatchExtras,hash:string,email:string,now:number){
 const p=x.passes?.find(p=>p.h===hash);
 return !!p&&!p.app&&p.email===email.trim().toLowerCase()&&Date.parse(p.exp)>now;
}
