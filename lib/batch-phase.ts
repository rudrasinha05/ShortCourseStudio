// Pure rules for where a batch is in its life. No database here, so every rule is unit tested.
// Two separate meters: the batch phase (its life) and the admission state (can new people join now).

export const BATCH_EXTRAS_PREFIX="batch-plus:";
export const batchExtrasKey=(slug:string,batch:string)=>BATCH_EXTRAS_PREFIX+slug+":"+batch;
export const ARCHIVE_AFTER_DAYS=90;
export const LATE_PASS_HOURS=48;
export const WAITLIST_OFFER_HOURS=24;
export const AUTO_COMPLETE_AFTER_HOURS=24;
export const TICK_MINUTES=10;

export type LatePass={h:string;email:string;exp:string;app?:string;seat?:boolean};
export type BatchExtras={
 opensAt?:string;       // ISO time. Admission opens by itself at this time.
 minStudents?:number;   // Needed to run. Admin is alerted when the deadline is near and fewer are enrolled.
 attendanceMin?:number; // Percent of class days a student must attend to earn the certificate.
 completedAt?:string;   // Set when the batch is marked completed. Locks settings.
 cancelledAt?:string;
 passes?:LatePass[];
 lateApps?:string[];    // Applications admitted after the deadline.
 autoClose?:boolean;    // Close admission by itself when the batch starts.
 autoComplete?:boolean; // Mark the batch completed a day after the last class.
 confirmedAt?:string;   // Set once, when the paid count first reaches the minimum. Prevents a second "batch confirmed" email.
 closedAtStart?:string; // Set once, when admission was closed by the start-time rule.
};

const iso=(v:unknown)=>typeof v==="string"&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():undefined;
const flag=(v:unknown)=>v===true?true:undefined;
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
  return typeof q?.h==="string"&&typeof q.email==="string"&&iso(q.exp)?[{h:q.h,email:q.email,exp:iso(q.exp)!,...(typeof q.app==="string"?{app:q.app}:{}),...(q.seat===true?{seat:true}:{})}]:[];
 }).slice(-200);
 if(flag(j.autoClose))out.autoClose=true;
 if(flag(j.autoComplete))out.autoComplete=true;
 const cf=iso(j.confirmedAt);if(cf)out.confirmedAt=cf;
 const cs=iso(j.closedAtStart);if(cs)out.closedAtStart=cs;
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
// A pass issued with the seat option also lets the student in when the seat limit is reached.
export const passGivesSeat=(x:BatchExtras,hash:string)=>!!x.passes?.find(p=>p.h===hash)?.seat;
export function validPass(x:BatchExtras,hash:string,email:string,now:number){
 const p=x.passes?.find(p=>p.h===hash);
 return !!p&&!p.app&&p.email===email.trim().toLowerCase()&&Date.parse(p.exp)>now;
}

// ---- automatic steps (run by the lazy batch tick; pure so they are unit tested) ----
// Admission closes by itself once the batch has started, but only when the admin asked for it.
export const shouldAutoClose=(status:string,x:BatchExtras,startAt:number|undefined,now:number)=>
 status==="open"&&!!x.autoClose&&!x.closedAtStart&&!x.completedAt&&!x.cancelledAt&&startAt!==undefined&&Number.isFinite(startAt)&&startAt<=now;
// A batch completes by itself a set time after its last class ends.
export const shouldAutoComplete=(x:BatchExtras,lastClassEnd:number|undefined,startAt:number|undefined,now:number)=>
 !!x.autoComplete&&!x.completedAt&&!x.cancelledAt&&lastClassEnd!==undefined&&Number.isFinite(lastClassEnd)&&startAt!==undefined&&startAt<=now&&now>=lastClassEnd+AUTO_COMPLETE_AFTER_HOURS*3600000;
// "Batch confirmed" goes out once, the first time the paid count reaches the minimum.
export const justConfirmed=(x:BatchExtras,paid:number)=>!!x.minStudents&&paid>=x.minStudents&&!x.confirmedAt&&!x.completedAt&&!x.cancelledAt;
// The tick runs at most once per window, so page loads never pile up work.
export const tickDue=(last:number|undefined,now:number)=>last===undefined||!Number.isFinite(last)||now-last>=TICK_MINUTES*60000;

// Plain-language steps of a batch life, for the timeline on the admin page.
export type Stage={id:string;label:string;state:"done"|"now"|"next"};
export function lifecycle(phase:Phase,admission:Admission):Stage[]{
 const order=["draft","scheduled","open","running","completed","archived"];
 const at=phase==="cancelled"?-1:phase==="draft"?0:phase==="archived"?5:phase==="completed"?4:phase==="running"?3:admission==="open"?2:1;
 const names=["Draft","Announced","Admission open","Running","Completed","Archived"];
 return order.map((id,i)=>({id,label:names[i],state:i<at?"done" as const:i===at?"now" as const:"next" as const}));
}

