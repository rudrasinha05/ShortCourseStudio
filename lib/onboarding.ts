import {db} from "./enrollment";
import {normalizePhone,otpChannels} from "./contact-otp";

export type StudentOnboarding={
 student_id:string;phone:string;college_type:string;college_name:string;programme:string;academic_year:string;
 college_id_key:string;id_status:"none"|"pending"|"verified"|"rejected";completed_at:string;reviewed_at:string;email_verified_at:string;verified_phone:string;
 roll_no:string;city:string;state:string;linkedin_url:string;whatsapp_reminders:number;address:string;college_address:string;pincode:string;father_name:string;mother_name:string;alt_phone:string;leetcode_id:string;codechef_id:string;dob:string;gender:string;graduation_year:string;cgpa:string;github_url:string;career_goal:string;heard_from:string;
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
 return !!await db().prepare("SELECT 1 FROM student_onboarding WHERE student_id=? AND college_name<>'' AND programme<>'' AND academic_year<>'' AND phone<>'' AND roll_no<>'' AND city<>'' AND state<>'' AND address<>'' AND college_address<>'' AND pincode<>'' AND codechef_id<>'' AND dob<>'' AND gender<>'' AND graduation_year<>'' AND career_goal<>''").bind(id).first();
}
export async function completeFacultyProfile(id:string){
 return !!await db().prepare("SELECT 1 FROM faculty_onboarding WHERE account_id=? AND department<>'' AND designation<>'' AND qualification<>''").bind(id).first();
}

// Problems found when saving the profile go back to the form with one of these codes.
const profileErrors={consent:"Read the Student Privacy Notice and confirm your consent before saving.",phone:"Enter a valid mobile number. It is required.",username:"Choose a username of 3–32 lowercase letters, numbers, dots, dashes or underscores.","username-taken":"That username is already taken. Try another.",academic:"Complete your academic details.",location:"Check your roll number, address, PIN code, city and state.",family:"Enter your father’s and mother’s names (letters only).",alt:"Enter a different, valid 10-digit alternate mobile number.",coding:"Enter your LeetCode and CodeChef usernames.",personal:"Check your date of birth, gender, graduation year, CGPA, GitHub link and goals.",links:"The LinkedIn link must start with https://",faculty:"Complete your faculty details, including qualification.",file:"Choose a valid JPG, PNG, WebP or PDF under 4 MB.",format:"The college ID does not match its file type. Upload a JPG, PNG, WebP or PDF.",other:"College ID uploads are only for GL Bajaj students."};
export type ProfileError=keyof typeof profileErrors;
export const profileErrorMessage=(code:string|undefined)=>code&&code in profileErrors?profileErrors[code as ProfileError]:"";

// What a student still has to finish. Verification steps count only when this site can deliver that code.
export type ProfileGap={key:"details"|"mobile"|"email-otp"|"mobile-otp";label:string;href:string};
export async function profileGaps(id:string):Promise<ProfileGap[]>{
 const d=db(),[row,google,account]=await Promise.all([
  studentProfile(id),
  d.prepare("SELECT 1 AS ok FROM student_google_identities WHERE student_id=?").bind(id).first(),
  d.prepare("SELECT username FROM student_accounts WHERE id=?").bind(id).first<{username:string}>(),
 ]);
 const gaps:ProfileGap[]=[],channels=otpChannels(),edit="/profile/complete?role=student&next=%2Fstudent";
 if(!row||!row.college_name||!row.programme||!row.academic_year||!row.roll_no||!row.city||!row.state||!row.address||!row.college_address||!row.pincode||!row.codechef_id||!row.dob||!row.gender||!row.graduation_year||!row.career_goal||account?.username.startsWith("g-"))gaps.push({key:"details",label:"profile details",href:edit});
 if(!row?.phone||!normalizePhone(row.phone))gaps.push({key:"mobile",label:"mobile number",href:edit});
 if(row&&!google&&channels.email&&!row.email_verified_at)gaps.push({key:"email-otp",label:"email verification",href:"/profile/verify"});
 if(row?.phone&&normalizePhone(row.phone)&&channels.phone&&row.verified_phone!==normalizePhone(row.phone))gaps.push({key:"mobile-otp",label:"mobile verification",href:"/profile/verify"});
 return gaps;
}
// True when a DIFFERENT student account already saved this mobile (10-digit form). Older rows may hold +91 or spaces.
export async function phoneTakenByOther(phone:string,selfId:string){
 if(!/^[6-9]\d{9}$/.test(phone))return false;
 return !!await db().prepare("SELECT 1 AS t FROM student_onboarding WHERE student_id<>? AND replace(replace(replace(phone,' ',''),'-',''),'+91','')=? LIMIT 1").bind(selfId,phone).first();
}
