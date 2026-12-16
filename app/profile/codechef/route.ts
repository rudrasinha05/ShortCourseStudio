import {requestIdentity} from "@/lib/portals";
import {studentAccountId} from "@/lib/onboarding";
import {codechefOk} from "@/lib/profile-rules";
import {codechefStatus} from "@/lib/codechef";
export const dynamic="force-dynamic";
// Lets a signed-in student's profile form confirm a CodeChef username exists while typing.
export async function GET(req:Request){
 const headers={"Cache-Control":"private, no-store"};
 if(!studentAccountId(requestIdentity(req.headers)?.id??""))return Response.json({status:"auth"},{status:401,headers});
 const u=(new URL(req.url).searchParams.get("u")??"").trim();
 if(!codechefOk(u))return Response.json({status:"format"},{headers});
 return Response.json({status:await codechefStatus(u)},{headers});
}
