import {STUDENT_PRIVACY_VERSION} from "@/lib/student-privacy";
import {db} from "@/lib/enrollment";
import {requestIdentity} from "@/lib/portals";
import {getFacultySession} from "@/lib/faculty-auth";
import {portalRoleHeader,safePortalTarget} from "@/lib/portal-session";
import {studentAccountId,phoneTakenByOther,studentProfile,profileGaps,profileErrorMessage,type ProfileError} from "@/lib/onboarding";
import {indianMobile,stateOk,linkedinOk,addressOk,pincodeOk,fullNameOk,leetcodeOk,codechefOk,dobOk,githubOk,oneOf,GENDERS,CAREER_GOALS,HEARD_FROM} from "@/lib/profile-rules";
import {preferencesFromForm} from "@/lib/learning-preferences";
import {writeLearningProfile} from "@/lib/student-learning-profile";
import {GLBAJAJ,OTHER_COLLEGE,isListedCollege} from "@/lib/colleges";
import {codechefExists} from "@/lib/codechef";
import {notify} from "@/lib/student-notifications";
import {PROGRAMMES,STATUSES,SYSTEMS,SCALES,PROFILE_REVISION,profileDetails,profileEmailOk,academicSession,semesterChoices,expectedGraduation,scoreMaximum,branchChoices,type ProfileDetails} from "@/lib/student-profile-v2";

