import {headers} from "next/headers";
import {z} from "zod";
import {db} from "@/lib/enrollment";
import {authenticateFaculty,rateFaculty,username} from "@/lib/faculty-auth";
import {passwordHash,passwordMatches} from "@/lib/passwords";
import {passwordProblem,fullNameOk,emailOk} from "@/lib/profile-rules";
import {nativePortalSession,portalRoleOf,safePortalTarget} from "@/lib/portal-session";
import {studentProfilePath} from "@/lib/onboarding";
import {notify} from "@/lib/student-notifications";

export const dynamic="force-dynamic";
const credentials=z.object({username,password:z.string().min(1).max(128)});
// Students may sign in with their username or their email address.
const studentLogin=z.object({username:z.string().trim().toLowerCase().min(3).max(160),password:z.string().min(1).max(128)});
const signup=credentials.extend({password:z.string().min(12).max(128),full_name:z.string().trim().min(2).max(100).refine(v=>!/[\x00-\x1f\x7f]/.test(v)),email:z.string().trim().max(160).email().toLowerCase()});
function failure(path:string,mode:string,error:string){
 return new Response(null,{status:303,headers:{location:"/login?"+new URLSearchParams({return_to:path,mode,error}),"cache-control":"private, no-store"}});
}
async function body(req:Request){
 if(!req.body||req.headers.get("content-type")?.split(";")[0]!=="application/x-www-form-urlencoded")return null;
 const reader=req.body.getReader(),decode=new TextDecoder();
 let size=0,text="";
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4096){await reader.cancel();return null;}text+=decode.decode(value,{stream:true});}return Object.fromEntries(new URLSearchParams(text+decode.decode()));}
 finally{reader.releaseLock();}
}
export async function POST(req:Request,{params}:{params:Promise<{action:string}>}){
 const host=new URL(req.url).origin,origin=req.headers.get("origin"),site=req.headers.get("sec-fetch-site");
 if((origin!==host&&((origin!==null&&origin!=="null")||site!=="same-origin"))||site==="cross-site")return new Response(null,{status:403,headers:{"cache-control":"no-store"}});
 const action=(await params).action;
 if(!["signup","signin","staff"].includes(action))return new Response(null,{status:404});
 const fields=await body(req);if(!fields)return new Response(null,{status:400});
 const requested=safePortalTarget(fields.return_to??"/student");
 const target=action==="staff"?"/staff":portalRoleOf(new URL(requested,host).pathname)==="student"?requested:"/student";
 const mode=action==="signup"?"signup":"signin";
 try{
  const form=(action==="signup"?signup:action==="signin"?studentLogin:credentials).safeParse(fields);
  if(!form.success)return failure(target,mode,"invalid");
  if(action==="signup"){
   const v=form.data as z.infer<typeof signup>;
   if(!fullNameOk(v.full_name))return failure(target,mode,"bad-name");
   if(!emailOk(v.email))return failure(target,mode,"bad-email");
   if(passwordProblem(v.password,{username:v.username,email:v.email,name:v.full_name}))return failure(target,mode,"weak-password");
  }
  const name=form.data.username;
  if(!await rateFaculty(await headers(),"site-account-"+action,name,action==="signup"?4:8))return failure(target,mode,"rate");
  const d=db();
  if(action==="signup"){
   const values=signup.parse(fields);
   if(await d.prepare("SELECT 1 FROM student_accounts WHERE username=?").bind(name).first())return failure(target,mode,"username-taken");
   if(await d.prepare("SELECT 1 FROM student_accounts WHERE lower(email)=?").bind(values.email).first())return failure(target,mode,"email-taken");
   const id=crypto.randomUUID(),password=await passwordHash(values.password);
   const result=await d.prepare("INSERT INTO student_accounts(id,username,email,full_name,password,created_at) VALUES (?,?,?,?,?,?) ON CONFLICT(username) DO NOTHING").bind(id,name,values.email,values.full_name,password,Date.now()).run();
   if(result.meta.changes)await notify(id,"welcome","Welcome to Short Course Studio","Complete your profile and verify your email and mobile number to get started.","/profile/complete?role=student&next=%2Fstudent");
   return result.meta.changes?nativePortalSession(req,d,"student",id,studentProfilePath(target)):failure(target,mode,"username-taken");
  }
  if(action==="staff"){
   const account=await authenticateFaculty(form.data);
   if(!account?.verified_at||!await d.prepare("SELECT 1 FROM admin_staff WHERE email=? AND active=1").bind(account.email).first())return failure(target,mode,"staff-denied");
   return nativePortalSession(req,d,"staff",account.id,target);
  }
  let account:{id:string;password:string}|null;
  if(name.includes("@")){
   const rows=(await d.prepare("SELECT id,password FROM student_accounts WHERE lower(email)=? LIMIT 2").bind(name).all<{id:string;password:string}>()).results;
   account=rows.length===1?rows[0]:null; // An email shared by several accounts cannot identify one; use the username.
  }else account=await d.prepare("SELECT id,password FROM student_accounts WHERE username=?").bind(name).first<{id:string;password:string}>();
  if(!await passwordMatches(form.data.password,account?.password)||!account)return failure(target,mode,"invalid-login");
  // The profile questionnaire is only for new sign-ups, never for returning sign-ins.
  return nativePortalSession(req,d,"student",account.id,target);
 }catch{return failure(target,mode,"unavailable");}
}
