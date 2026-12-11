import {logDownload,studentExport} from "@/lib/support-and-data";
import {flagOn,limited,noStore,studentFrom,text} from "@/lib/support-data-http";
export const dynamic="force-dynamic";

// Returns only the signed-in student's own data. Same-origin fetches only.
export async function GET(req:Request){
 if(!await flagOn("student_data_requests"))return text("Not found.",404);
 const site=req.headers.get("sec-fetch-site");
 if(site==="cross-site"||site==="same-site")return text("Invalid request origin.",403);
 const user=studentFrom(req.headers);
 if(!user)return text("Sign in as a student.",401);
 if(!await limited(req,"data-download",user.id))return text("Too many requests. Try again later.",429);
 const data=await studentExport(user);
 await logDownload(user);
 return new Response(JSON.stringify(data,null,2),{status:200,headers:{...noStore,"Content-Type":"application/json; charset=utf-8","Content-Disposition":"attachment; filename=\"my-data.json\""}});
}
