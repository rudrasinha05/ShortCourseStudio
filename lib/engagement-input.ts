// Form parsing for engagement money. Rupees with up to two decimals become integer paise; percent with up to two decimals becomes basis points.
export function parseRupees(s:string):number|null{
 const m=/^\s*(\d{1,10})(?:\.(\d{1,2}))?\s*$/.exec(s);
 if(!m)return null;
 return Number(m[1])*100+Number((m[2]??"").padEnd(2,"0")||0);
}
export function parseBps(s:string):number|null{
 const m=/^\s*(\d{1,3})(?:\.(\d{1,2}))?\s*$/.exec(s);
 if(!m)return null;
 const v=Number(m[1])*100+Number((m[2]??"").padEnd(2,"0")||0);
 return v<=10000?v:null;
}
export const rupeesText=(paise:number)=>"₹"+(paise/100).toLocaleString("en-IN",{minimumFractionDigits:paise%100?2:0,maximumFractionDigits:2});
export const bpsText=(bps:number)=>(bps/100)+" %";
