// Programme → length → academic years → graduation year. Browser and server use the same rules.
export function programmeYears(programme:string){
 const p=programme.trim();
 if(!p||p==="other-programme")return 5;
 if(/^Integrated/i.test(p))return 5;
 if(/^B\.Arch/i.test(p))return 5;
 if(/^Ph\.D/i.test(p))return 5;
 if(/^(M\.Tech|M\.E\.|MCA|MBA|PGDM|M\.Sc|M\.Com)/i.test(p))return 2;
 if(/^(B\.Tech|B\.E\.|B\.Pharm|B\.Des)/i.test(p))return 4;
 if(/^(BCA|BBA|B\.Sc|B\.Com|B\.A\.|B\.Voc|Diploma)/i.test(p))return 3;
 return 4;
}
const ORD=["1st","2nd","3rd","4th","5th"];
export function yearChoices(programme:string){
 const n=programmeYears(programme),out:[string,string][]=[];
 for(let i=1;i<=n;i++)out.push([i===5&&n>5?"5+":String(i),ORD[i-1]+" year"]);
 out.push(["graduate","Graduate (completed)"]);
 return out;
}
// Academic session starts in July: before July we are still in last year's session.
export const sessionStart=(now=new Date())=>now.getUTCMonth()>=6?now.getUTCFullYear():now.getUTCFullYear()-1;
// Years in which a student of this programme and year can graduate: the expected year, or one year later (backlog).
export function graduationChoices(programme:string,year:string,now=new Date()){
 const start=sessionStart(now);
 if(year==="graduate")return [start+1,start,start-1];
 const y=year==="5+"?5:Number(year);
 if(!y)return [];
 const expected=start+(programmeYears(programme)-y+1);
 return [expected,expected+1];
}
