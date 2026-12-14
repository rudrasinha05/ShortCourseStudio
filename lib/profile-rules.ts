// Field rules for the student profile. The browser and the server use the same checks.
export const INDIAN_STATES=["Andaman and Nicobar Islands","Andhra Pradesh","Arunachal Pradesh","Assam","Bihar","Chandigarh","Chhattisgarh","Dadra and Nagar Haveli and Daman and Diu","Delhi","Goa","Gujarat","Haryana","Himachal Pradesh","Jammu and Kashmir","Jharkhand","Karnataka","Kerala","Ladakh","Lakshadweep","Madhya Pradesh","Maharashtra","Manipur","Meghalaya","Mizoram","Nagaland","Odisha","Puducherry","Punjab","Rajasthan","Sikkim","Tamil Nadu","Telangana","Tripura","Uttar Pradesh","Uttarakhand","West Bengal"] as const;
// Indian mobile: 10 digits starting 6-9. +91, 91 or a leading 0 is accepted and removed. Returns "" when invalid.
export function indianMobile(raw:string){
 let s=raw.trim().replace(/[\s()-]/g,"");
 if(s.startsWith("+91"))s=s.slice(3);else if(/^91\d{10}$/.test(s))s=s.slice(2);else if(/^0\d{10}$/.test(s))s=s.slice(1);
 return /^[6-9]\d{9}$/.test(s)&&!/^(\d)\1{9}$/.test(s)?s:"";
}
export const rollNoOk=(s:string)=>/^[A-Za-z0-9][A-Za-z0-9/_-]{2,19}$/.test(s.trim());
export const cityOk=(s:string)=>/^[A-Za-z][A-Za-z .'-]{1,59}$/.test(s.trim());
export const stateOk=(s:string)=>(INDIAN_STATES as readonly string[]).includes(s);
export const linkedinOk=(s:string)=>s===""||/^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/(in|pub)\/[A-Za-z0-9_%-]{3,100}\/?$/i.test(s.trim());
export const MOBILE_PATTERN="(\\+91[\\s\\-]?|91[\\s\\-]?|0)?[6-9][0-9]{4}[\\s\\-]?[0-9]{5}";
// Password for a new student account: 12-128 characters with capital, small, number and symbol; no spaces at the ends.
export function passwordProblem(p:string,context:{username?:string;email?:string;name?:string}={}){
 if(p.length<12)return "Use at least 12 characters.";
 if(p.length>128)return "Use at most 128 characters.";
 if(p!==p.trim())return "Remove spaces at the start or end.";
 if(!/[a-z]/.test(p))return "Add a small letter (a-z).";
 if(!/[A-Z]/.test(p))return "Add a capital letter (A-Z).";
 if(!/[0-9]/.test(p))return "Add a number (0-9).";
 if(!/[^A-Za-z0-9\s]/.test(p))return "Add a symbol such as ! @ # $ %.";
 if(/(.)\1{3,}/.test(p))return "Avoid repeating the same character many times.";
 const low=p.toLowerCase();
 if(["password","qwerty","123456","abcdef","letmein"].some(w=>low.includes(w)))return "Avoid common words like password or 123456.";
 for(const part of [context.username,context.email?.split("@")[0],...(context.name?.split(/\s+/)??[])])if(part&&part.length>=4&&low.includes(part.toLowerCase()))return "Do not use your name, username or email in the password.";
 return "";
}
// Full name: 2-100 characters, letters (any language), spaces and . ' - only, with at least two letters.
export const fullNameOk=(s:string)=>{const t=s.trim();return t.length>=2&&t.length<=100&&/^[\p{L}][\p{L}\p{M} .'-]*$/u.test(t)&&(t.match(/\p{L}/gu)?.length??0)>=2;};
// Email: one @, a dotted domain, no spaces, at most 160 characters.
export const emailOk=(s:string)=>s.length<=160&&/^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/.test(s.trim());
// Postal address: 10-250 characters with at least one letter and no control characters. PIN code: 6 digits, not starting with 0.
export const addressOk=(s:string)=>{const t=s.trim();return t.length>=10&&t.length<=250&&/\p{L}/u.test(t)&&!/[\x00-\x1f\x7f<>]/.test(t);};
export const pincodeOk=(s:string)=>/^[1-9][0-9]{5}$/.test(s.trim());
// Parent names follow the same rule as a full name.
export const leetcodeOk=(s:string)=>/^[A-Za-z0-9_-]{2,25}$/.test(s.trim());
export const codechefOk=(s:string)=>/^[A-Za-z][A-Za-z0-9_]{2,13}$/.test(s.trim());
export const GENDERS=[["male","Male"],["female","Female"],["other","Other"],["undisclosed","Prefer not to say"]] as const;
export const CAREER_GOALS=["Data analyst / scientist","Software developer","AI / ML engineer","Data engineer","Cloud / DevOps","Cyber security","Higher studies","Placement preparation","Not sure yet"] as const;
export const HEARD_FROM=["College / faculty","Friend or senior","Instagram / WhatsApp","LinkedIn","Search engine","Other"] as const;
// Date of birth (YYYY-MM-DD): a real date making the student 15 to 60 years old today.
export function dobOk(s:string,now=new Date()){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
 const d=new Date(s+"T00:00:00Z");if(Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==s)return false;
 let age=now.getUTCFullYear()-d.getUTCFullYear();
 if(now.getUTCMonth()<d.getUTCMonth()||(now.getUTCMonth()===d.getUTCMonth()&&now.getUTCDate()<d.getUTCDate()))age--;
 return age>=15&&age<=60;
}
export const graduationYearOk=(s:string,now=new Date())=>/^\d{4}$/.test(s)&&Number(s)>=now.getUTCFullYear()-1&&Number(s)<=now.getUTCFullYear()+8;
// CGPA out of 10 or percentage: blank, or a number 0-10 (CGPA) / up to 100 (percentage) with at most two decimals.
export const cgpaOk=(s:string)=>s===""||(/^\d{1,3}(\.\d{1,2})?$/.test(s)&&Number(s)>0&&Number(s)<=100);
export const githubOk=(s:string)=>s===""||/^https:\/\/(www\.)?github\.com\/[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/?$/.test(s.trim());
export const oneOf=(s:string,list:readonly (string|readonly [string,string])[])=>list.some(x=>(typeof x==="string"?x:x[0])===s);
