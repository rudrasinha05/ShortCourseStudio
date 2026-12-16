import {STUDENT_PRIVACY_VERSION} from "@/lib/student-privacy";
import {cfg,db} from "@/lib/enrollment";
import {requestIdentity} from "@/lib/portals";
import {getFacultySession} from "@/lib/faculty-auth";
import {portalRoleHeader,safePortalTarget} from "@/lib/portal-session";
import {studentAccountId,studentProfile,profileGaps,profileErrorMessage,type ProfileError} from "@/lib/onboarding";
import {normalizePhone} from "@/lib/contact-otp";
import {indianMobile,rollNoOk,cityOk,stateOk,linkedinOk,addressOk,pincodeOk,fullNameOk,leetcodeOk,codechefOk,dobOk,graduationYearOk,cgpaOk,githubOk,oneOf,GENDERS,CAREER_GOALS} from "@/lib/profile-rules";
import {preferencesFromForm} from "@/lib/learning-preferences";
import {writeLearningProfile} from "@/lib/student-learning-profile";
import {GLBAJAJ,OTHER_COLLEGE,isListedCollege} from "@/lib/colleges";
import {notify} from "@/lib/student-notifications";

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
// CodeChef username check: only a definite "not found" (404) rejects. Network problems never block the student.
async function codechefExists(user:string){
 try{const r=await fetch("https://www.codechef.com/users/"+encodeURIComponent(user),{method:"GET",redirect:"manual",headers:{"user-agent":"ShortCourseStudio profile check"},signal:AbortSignal.timeout(4000)});return r.status!==404;}catch{return true;}
}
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
  if(value(f,"consent")!=="yes"||value(f,"privacy_version")!==STUDENT_PRIVACY_VERSION)return bad("consent","consent");
  const pickedBajaj=value(f,"college_pick")===GLBAJAJ,collegeType=pickedBajaj?"glbajaj":value(f,"college_pick")?"other":value(f,"college_type"),pick=value(f,"college_pick"),collegeName=collegeType==="glbajaj"?"GL Bajaj Institute of Technology":pick===OTHER_COLLEGE?value(f,"college_name"):isListedCollege(pick)?pick:"",
   programme=value(f,"programme"),academicYear=value(f,"academic_year");
  if(!["glbajaj","other"].includes(collegeType)||collegeName.length<3||collegeName.length>140)return bad("academic",pick===OTHER_COLLEGE?"college_name":"college_pick","Select your college, or type its name.");
  if(programme.length<2||programme.length>100)return bad("academic","programme","Select your programme and branch.");
  if(!["1","2","3","4","5+","graduate","other"].includes(academicYear))return bad("academic","academic_year","Select your academic year.");
  const rollNo=value(f,"roll_no"),city=value(f,"city"),state=value(f,"state"),linkedin=value(f,"linkedin_url"),whatsapp=value(f,"whatsapp_reminders")==="yes"?1:0;
  if(!rollNoOk(rollNo))return bad("location","roll_no","Roll number: 3–20 letters, numbers, slash, dash or underscore.");
  if(!cityOk(city))return bad("location","city","Enter your city using letters only.");
  if(!stateOk(state))return bad("location","state","Select your state.");
  if(!linkedinOk(linkedin))return bad("links","linkedin_url");
  const address=value(f,"address"),pincode=value(f,"pincode"),father=value(f,"father_name"),mother=value(f,"mother_name"),altRaw=value(f,"alt_phone"),alt=altRaw?indianMobile(altRaw):"",leet=value(f,"leetcode_id"),chef=value(f,"codechef_id");
  const collegeAddress=value(f,"college_address");
  if(!addressOk(collegeAddress))return bad("location","college_address","Enter the college address (at least 10 characters).");
  if(!addressOk(address))return bad("location","address","Enter your home address (at least 10 characters).");
  if(!pincodeOk(pincode))return bad("location","pincode","Enter a valid 6-digit PIN code.");
  if(!fullNameOk(father))return bad("family","father_name","Enter your father’s name using letters only.");
  if(!fullNameOk(mother))return bad("family","mother_name","Enter your mother’s name using letters only.");
  if(altRaw&&(!alt||alt===phone))return bad("alt","alt_phone","Alternate mobile must be a valid number different from your mobile.");
  if(leet&&!leetcodeOk(leet))return bad("coding","leetcode_id","LeetCode username: 2–25 letters, numbers, underscore or dash.");
  if(!codechefOk(chef))return bad("coding","codechef_id","CodeChef username: 3–14 characters, start with a letter.");
  if(!await codechefExists(chef))return bad("coding","codechef_id","This CodeChef username was not found. Check the spelling on codechef.com.");
  const dob=value(f,"dob"),gender=value(f,"gender"),gradYear=value(f,"graduation_year"),cgpa=value(f,"cgpa"),github=value(f,"github_url"),goal=value(f,"career_goal");
  if(!dobOk(dob))return bad("personal","dob","Check your date of birth.");
  if(!oneOf(gender,GENDERS))return bad("personal","gender","Select your gender.");
  if(!graduationYearOk(gradYear))return bad("personal","graduation_year","Select a valid graduation year.");
  if(!cgpaOk(cgpa))return bad("personal","cgpa","Enter a valid CGPA or percentage.");
  if(!githubOk(github))return bad("personal","github_url","Enter a GitHub link such as https://github.com/your-name");
  if(!oneOf(goal,CAREER_GOALS))return bad("personal","career_goal","Select your career goal.");
  const account=await db().prepare("SELECT username FROM student_accounts WHERE id=?").bind(student).first<{username:string}>();
  const wanted=value(f,"username").toLowerCase();
  if(account?.username.startsWith("g-")){
   // Google sign-ups start with a generated username; they pick their own here, once.
   if(!/^[a-z0-9_.-]{3,32}$/.test(wanted)||wanted.startsWith("g-"))return bad("username","username");
   const taken=await db().prepare("UPDATE student_accounts SET username=? WHERE id=? AND substr(username,1,2)='g-' AND NOT EXISTS (SELECT 1 FROM student_accounts WHERE username=?)").bind(wanted,student,wanted).run();
   if(!taken.meta.changes)return bad("username-taken","username");
  }
  const existing=await studentProfile(student);
  const uploaded=f.get("college_id");
  const file=uploaded instanceof File&&uploaded.size>0?uploaded:null;
  if(file&&collegeType!=="glbajaj")return back(role,next,"other");
  let key=collegeType==="glbajaj"?existing?.college_id_key??"":"",status=collegeType==="glbajaj"?existing?.id_status??"none":"none";
  if(file){
   if(file.size>max||file.size<16)return back(role,next,"file");
   const bytes=new Uint8Array(await file.arrayBuffer()),detected=signature(bytes);
   if(!detected||detected!==file.type)return back(role,next,"format");
   if(!cfg.BUCKET)return fail("Private college ID storage is unavailable. Please try again later.",503);
   key="college-ids/"+student+"/"+crypto.randomUUID();
   await cfg.BUCKET.put(key,bytes,{httpMetadata:{contentType:detected}});
   status="pending";
  }
  try{
   await db().prepare(`INSERT INTO student_onboarding (student_id,phone,college_type,college_name,programme,academic_year,college_id_key,id_status,completed_at,reviewed_at,privacy_version,roll_no,city,state,linkedin_url,whatsapp_reminders,address,pincode,father_name,mother_name,alt_phone,leetcode_id,codechef_id,dob,gender,graduation_year,cgpa,github_url,career_goal,heard_from,college_address)
    VALUES (?,?,?,?,?,?,?,?,?,'',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(student_id) DO UPDATE SET phone=excluded.phone,college_type=excluded.college_type,college_name=excluded.college_name,
    programme=excluded.programme,academic_year=excluded.academic_year,college_id_key=excluded.college_id_key,
    id_status=excluded.id_status,completed_at=excluded.completed_at,privacy_version=excluded.privacy_version,roll_no=excluded.roll_no,city=excluded.city,state=excluded.state,linkedin_url=excluded.linkedin_url,whatsapp_reminders=excluded.whatsapp_reminders,address=excluded.address,pincode=excluded.pincode,father_name=excluded.father_name,mother_name=excluded.mother_name,alt_phone=excluded.alt_phone,leetcode_id=excluded.leetcode_id,codechef_id=excluded.codechef_id,dob=excluded.dob,gender=excluded.gender,graduation_year=excluded.graduation_year,cgpa=excluded.cgpa,github_url=excluded.github_url,career_goal=excluded.career_goal,heard_from=excluded.heard_from,college_address=excluded.college_address,reviewed_at=CASE WHEN excluded.id_status='pending' OR excluded.college_type='other' THEN '' ELSE student_onboarding.reviewed_at END`)
   .bind(student,phone,collegeType,collegeName,programme,academicYear,key,status,new Date().toISOString(),STUDENT_PRIVACY_VERSION,rollNo,city,state,linkedin,whatsapp,address,pincode,father,mother,alt,leet,chef,dob,gender,gradYear,cgpa,github,goal,"",collegeAddress).run();
  }catch{if(file&&key)await cfg.BUCKET?.delete(key);return fail("Could not save profile. Try again.",503);}
  if(f.has("skillLevel")||f.has("skills")||f.getAll("interests").length)await writeLearningProfile("student:"+student,preferencesFromForm(f));
  if(file&&existing?.college_id_key&&existing.college_id_key!==key)await cfg.BUCKET?.delete(existing.college_id_key);
  if(collegeType==="other"&&existing?.college_id_key)await cfg.BUCKET?.delete(existing.college_id_key);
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
  // This must never create/activate an admin-controlled faculty directory profile.
  return redirect(safeNext("faculty",next));
 }
 return fail("Unknown profile role.");
}
