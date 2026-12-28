import {db} from "./enrollment";
import {STUDENT_PRIVACY_VERSION} from "./student-privacy";
import {profileGaps,studentProfile} from "./onboarding";
import {loadLearningProfile} from "./student-learning-profile";

type Prefs=Awaited<ReturnType<typeof loadLearningProfile>>;
// What an application needs, read from the saved student profile. When `ready` is false, `missing` says what to finish first.
export type ApplyProfile={ready:boolean;missing:""|"details"|"verify"|"consent";name:string;email:string;college:string;phone:string;programme:string;year:string;whatsapp:boolean;preferences:Prefs|null};
const blank:ApplyProfile={ready:false,missing:"",name:"",email:"",college:"",phone:"",programme:"",year:"",whatsapp:false,preferences:null};
export async function applyProfile(studentId:string):Promise<ApplyProfile>{
 const [row,account,gaps,consent]=await Promise.all([
  studentProfile(studentId),
  db().prepare("SELECT full_name,email FROM student_accounts WHERE id=?").bind(studentId).first<{full_name:string;email:string}>(),
  profileGaps(studentId),
  db().prepare("SELECT privacy_version FROM student_onboarding WHERE student_id=?").bind(studentId).first<{privacy_version:string|null}>(),
 ]);
 if(!row||!account||gaps.some(g=>g.key==="details"||g.key==="mobile"))return {...blank,missing:"details"};
 if(gaps.length)return {...blank,missing:"verify"};
 if(consent?.privacy_version!==STUDENT_PRIVACY_VERSION)return {...blank,missing:"consent"};
 return {ready:true,missing:"",name:account.full_name,email:account.email,college:row.college_name||"Not applicable",phone:row.phone,programme:row.programme,year:row.academic_year,whatsapp:!!row.whatsapp_reminders,preferences:await loadLearningProfile("student:"+studentId)};
}
