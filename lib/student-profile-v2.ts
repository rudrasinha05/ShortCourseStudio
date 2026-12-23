// Shared browser/server rules for the responsive student profile.
export const PROFILE_REVISION="2026-12-profile-v2";
export const PROGRAMMES:Record<string,number[]>={
 "B.Tech":[4],"B.E.":[4],"BCA":[3,4],"B.Sc.":[3,4],"BBA":[3,4],"B.Com.":[3,4],"B.A.":[3,4],"B.Arch.":[5],"B.Pharm.":[4],"B.Des.":[4],
 "M.Tech":[2],"M.E.":[2],"MCA":[2,3],"MBA":[2],"M.Sc.":[2],"M.Com.":[2],"PGDM":[1,2],"Diploma":[1,2,3,4],
 "Integrated B.Tech / M.Tech":[5],"Ph.D.":[3,4,5,6,7,8],"Other":[1,2,3,4,5,6,7,8]
};
export const STATUSES=["Student","Graduate","Working professional"];
export const SYSTEMS=["Semester","Annual","Research"];
export const SCALES=["CGPA / 10","CGPA / 4","Percentage"];
const engineering=["Computer Science and Engineering (CSE)","CSE (Artificial Intelligence)","CSE (Artificial Intelligence and Machine Learning)","CSE (Data Science)","CSE (Cyber Security)","CSE (Internet of Things)","Computer Science and Information Technology (CSIT)","Information Technology (IT)","Artificial Intelligence and Data Science","Electronics and Communication Engineering (ECE)","Electrical and Computer Engineering","Electrical and Electronics Engineering (EEE)","Electrical Engineering","Mechanical Engineering","Civil Engineering","Chemical Engineering","Biotechnology","Biomedical Engineering","Aerospace Engineering","Automobile Engineering","Mechatronics","Robotics and Automation","VLSI Design"];
export function branchChoices(degree:string):string[]{
 let a:string[]=[];
 if(/^(B\.Tech|B\.E\.|M\.Tech|M\.E\.|Integrated|Diploma)/.test(degree))a=engineering;
 else if(/^(BCA|MCA)/.test(degree))a=["Computer Applications","Artificial Intelligence","Data Science","Cyber Security"];
 else if(/^(BBA|MBA|PGDM)/.test(degree))a=["General Management","Finance","Marketing","Human Resources","Operations","Business Analytics","Information Technology"];
 else if(/^(B\.Sc\.|M\.Sc\.)/.test(degree))a=["Computer Science","Mathematics","Physics","Chemistry","Statistics","Data Science","Information Technology","Biotechnology"];
 else if(/^(B\.Com\.|M\.Com\.)/.test(degree))a=["Commerce","Accounting","Finance"];
 else if(degree==="B.A.")a=["Economics","English","History","Political Science","Psychology"];
 return [...a,"Other"];
}
export const academicSession=(now=new Date())=>{const ist=new Date(now.getTime()+19800000);return ist.getUTCFullYear()-(ist.getUTCMonth()<6?1:0);};
export const semesterChoices=(year:number)=>year>0?[year*2-1,year*2]:[];
export const expectedGraduation=(duration:number,year:number,session=academicSession())=>session+duration-year+1;
export const scoreMaximum=(scale:string)=>scale==="Percentage"?100:scale==="CGPA / 4"?4:10;
export type ProfileDetails={revision:string;status:string;degree:string;branch:string;specialisation:string;duration:string;system:string;semester:string;session:string;nationality:string;collegeEmail:string;affiliatedUniversity:string;country:string;codechefEmail:string;gradingScale:string;programmingExperience:string;internship:string;workExperience:string;reason:string;mode:string;timing:string;referral:string;marketing:boolean;consentedAt:string;resumeName:string;completionDelay:string};
export function profileDetails(raw?:string):Partial<ProfileDetails>{
 try{const v=JSON.parse(raw||"{}");return v&&typeof v==="object"&&!Array.isArray(v)?v:{};}catch{return {};}
}
export function legacyDegree(programme:string){
 return Object.keys(PROGRAMMES).filter(k=>k!=="Other").sort((a,b)=>b.length-a.length).find(k=>programme.startsWith(k))||(programme?"Other":"");
}
export const profileEmailOk=(v:string)=>v.length<=160&&/^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/.test(v);