export const dynamic="force-dynamic";
const max=4*1024*1024;
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const fail=(message:string,status=400)=>new Response(message,{status,headers});
const back=(role:string,next:string,error:ProfileError)=>redirect("/profile/complete?"+new URLSearchParams({role:role==="faculty"?"faculty":"student",next,error}));
function redirect(path:string){return new Response(null,{status:303,headers:{...headers,location:path}});}
const value=(form:FormData,k:string)=>typeof form.get(k)==="string"?String(form.get(k)).trim():"";
const phoneOk=(s:string,required=false)=>s===""?!required:/^[+0-9 ()-]+$/.test(s)&&s.replace(/\D/g,"").length>=7&&s.replace(/\D/g,"").length<=15;
const safeNext=(kind:"student"|"faculty",s:string)=>{
 const path=safePortalTarget(s);
 return kind==="faculty"?(path.startsWith("/faculty")?path:"/faculty"):(path.startsWith("/student")||path.startsWith("/apply")?path:"/student");
};
async function formData(req:Request){
 const type=req.headers.get("content-type")??"";
 if(!type.startsWith("multipart/form-data;"))return null;
 if(Number(req.headers.get("content-length")??0)>max+32768)return null;
 const reader=req.body?.getReader();if(!reader)return null;
 const parts:Uint8Array[]=[];let length=0;
 try {
  while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;
   if(length>max+32768){await reader.cancel();return null;}parts.push(value);}
 }finally{reader.releaseLock();}
 const bytes=new Uint8Array(length);let offset=0;
 for(const chunk of parts){bytes.set(chunk,offset);offset+=chunk.length;}
 try {return await new Response(bytes,{headers:{"Content-Type":type}}).formData();}catch{return null;}
}
function signature(bytes:Uint8Array){
 if(bytes.length<16)return "";
 const jpg=bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff;
 const png=[137,80,78,71,13,10,26,10].every((x,i)=>bytes[i]===x);
 const pdf=new TextDecoder().decode(bytes.slice(0,5))==="%PDF-";
 const webp=new TextDecoder().decode(bytes.slice(0,4))==="RIFF"&&new TextDecoder().decode(bytes.slice(8,12))==="WEBP";
 return jpg?"image/jpeg":png?"image/png":pdf?"application/pdf":webp?"image/webp":"";
}
export async function POST(req:Request){
 const origin=req.headers.get("origin"),site=req.headers.get("sec-fetch-site"),own=new URL(req.url).origin;
 if(site==="cross-site"||(origin!==own&&((origin!==null&&origin!=="null")||site!=="same-origin")))return fail("Submit this form from Short Course Studio.",403);
 const f=await formData(req);if(!f)return back("student","/student","file");
 const role=value(f,"role"),next=value(f,"next");
 // The wizard posts with fetch so a mistake keeps everything typed and points at the exact field.
 const json=req.headers.get("x-requested-with")==="fetch";
 const bad=(error:ProfileError,field="",message="")=>json?new Response(JSON.stringify({ok:false,error,field,message:message||profileErrorMessage(error)}),{status:422,headers:{...headers,"content-type":"application/json"}}):back(role,next,error);
 let phone=value(f,"phone");
 if(role==="student"){phone=indianMobile(phone);if(!phone)return bad("phone","phone","Enter a valid 10-digit Indian mobile number.");}
 else if(!phoneOk(phone,false))return back(role,next,"phone");
 if(role==="student"){
  if(req.headers.get(portalRoleHeader)!=="student")return fail("Student sign-in required.",401);
  const student=studentAccountId(requestIdentity(req.headers)?.id??"");
  if(!student)return fail("Student sign-in required.",401);
  if(await phoneTakenByOther(phone,student))return bad("phone","phone","This mobile number is already registered with another account. Use your own number, or sign in to that account.");
  if(value(f,"consent")!=="yes"||value(f,"privacy_version")!==STUDENT_PRIVACY_VERSION)return bad("consent","consent");
  const existing0=await studentProfile(student);
  const prev=profileDetails(existing0?.profile_details);
  const fullName=value(f,"full_name");
  if(!fullNameOk(fullName))return bad("personal","full_name","Enter your full name as in academic records.");
  if(value(f,"accuracy")!=="yes"||value(f,"terms")!=="yes")return bad("consent",value(f,"accuracy")!=="yes"?"accuracy":"terms","Confirm the declaration and terms.");
  const applicant=value(f,"student_status"),studying=applicant==="Student";
  if(!STATUSES.includes(applicant))return bad("academic","student_status","Select your status.");
  const pick=value(f,"college_pick"),collegeType=pick===GLBAJAJ?"glbajaj":"other",collegeName=pick===GLBAJAJ?"GL Bajaj Institute of Technology":pick===OTHER_COLLEGE?value(f,"college_name"):isListedCollege(pick)?pick:"";
  if((studying||pick)&& (collegeName.length<3||collegeName.length>140))return bad("academic",pick===OTHER_COLLEGE?"college_name":"college_pick","Select your institution or enter its name.");
  const degree=value(f,"degree"),customDegree=value(f,"custom_degree"),branchPick=value(f,"branch"),branch=branchPick==="Other"?value(f,"custom_branch"):branchPick;
  if(!Object.hasOwn(PROGRAMMES,degree)||(degree==="Other"&&(customDegree.length<2||customDegree.length>60)))return bad("academic","degree","Select a valid degree.");
  if((studying&&!branch)||branch.length>70||(branchPick&&!branchChoices(degree).includes(branchPick))||(branchPick==="Other"&&!branch))return bad("academic","branch","Select a valid branch.");
  const programme=[degree==="Other"?customDegree:degree,branch].filter(Boolean).join(" — ");
  if(programme.length>100)return bad("academic","degree","Programme and branch together must be at most 100 characters.");
  const duration=studying?Number(value(f,"duration")):0,year=studying?Number(value(f,"academic_year")):0,system=studying?value(f,"academic_system"):"";
  if(studying&&(!PROGRAMMES[degree].includes(duration)||!Number.isInteger(year)||year<1||year>duration||!SYSTEMS.includes(system)))return bad("academic","academic_year","Select a valid duration, academic system and year.");
  const sem=studying&&system==="Semester"?Number(value(f,"semester")):0;
  if(studying&&system==="Semester"&&!semesterChoices(year).includes(sem))return bad("academic","semester","Semester must match the selected academic year.");
  const academicYear=studying?String(year):applicant==="Graduate"?"graduate":"other";
  const delay=studying?value(f,"completion_delay")||"0":"0";
  if(!["0","1","2","3"].includes(delay))return bad("academic","completion_delay","Select valid additional time.");
  const gradYear=studying?String(expectedGraduation(duration,year)+Number(delay)):"";
  const rollNo=existing0?.roll_no||"",city=value(f,"city"),state=value(f,"state"),linkedin=value(f,"linkedin_url"),whatsapp=value(f,"whatsapp_reminders")==="yes"?1:0;
  const countryPick=value(f,"country"),country=countryPick==="Other"?value(f,"custom_country"):countryPick;
  if(country.length<2||country.length>80)return bad("location","country","Enter your country.");
  if(city.length<2||city.length>60||!/\p{L}/u.test(city)||/[<>\x00-\x1f]/.test(city))return bad("location","city","Enter a valid city.");
  if(country==="India"?!stateOk(state):state.length<2||state.length>80||/[<>\x00-\x1f]/.test(state))return bad("location","state","Enter a valid state or province.");
  if(!linkedinOk(linkedin))return bad("links","linkedin_url");
  const address=value(f,"address"),pincode=value(f,"pincode"),father=existing0?.father_name||"",mother=existing0?.mother_name||"",altRaw=value(f,"alt_phone"),alt=altRaw?indianMobile(altRaw):"",leet=value(f,"leetcode_id"),chef=value(f,"codechef_id");
  const collegeAddress=value(f,"college_address");
  if((studying||collegeAddress)&&!addressOk(collegeAddress))return bad("location","college_address","Enter a valid college address (at least 10 characters).");
  if(address&&!addressOk(address))return bad("location","address","Enter a valid address.");
  if(pincode&&(country==="India"?!pincodeOk(pincode):!/^[A-Za-z0-9 -]{2,20}$/.test(pincode)))return bad("location","pincode","Enter a valid postal code.");
  if(altRaw&&(!alt||alt===phone))return bad("alt","alt_phone","Alternate mobile must be different from your mobile.");
  const chefEmail=value(f,"codechef_email"),collegeEmail=value(f,"college_email");
  if(!profileEmailOk(chefEmail))return bad("coding","codechef_email","Enter your CodeChef registered email address.");
  if(collegeEmail&&!profileEmailOk(collegeEmail))return bad("personal","college_email","Enter a valid college email.");
  if(leet&&!leetcodeOk(leet))return bad("coding","leetcode_id","Enter a valid LeetCode username.");
  if(chef&&(!codechefOk(chef)||!await codechefExists(chef)))return bad("coding","codechef_id","Check your CodeChef username, or leave it blank.");
  const dob=value(f,"dob"),gender=value(f,"gender"),cgpa=value(f,"cgpa"),github=value(f,"github_url"),goal=value(f,"career_goal"),scale=value(f,"grading_scale"),heard=value(f,"heard_from");
  if(!dobOk(dob))return bad("personal","dob","Check your date of birth.");
  if(gender&&!oneOf(gender,GENDERS))return bad("personal","gender","Select a valid gender.");
  if(!SCALES.includes(scale)||(cgpa&&(!/^\d{1,3}(\.\d{1,2})?$/.test(cgpa)||Number(cgpa)>scoreMaximum(scale))))return bad("personal","cgpa","Enter a score within the selected grading scale.");
  if(!githubOk(github))return bad("personal","github_url","Enter a valid GitHub profile link.");
  if(goal&&!oneOf(goal,CAREER_GOALS))return bad("personal","career_goal","Select a valid career goal.");
  if(heard&&!oneOf(heard,HEARD_FROM))return bad("personal","heard_from","Select a valid source.");
  const extra:ProfileDetails={revision:PROFILE_REVISION,status:applicant,degree:degree==="Other"?customDegree:degree,branch,specialisation:value(f,"specialisation"),duration:studying?String(duration):"",system,semester:sem?String(sem):"",session:studying?String(academicSession()):"",nationality:value(f,"nationality"),collegeEmail,affiliatedUniversity:value(f,"affiliated_university"),country,codechefEmail:chefEmail,gradingScale:scale,programmingExperience:value(f,"programming_experience"),internship:value(f,"internship"),workExperience:value(f,"work_experience"),reason:value(f,"reason"),mode:value(f,"learning_mode"),timing:value(f,"preferred_timing"),referral:value(f,"referral"),marketing:value(f,"marketing")==="yes",consentedAt:new Date().toISOString(),resumeName:prev.resumeName||"",completionDelay:delay};
  for(const [field,limit] of Object.entries({specialisation:100,nationality:80,affiliated_university:140,programming_experience:80,internship:500,work_experience:500,reason:500,learning_mode:40,preferred_timing:40,referral:40})){if(value(f,field).length>limit)return bad("personal",field,"This value is too long.");}
  const resume=f.get("resume"),removeResume=value(f,"remove_resume")==="yes";
  let resumeBytes:ArrayBuffer|null=null;
  if(resume instanceof File&&resume.size){
   if(resume.size>1024*1024||resume.type!=="application/pdf")return bad("file","resume","Choose a PDF up to 1 MB.");
   resumeBytes=await resume.arrayBuffer();
   if(signature(new Uint8Array(resumeBytes))!=="application/pdf")return bad("file","resume","Choose a valid PDF.");
   extra.resumeName=resume.name.replace(/[^\p{L}\p{N} ._-]/gu,"").slice(0,100)||"resume.pdf";
  }else if(removeResume)extra.resumeName="";
  const account=await db().prepare("SELECT username FROM student_accounts WHERE id=?").bind(student).first<{username:string}>();
  const wanted=value(f,"username").toLowerCase();
  if(account?.username.startsWith("g-")){
   // Google sign-ups start with a generated username; they pick their own here, once.
   if(!/^[a-z0-9_.-]{3,32}$/.test(wanted)||wanted.startsWith("g-"))return bad("username","username");
   const taken=await db().prepare("UPDATE student_accounts SET username=? WHERE id=? AND substr(username,1,2)='g-' AND NOT EXISTS (SELECT 1 FROM student_accounts WHERE username=?)").bind(wanted,student,wanted).run();
   if(!taken.meta.changes)return bad("username-taken","username");
  }
  const existing=await studentProfile(student);
  // College IDs are no longer collected or verified; anything stored earlier is left untouched.
  const key=existing?.college_id_key??"",status=existing?.id_status??"none";
  try{
   const d=db();
   const profileWrite=d.prepare(`INSERT INTO student_onboarding (student_id,phone,college_type,college_name,programme,academic_year,college_id_key,id_status,completed_at,reviewed_at,privacy_version,roll_no,city,state,linkedin_url,whatsapp_reminders,address,pincode,father_name,mother_name,alt_phone,leetcode_id,codechef_id,dob,gender,graduation_year,cgpa,github_url,career_goal,heard_from,college_address,profile_details)
    VALUES (?,?,?,?,?,?,?,?,?,'',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(student_id) DO UPDATE SET phone=excluded.phone,college_type=excluded.college_type,college_name=excluded.college_name,
    programme=excluded.programme,academic_year=excluded.academic_year,college_id_key=excluded.college_id_key,
    id_status=excluded.id_status,completed_at=excluded.completed_at,privacy_version=excluded.privacy_version,roll_no=excluded.roll_no,city=excluded.city,state=excluded.state,linkedin_url=excluded.linkedin_url,whatsapp_reminders=excluded.whatsapp_reminders,address=excluded.address,pincode=excluded.pincode,father_name=excluded.father_name,mother_name=excluded.mother_name,alt_phone=excluded.alt_phone,leetcode_id=excluded.leetcode_id,codechef_id=excluded.codechef_id,dob=excluded.dob,gender=excluded.gender,graduation_year=excluded.graduation_year,cgpa=excluded.cgpa,github_url=excluded.github_url,career_goal=excluded.career_goal,heard_from=excluded.heard_from,college_address=excluded.college_address,profile_details=excluded.profile_details,reviewed_at=CASE WHEN excluded.id_status='pending' OR excluded.college_type='other' THEN '' ELSE student_onboarding.reviewed_at END`)
   .bind(student,phone,collegeType,collegeName,programme,academicYear,key,status,new Date().toISOString(),STUDENT_PRIVACY_VERSION,rollNo,city,state,linkedin,whatsapp,address,pincode,father,mother,alt,leet,chef,dob,gender,gradYear,cgpa,github,goal,heard,collegeAddress,JSON.stringify(extra));
   const writes=[profileWrite,d.prepare("UPDATE student_accounts SET full_name=? WHERE id=?").bind(fullName,student)];
   if(resumeBytes)writes.push(d.prepare("INSERT INTO student_profile_resumes(student_id,content,updated_at) VALUES(?,?,?) ON CONFLICT(student_id) DO UPDATE SET content=excluded.content,updated_at=excluded.updated_at").bind(student,resumeBytes,new Date().toISOString()));
   else if(removeResume)writes.push(d.prepare("DELETE FROM student_profile_resumes WHERE student_id=?").bind(student));
   await d.batch(writes);
  }catch{return fail("Could not save profile. Try again.",503);}
  if(f.has("skillLevel")||f.has("skills")||f.getAll("interests").length)await writeLearningProfile("student:"+student,preferencesFromForm(f));
  if(!existing)await notify(student,"profile","Profile saved","Verify your email and mobile number to finish setting up your profile.","/profile/verify");
  const gaps=await profileGaps(student);
  const to=gaps.some(g=>g.key==="email-otp"||g.key==="mobile-otp")?"/profile/verify?"+new URLSearchParams({next:safeNext("student",next)}):safeNext("student",next);
  return json?new Response(JSON.stringify({ok:true,to}),{headers:{...headers,"content-type":"application/json"}}):redirect(to);
 }
 if(role==="faculty"){
  const account=await getFacultySession(req.headers);
  if(!account)return fail("Faculty sign-in required.",401);
  const department=value(f,"department"),designation=value(f,"designation"),qualification=value(f,"qualification"),bio=value(f,"bio");
  if(department.length<2||department.length>120||designation.length<2||designation.length>100||
    qualification.length<2||qualification.length>160||bio.length>300)return back(role,next,"faculty");
  await db().prepare(`INSERT INTO faculty_onboarding(account_id,phone,department,designation,qualification,bio,completed_at) VALUES(?,?,?,?,?,?,?)
   ON CONFLICT(account_id) DO UPDATE SET phone=excluded.phone,department=excluded.department,designation=excluded.designation,qualification=excluded.qualification,bio=excluded.bio,completed_at=excluded.completed_at`)
  .bind(account.id,phone,department,designation,qualification,bio,new Date().toISOString()).run();
  return redirect(safeNext("faculty",next));
 }
 return fail("Unknown profile role.");
}
