import {requestIdentity} from "@/lib/portals";
import {studentAccountId,phoneTakenByOther} from "@/lib/onboarding";
import {indianMobile} from "@/lib/profile-rules";
export const dynamic="force-dynamic";
// Tells a signed-in student whether a mobile number already belongs to another account. Signed-in only, so it cannot be used to look numbers up anonymously.
export async function GET(req:Request){
 const headers={"Cache-Control":"private, no-store"};
 const me=studentAccountId(requestIdentity(req.headers)?.id??"");
 if(!me)return Response.json({taken:false,reason:"auth"},{status:401,headers});
 const phone=indianMobile(new URL(req.url).searchParams.get("p")??"");
 if(!phone)return Response.json({taken:false,reason:"format"},{headers});
 return Response.json({taken:await phoneTakenByOther(phone,me),reason:"ok"},{headers});
}
