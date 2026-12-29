// Pure wording for batch readiness (no database), shared with the batch room page.
export type ReadinessNumbers={eligiblePaid:number;minPaid:number;maxCapacity:number;meetsMinimum:boolean};
export const readinessText=(r:ReadinessNumbers)=>{
 const min=r.minPaid>0?(r.meetsMinimum?"Minimum met: ":"Below minimum: ")+r.eligiblePaid+" of "+r.minPaid+" eligible paid students.":r.eligiblePaid+" eligible paid students (no minimum set).";
 const cap=r.maxCapacity>0?" Capacity: "+r.eligiblePaid+" of "+r.maxCapacity+" seats taken by eligible paid students.":" No capacity limit set.";
 return min+cap+(r.minPaid>0&&!r.meetsMinimum?" This batch will not start or be cancelled automatically; an admin decides.":"");
};
