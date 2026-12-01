import {db} from "@/lib/enrollment";
export const dynamic="force-dynamic";
// Tells the sign-up and profile forms whether a username is free. It reveals nothing else about an account.
export async function GET(req:Request){
 const name=(new URL(req.url).searchParams.get("u")??"").trim().toLowerCase();
 const headers={"Cache-Control":"no-store"};
 if(!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(name)||name.startsWith("g-"))return Response.json({available:false,reason:"format"},{headers});
 const taken=await db().prepare("SELECT 1 AS t FROM student_accounts WHERE username=?").bind(name).first();
 return Response.json({available:!taken,reason:taken?"taken":"ok"},{headers});
}
