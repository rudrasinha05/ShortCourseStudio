import {studentReply} from "@/lib/support-and-data";
import {flagOn,limited,readForm,redirectTo,studentFrom,text} from "@/lib/support-data-http";
export const dynamic="force-dynamic";

export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){
 if(!await flagOn("support_threads"))return text("Not found.",404);
 const {id}=await params;
 const checked=await readForm(req);
 if(checked.error)return checked.error;
 const user=studentFrom(req.headers);
 if(!user)return text("Sign in as a student.",401);
 if(!await limited(req,"support-reply",user.id))return text("Too many requests. Try again later.",429);
 const result=await studentReply(user.id,id,checked.form.get("body"));
 if(result==="not-found")return text("Not found.",404);
 return redirectTo("/student/support/"+encodeURIComponent(id)+"?message="+result);
}