// Called after a class time changes. Only students of that batch hear about it, and only when a time really moved.
export function describeTimeChange(before:{day:number;starts_at:string;ends_at:string}[],after:{day:number;starts_at:string;ends_at:string}[]){
 const was=new Map(before.map(r=>[r.day,r.starts_at+"|"+r.ends_at])),out:string[]=[];
 for(const r of after){
  if(!r.starts_at)continue;
  const now=r.starts_at+"|"+r.ends_at;
  if(was.get(r.day)!==now&&was.has(r.day)&&was.get(r.day)!=="|")out.push("Day "+r.day+": "+r.starts_at.replace("T"," ")+" to "+r.ends_at.slice(11)+" IST");
 }
 return out;
}


// ---- one-direction batch flow: applications open, applications close, students enrolled, classes start, completed ----
export type FlowStage={id:"open"|"close"|"enrolled"|"start"|"done";label:string;detail:string;state:"done"|"now"|"next"|"todo"};
export type FlowInput={status:string;opensAt?:string;closesAt?:string;startAt?:number;completedAt?:string;cancelledAt?:string;enrolled:number;intakeConstraint?:string|null;now:number};
const months=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
export function flowDate(value:string|number|undefined){
 const ms=typeof value==="number"?value:value?Date.parse(value):NaN;
 if(!Number.isFinite(ms))return "";
 const d=new Date(ms+330*60000),h=d.getUTCHours();
 return d.getUTCDate()+" "+months[d.getUTCMonth()]+" "+d.getUTCFullYear()+", "+(h%12||12)+":"+String(d.getUTCMinutes()).padStart(2,"0")+" "+(h<12?"AM":"PM")+" IST";
}
export function batchFlow(i:FlowInput):FlowStage[]{
 const closesMs=i.closesAt?Date.parse(i.closesAt):NaN;
 const completed=!!i.completedAt,cancelled=!!i.cancelledAt;
 const started=i.startAt!==undefined&&Number.isFinite(i.startAt)&&i.startAt<=i.now&&i.status!=="soon";
 const closed=i.status==="closed"||i.intakeConstraint==="deadline"||(Number.isFinite(closesMs)&&closesMs<=i.now);
 // Index of the stage that is happening now. -1 means applications have not opened yet.
 const idx=completed?5:started?3:closed?2:i.status==="open"?0:-1;
 const detail:Record<FlowStage["id"],string>={
  open:i.opensAt?flowDate(i.opensAt):i.status==="open"||closed||started?"Opened":"Date not set",
  close:i.closesAt?flowDate(i.closesAt):"Date not set",
  enrolled:i.enrolled+(i.enrolled===1?" student enrolled":" students enrolled"),
  start:i.startAt!==undefined?flowDate(i.startAt):"To be announced",
  done:completed?flowDate(i.completedAt):cancelled?"Batch cancelled":"After the last class",
 };
 const labels:[FlowStage["id"],string][]=[["open","Applications open"],["close","Applications close"],["enrolled","Students enrolled"],["start","Classes start"],["done","Completed"]];
 return labels.map(([id,label],n)=>({id,label,detail:detail[id],state:cancelled?"todo":n<idx||completed?"done":n===idx?"now":n===idx+1?"next":"todo"}));
}

// ---- a new batch is an application round ----------------------------------------------
const istLocal=/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const istIsoOf=(v:string)=>{if(!istLocal.test(v))return null;const t=new Date(v+"+05:30");return Number.isFinite(t.valueOf())&&new Date(v+"Z").toISOString().slice(0,16)===v?t.toISOString():null;};
/** A new batch needs a close date in the future and an open time (now, or a date before the close). Returns the problem in plain words, or null. */
export function windowError(openNow:boolean,opensAt:string,closesAt:string,now=Date.now()):string|null{
 const close=closesAt.trim(),open=opensAt.trim();
 if(!close)return "Set the application close date. Every batch is an application round with an open and a close date.";
 const closeIso=istIsoOf(close);
 if(!closeIso)return "Enter a valid application close date.";
 if(Date.parse(closeIso)<=now)return "The application close date must be in the future.";
 if(!openNow&&!open)return "Choose when applications open: now, or on a date.";
 const openIso=open?istIsoOf(open):"";
 if(open&&!openIso)return "Enter a valid application open date.";
 if(openIso&&openIso>=closeIso)return "Applications must close after they open.";
 return null;
}
