import {db} from "./enrollment";

export type StudentOnboarding={
 student_id:string;phone:string;college_type:string;college_name:string;programme:string;academic_year:string;
 college_id_key:string;id_status:"none"|"pending"|"verified"|"rejected";completed_at:string;reviewed_at:string;
};
export type FacultyOnboarding={
 account_id:string;phone:string;department:string;designation:string;qualification:string;bio:string;completed_at:string;
};
export const studentAccountId=(identity:string)=>/^student:[0-9a-f-]{36}$/.test(identity)?identity.slice(8):"";
export const studentProfile=(id:string)=>db().prepare("SELECT * FROM student_onboarding WHERE student_id=?").bind(id).first<StudentOnboarding>();
export const facultyProfile=(id:string)=>db().prepare("SELECT * FROM faculty_onboarding WHERE account_id=?").bind(id).first<FacultyOnboarding>();
export async function eligibleForCollegeWaiver(identity:string,email:string){
 const id=studentAccountId(identity);
 if(!id)return false;
 const ok=await db().prepare("SELECT 1 FROM student_onboarding o JOIN student_accounts a ON a.id=o.student_id WHERE o.student_id=? AND lower(a.email)=? AND o.college_type='glbajaj' AND o.id_status='verified' AND length(o.college_id_key)>0")
 .bind(id,email.toLowerCase()).first();
 return !!ok;
}
export const studentProfilePath=(next="/student")=>"/profile/complete?"+new URLSearchParams({role:"student",next});
export const facultyProfilePath=(next="/faculty")=>"/profile/complete?"+new URLSearchParams({role:"faculty",next});
export async function completeStudentProfile(id:string){
 return !!await db().prepare("SELECT 1 FROM student_onboarding WHERE student_id=? AND college_name<>'' AND programme<>'' AND academic_year<>''").bind(id).first();
}
export async function completeFacultyProfile(id:string){
 return !!await db().prepare("SELECT 1 FROM faculty_onboarding WHERE account_id=? AND department<>'' AND designation<>'' AND qualification<>''").bind(id).first();
}

// Problems found when saving the profile go back to the form with one of these codes.
const profileErrors={phone:"Check the mobile number.",academic:"Complete your academic details.",faculty:"Complete your faculty details, including qualification.",id:"Upload your GL Bajaj college ID to request the fee waiver.",file:"Choose a valid JPG, PNG, WebP or PDF under 4 MB.",format:"The college ID does not match its file type. Upload a JPG, PNG, WebP or PDF.",other:"College ID uploads are only for GL Bajaj students."};
export type ProfileError=keyof typeof profileErrors;
export const profileErrorMessage=(code:string|undefined)=>code&&code in profileErrors?profileErrors[code as ProfileError]:"";
