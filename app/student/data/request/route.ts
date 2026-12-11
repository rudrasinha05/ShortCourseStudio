import {requestDeletion} from "@/lib/support-and-data";
import {flagOn,limited,readForm,redirectTo,studentFrom,text} from "@/lib/support-data-http";
export const dynamic="force-dynamic";

export async function POST(req:Request){
 if(!await flagOn("student_data_requests"))return text("Not found.",404);
 const checked=await readForm(req);
 if(checked.error)return checked.error;
 const user=studentFrom(req.headers);
 if(!user)return text("Sign in as a student.",401);
 if(checked.form.get("confirm")!=="DELETE")return redirectTo("/student/data?message=confirm");
 if(!await limited(req,"data-request",user.id))return text("Too many requests. Try again later.",429);
 const result=await requestDeletion(user,checked.form.get("note"));
 return redirectTo("/student/data?message="+result);
}
