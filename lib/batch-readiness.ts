// Minimum enrollment for batches of independent programmes. Capacity is a separate limit and never mixed with the minimum.
// STEP batches are never affected: they keep their own per-batch minimum alert and have no programme minimum.
import {eligiblePaid} from "./eligible-paid";
import {readinessText} from "./batch-readiness-text";
import {isIndependent,programmeOfSlug,getPolicy} from "./programme-core";

export {readinessText};
export type Readiness={programme:string;independent:boolean;eligiblePaid:number;minPaid:number;maxCapacity:number;meetsMinimum:boolean;belowMinimum:number;capacityLeft:number|null;text:string};

export async function batchReadiness(slug:string,batch:string):Promise<Readiness>{
 const programme=await programmeOfSlug(slug),independent=isIndependent(programme);
 const policy=independent?await getPolicy(programme):null;
 const paid=(await eligiblePaid(slug,batch)).count;
 const minPaid=policy?.minPaid??0,maxCapacity=policy?.maxCapacity??0;
 const meetsMinimum=minPaid<=0||paid>=minPaid;
 const r={programme,independent,eligiblePaid:paid,minPaid,maxCapacity,meetsMinimum,belowMinimum:Math.max(0,minPaid-paid),capacityLeft:maxCapacity>0?Math.max(0,maxCapacity-paid):null};
 return {...r,text:independent?readinessText(r):""};
}
/** True only for an independent batch under its programme minimum. Used so the batch tick never auto-starts (closes admission at the start time) or auto-completes it. STEP: always false. */
export async function holdsBelowMinimum(slug:string,batch:string){
 const programme=await programmeOfSlug(slug);
 if(!isIndependent(programme))return false;
 const min=(await getPolicy(programme)).minPaid;
 if(min<=0)return false;
 return (await eligiblePaid(slug,batch)).count<min;
}
