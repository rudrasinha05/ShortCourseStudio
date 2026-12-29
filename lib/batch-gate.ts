// One place that decides whether a batch accepts an action. Apply, checkout and offline slips all ask here,
// so a closed batch can never be open on one page and closed on another.
export type GateCourse={status:string;schedule:string;mode:string;intakePaused?:boolean;visibility?:string;intakeConstraint?:string|null;batch?:string};
export type GateAction="apply"|"pay"|"slip";
export type GateCode="not-open"|"closed"|"paused"|"deadline"|"full";
export type GateResult={ok:true}|{ok:false;code:GateCode;message:string};

export const CLOSED_PAYMENT_MESSAGE="Applications for this batch are closed, so payment is no longer accepted.";

// Class start date and mode are announced later, so an open batch no longer needs them.
export const applicationsOpen=(course:{status:string;schedule?:string;mode?:string}|null|undefined)=>
 !!(course?.status==="open");

export const canApply=(course:GateCourse|null|undefined)=>
 applicationsOpen(course)&&!course?.intakePaused&&(!course?.visibility||course.visibility==="published")&&!course?.intakeConstraint;

const deny=(code:GateCode,message:string):GateResult=>({ok:false,code,message});

// `batch` is the batch the student applied to. For apply it must be the current batch (when given).
// For pay and slip, only the applied batch matters: money for an older batch is handled by the late payment queue.
export function batchGate(course0:GateCourse|null|undefined,action:GateAction,batch?:string,opts?:{latePass?:boolean;seatPass?:boolean}):GateResult{
 // A late pass or a late-admitted application skips the deadline only. Seats, pause and status still apply.
 const course=(opts?.latePass&&course0?.intakeConstraint==="deadline")||(opts?.seatPass&&course0?.intakeConstraint==="full")?{...course0!,intakeConstraint:null}:course0;
 if(action==="apply"){
  if(course?.intakePaused)return deny("paused","New applications are temporarily paused.");
  if(!course||!canApply(course)||(batch&&batch!==course.batch)){
   const current=!!course&&(batch===undefined||batch===course.batch);
   if(current&&course?.intakeConstraint==="deadline")return deny("deadline","This batch is no longer accepting applications.");
   if(current&&course?.intakeConstraint==="full")return deny("full","This batch has reached its application limit.");
   return deny(course?.status==="closed"?"closed":"not-open",course?.status==="closed"?"This batch is no longer accepting applications.":"Applications open once the batch is announced.");
  }
  return {ok:true};
 }
 if(course&&batch!==undefined&&course.batch===batch&&course.intakeConstraint==="deadline")return deny("deadline",CLOSED_PAYMENT_MESSAGE);
 return {ok:true};
}
