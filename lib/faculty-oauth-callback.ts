import {db} from "./enrollment";
import {clearPortalCookie,deactivatePortal} from "./portal-session";
import {facultyOAuthAccount,facultyPath,facultyProviderProfile,facultyView,makeCookie,newFacultySession,oauthName,readCookie,sessionName,takeFacultyOAuth,type Provider} from "./faculty-auth";

export function facultyAuthRedirect(location:string,cookies:string[]=[]){
 const headers=new Headers({location,"cache-control":"private, no-store","referrer-policy":"no-referrer"});
 for(const value of cookies)headers.append("set-cookie",value);
 return new Response(null,{status:303,headers});
}
export function facultyAuthLink(mode:string,message:string,view:unknown="",token=""){
 const params=new URLSearchParams({mode,message});
 const section=facultyView(view);
 if(section)params.set("view",section);
 if(token)params.set("token",token);
 return "/faculty/login?"+params;
}
export async function completeFacultyOAuth(req:Request,provider:Provider){
 const url=new URL(req.url),expiry=makeCookie(oauthName,"",0);
 let view="";
 const fail=(message:string)=>facultyAuthRedirect(facultyAuthLink("signin",message,view),[expiry]);
 try{
  const attempt=await takeFacultyOAuth(provider,url.searchParams.get("state")??"",req.headers);
  if(!attempt)return fail("oauth-expired");
  view=attempt.return_view;
  const code=url.searchParams.get("code");
  if(!code||url.searchParams.has("error"))return fail("oauth-cancelled");
  const profile=await facultyProviderProfile(provider,url.origin,code,attempt.verifier);
  if(!profile)return fail("oauth-email");
  const account=await facultyOAuthAccount(provider,profile);
  if(!account)return fail("oauth-account");
  const session=await newFacultySession(account,readCookie(req.headers,sessionName));
  await deactivatePortal(req.headers,db());
  return facultyAuthRedirect(facultyPath(view),[expiry,session,clearPortalCookie()]);
 }catch{
  return fail("unavailable");
 }
}
