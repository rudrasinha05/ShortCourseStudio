import {clearPortalCookie,deactivatePortal} from "@/lib/portal-session";
import {db} from "@/lib/enrollment";
import {completeFacultyOAuth,facultyAuthLink as formLink,facultyAuthRedirect as move} from "@/lib/faculty-oauth-callback";
import {approvedFormOrigin} from "@/lib/same-origin-form";
import {submitFacultyProfile} from "@/lib/portals";
import {
 authenticateFaculty,beginFacultyOAuth,facultyPath,facultyView,
 getFacultySession,loginFields,makeCookie,newFacultySession,oauthName,providerAvailable,rateFaculty,
 readCookie,registerFaculty,revokeFacultySession,sendFacultyVerification,sessionName,signupFields,
 takeFacultyOAuth,usesSharedFacultyGoogle,verifyFacultyEmail,
} from "@/lib/faculty-auth";

export const dynamic="force-dynamic";
type Context={params:Promise<{action:string[]}>};
function status(code:number){
 return new Response(code===403?"Submit this form from the Faculty Portal.":"Faculty account action not found.",{status:code,headers:{"cache-control":"private, no-store"}});
}
async function readForm(req:Request){
 if(req.headers.get("content-type")?.split(";")[0]!=="application/x-www-form-urlencoded"||!req.body)return null;
 const reader=req.body.getReader(), parts:Uint8Array[]=[];
 let length=0;
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   length+=value.length;if(length>8192){await reader.cancel();return null;}
   parts.push(value);
  }
 }finally{reader.releaseLock();}
 const bytes=new Uint8Array(length);let offset=0;
 for(const part of parts){bytes.set(part,offset);offset+=part.length;}
 return new URLSearchParams(new TextDecoder().decode(bytes));
}
export async function POST(req:Request,{params}:Context){
 const url=new URL(req.url);
 if(!approvedFormOrigin(req))return status(403);
 const actions=(await params).action;
 if(actions.length===2&&actions[0]==="google"&&actions[1]==="start"){
  const form=await readForm(req);if(!form)return status(403);
  const view=facultyView(form.get("view"));
  try{
   if(!providerAvailable("google"))return move(formLink("signin","provider-unconfigured",view));
   if(!await rateFaculty(req.headers,"oauth"))return move(formLink("signin","rate",view));
   const launch=await beginFacultyOAuth("google",url.origin,view);
   return launch?move(launch.url,[launch.cookie]):move(formLink("signin","provider-unconfigured",view));
  }catch{return move(formLink("signin","unavailable",view));}
 }
 if(actions.length!==1)return status(404);
 const action=actions[0],previous=readCookie(req.headers,sessionName);
 const expire=[makeCookie(sessionName,"",0),makeCookie(oauthName,"",0)];
 if(action==="logout"){
  await revokeFacultySession(previous);
  const state=readCookie(req.headers,oauthName);
  if(state)for(const provider of ["google","github"] as const)if(await takeFacultyOAuth(provider,state,req.headers))break;
  await deactivatePortal(req.headers,db());
  return move("/faculty/login",[...expire,clearPortalCookie()]);
 }
 const f=await readForm(req);if(!f)return status(403);
 const view=facultyView(f.get("view")), values=Object.fromEntries(f),target=facultyPath(view);
 if(action==="profile"){
  const profileResult=(result:string)=>move(target+(view?"&":"?")+"message="+result+"#faculty-profile-form");
  try{
   const account=await getFacultySession(req.headers);
   if(!account?.verified_at)return new Response("Sign in to a verified faculty account before submitting a profile.",{status:403,headers:{"cache-control":"private, no-store"}});
   return profileResult(await submitFacultyProfile(account.id,name=>f.get(name)??""));
  }catch{return profileResult("profile-retry");}
 }
 try{
  if(action==="signin"){
   const parsed=loginFields.safeParse(values);
   if(!parsed.success)return move(formLink("signin","invalid-login",view));
   if(!await rateFaculty(req.headers,"signin",parsed.data.username))return move(formLink("signin","rate",view));
   const account=await authenticateFaculty(parsed.data);
   if(!account)return move(formLink("signin","invalid-login",view));
   await deactivatePortal(req.headers,db());
   return move(target,[await newFacultySession(account,previous),clearPortalCookie()]);
  }
  if(action==="signup"){
   const parsed=signupFields.safeParse(values);
   if(!parsed.success)return move(formLink("signup","invalid-signup",view));
   if(!await rateFaculty(req.headers,"signup",parsed.data.email,3))return move(formLink("signup","rate",view));
   const account=await registerFaculty(parsed.data);
   if(typeof account==="string")return move(formLink("signup",account,view));
   const cookie=await newFacultySession(account,previous);
   const message=await sendFacultyVerification(account,url.origin);
   await deactivatePortal(req.headers,db());
   return move(target+(view?"&":"?")+"auth="+message,[cookie,clearPortalCookie()]);
  }
  if(action==="verify"||action==="resend"){
   const raw=f.get("token")??"";
   const account=await getFacultySession(req.headers);
   if(!account)return move(action==="verify"&&/^[a-f0-9]{64}$/.test(raw)?formLink("verify","verify-signin","",raw):formLink("signin","verify-signin"));
   if(account.verified_at)return move(target);
   if(action==="resend"){
    const message=await rateFaculty(req.headers,"email",account.id,3)?await sendFacultyVerification(account,url.origin):"rate";
    return move(target+(view?"&":"?")+"auth="+message);
   }
   return await verifyFacultyEmail(account,raw)?move("/faculty?auth=email-verified"):move(formLink("verify","verify-invalid"));
  }
  return status(404);
 }catch{
  return move(formLink(action==="signup"?"signup":"signin","unavailable",view));
 }
}
export async function GET(req:Request,{params}:Context){
 const url=new URL(req.url),[p,step,...rest]=(await params).action;
 if((p!=="google"&&p!=="github")||rest.length||!["start","callback"].includes(step))return status(404);
 const view=facultyView(url.searchParams.get("view"));
 if(step==="callback"){
  if(p==="google"&&usesSharedFacultyGoogle())return move(formLink("signin","oauth-expired",view));
  return providerAvailable(p)?completeFacultyOAuth(req,p):move(formLink("signin","provider-unconfigured",view));
 }
 if(p==="google")return move("/faculty/login"+(view?"?view="+view:""));
 if(!providerAvailable(p))return move(formLink("signin","provider-unconfigured",view));
 try{
  if(!await rateFaculty(req.headers,"oauth"))return move(formLink("signin","rate",view));
  const launch=await beginFacultyOAuth(p,url.origin,view);
  return launch?move(launch.url,[launch.cookie]):move(formLink("signin","provider-unconfigured",view));
 }catch{return move(formLink("signin","unavailable",view));}
}
