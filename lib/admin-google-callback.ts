import {adminGoogleConfigured,clearAdminGoogleState,googleAdminAccount,takeGoogleAdminRequest} from "./admin-login";
import {db} from "./enrollment";
import {delegatedAdminSession,nativeAdminSession} from "./portal-session";

export const adminLoginError=(error:string)=>"/admin/login?error="+error;
export function adminAuthRedirect(url:string,value?:string){
 const headers=new Headers({location:url,"cache-control":"private, no-store","referrer-policy":"no-referrer"});
 if(value)headers.append("set-cookie",value);
 return new Response(null,{status:303,headers});
}
export async function completeAdminGoogle(req:Request){
 const url=new URL(req.url),expiry=clearAdminGoogleState();
 const fail=(error:string)=>adminAuthRedirect(adminLoginError(error),expiry);
 if(!adminGoogleConfigured())return fail("google-unavailable");
 try{
  const flow=await takeGoogleAdminRequest(req,url.searchParams.get("state")??"");
  if(!flow)return fail("google-session");
  if(url.searchParams.has("error"))return fail("google-cancelled");
  const account=await googleAdminAccount(url.origin,url.searchParams.get("code")??"",flow);
  if(!account)return fail("google-denied");
  const session=account.kind==="owner"?await nativeAdminSession(req,db(),account.email,"google",[expiry]):await delegatedAdminSession(req,db(),account.id,[expiry]);
  session.headers.set("referrer-policy","no-referrer");
  return session;
 }catch{return fail("unavailable");}
}
