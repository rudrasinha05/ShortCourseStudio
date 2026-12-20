// Which tips show on a given day. Pure and deterministic: everyone sees the same tips on the same (IST) day,
// a day never repeats a tip, and consecutive days do not repeat for about 250 days.
export const TIPS_PER_DAY=12;
export const TIPS_PER_SLIDE=2;
export const SLIDE_SECONDS=15;
const STRIDE=1243; // coprime with 3000, so the walk visits every tip before repeating, and neighbours come from different chapters

export const dayNumber=(istDate:string)=>{const t=Date.parse(istDate+"T00:00:00Z");return Number.isFinite(t)?Math.floor(t/86400000):0;};

export function pickDailyTips(total:number,istDate:string,count=TIPS_PER_DAY){
 if(total<=0)return [];
 const base=dayNumber(istDate)*count,n=Math.min(count,total),out:number[]=[];
 for(let j=0;j<n;j++)out.push((((base+j)*STRIDE)%total+total)%total);
 return out;
}
export const toSlides=<T,>(items:T[],size=TIPS_PER_SLIDE)=>{const s:T[][]=[];for(let i=0;i<items.length;i+=size)s.push(items.slice(i,i+size));return s;};
