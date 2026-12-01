import {requestIdentity} from "@/lib/portals";
import {portalRoleHeader,safePortalTarget} from "@/lib/portal-session";
import {studentAccountId,studentProfile} from "@/lib/onboarding";
import {sendOtp,verifyOtp} from "@/lib/contact-otp";
import {notify} from "@/lib/student-notifications";

export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
export async function POST(req:Request,{params}:{params:Promise<{action:string}>}){
 const origin=req.headers.get("origin"),site=req.headers.get("sec-fetch-site"),own=new URL(req.url).origin;
 if(site==="cross-site"||(origin!==own&&((origin!==null&&origin!=="null")||site!=="same-origin")))return new Response("Submit this form from Short Course Studio.",{status:403,headers});
 const action=(await params).action;
 if(action!=="send"&&action!=="verify")return new Response(null,{status:404});
 if(req.headers.get(portalRoleHeader)!=="student")return new Response("Student sign-in required.",{status:401,headers});
 const id=studentAccountId(requestIdentity(req.headers)?.id??"");
 if(!id)return new Response("Student sign-in required.",{status:401,headers});
 let form:FormData;try{form=await req.formData();}catch{return new Response(null,{status:400,headers});}
 const text=(k:string)=>typeof form.get(k)==="string"?String(form.get(k)).trim():"";
 const channel=text("channel")==="phone"?"phone":"email",next=safePortalTarget(text("next")||"/student");
 const back=(result:string)=>new Response(null,{status:303,headers:{...headers,location:"/profile/verify?"+new URLSearchParams({next,channel,result})}});
 const profile=await studentProfile(id);if(!profile)return back("invalid");
 if(action==="send"){
  const target=channel==="phone"?profile.phone:requestIdentity(req.headers)?.email??"";
  return back(await sendOtp(id,channel,target));
 }
 const result=await verifyOtp(id,channel,text("code"));
 if(result==="verified")await notify(id,"profile",channel==="email"?"Email verified":"Mobile number verified","Thank you. This helps us keep your account secure.","/student");
 return back(result);
}
