import "@/app/s3-student.css";
import {headers} from "next/headers";
import {db} from "@/lib/enrollment";
import {redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {getSiteUser} from "@/app/site-auth";
import {getFacultySession} from "@/lib/faculty-auth";
import {portalRoleHeader,safePortalTarget} from "@/lib/portal-session";
import {studentAccountId,studentProfile,facultyProfile,profileErrorMessage} from "@/lib/onboarding";
import {CompleteProfileModal} from "./profile-modal";
import {StudentProfileWizard} from "./profile-wizard";
import {loadLearningProfile} from "@/lib/student-learning-profile";
export const dynamic="force-dynamic";
export const metadata={title:"Complete your profile",robots:{index:false,follow:false}};
export default async function CompleteProfile({searchParams}:{searchParams:Promise<{role?:string;next?:string;error?:string}>}){
 const params=await searchParams,problem=profileErrorMessage(params.error),h=await headers(),role=params.role==="faculty"?"faculty":"student",next=safePortalTarget(params.next??(role==="student"?"/student":"/faculty"));
 if(role==="faculty"){
  const account=await getFacultySession(h);if(!account)redirect("/faculty/login");
  const profile=await facultyProfile(account.id);
  return <Frame portalHeader={{role:"Faculty",path:"/faculty",signedIn:true}}><CompleteProfileModal problem={problem} role="faculty" next={next.startsWith("/faculty")?next:"/faculty"} name={[account.first_name,account.last_name].filter(Boolean).join(" ")} email={account.email} faculty={profile}/></Frame>;
 }
 const user=await getSiteUser(),id=studentAccountId(user?.userId??"");
 if(h.get(portalRoleHeader)!=="student"||!id)redirect("/login?return_to=%2Fstudent");
 const [profile,account,preferences]=await Promise.all([studentProfile(id),db().prepare("SELECT username FROM student_accounts WHERE id=?").bind(id).first<{username:string}>(),loadLearningProfile("student:"+id)]);
 const username=account?.username??"";
 return <Frame portalHeader={{role:"Student",path:"/student",signedIn:true}}><StudentProfileWizard username={username} needsUsername={username.startsWith("g-")} problem={problem} next={next.startsWith("/apply")||next.startsWith("/student")?next:"/student"} preferences={preferences??undefined} name={user?.fullName??user?.displayName??""} email={user?.email??""} student={profile??undefined}/></Frame>;
}
