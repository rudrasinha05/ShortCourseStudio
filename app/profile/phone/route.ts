import {requestIdentity} from "@/lib/portals";
import {studentAccountId,phoneTakenByOther} from "@/lib/onboarding";
import {indianMobile} from "@/lib/profile-rules";
import {checkRateLimit} from "@/lib/rate-limit";
export const dynamic="force-dynamic";
// Tells a signed-in student whether a mobile number already belongs to another account. Signed-in only, so it cannot be used to look numbers up anonymously.
export async function GET(req:Request){
 const headers={"Cache-Control":"private, no-store"};
 const me=studentAccountId(requestIdentity(req.headers)?.id??"");
 if(!me)return Response.json({taken:false,reason:"auth"},{status:401,headers});
 // Stops a signed-in student from using this check to probe which mobile numbers are registered.
 if(!await checkRateLimit(req.headers,{action:"phone-taken",subject:me,limit:30,ipLimit:90,unknownIpLimit:300}))return Response.json({taken:false,reason:"rate"},{status:429,headers:{...headers,"Retry-After":"900"}});
 const phone=indianMobile(new URL(req.url).searchParams.get("p")??"");
 if(!phone)return Response.json({taken:false,reason:"format"},{headers});
 return Response.json({taken:await phoneTakenByOther(phone,me),reason:"ok"},{headers});
}
