import {requestWithdrawal,refPattern} from "@/lib/student-missing";
import {flagOn,limited,readForm,redirectTo,studentFrom,text} from "@/lib/support-data-http";
export const dynamic="force-dynamic";

export async function POST(req:Request){
 if(!await flagOn("student_withdraw"))return text("Not found.",404);
 const checked=await readForm(req);
 if(checked.error)return checked.error;
 const user=studentFrom(req.headers);
 if(!user)return text("Sign in as a student.",401);
 const course=checked.form.get("course")??"";
 if(!refPattern.test(course)||checked.form.get("confirm")!=="WITHDRAW")return redirectTo("/student/withdraw?course="+encodeURIComponent(refPattern.test(course)?course:"")+"&notice=confirm");
 if(!await limited(req,"student-withdraw",user.id))return text("Too many requests. Try again later.",429);
 const out=await requestWithdrawal(user.id,course,checked.form.get("reason")??"");
 if(!out.ok){
  if(out.status===404)return text("Not found.",404);
  return redirectTo("/student/withdraw?course="+encodeURIComponent(course)+"&notice=error");
 }
 return redirectTo("/student/withdraw?course="+encodeURIComponent(course)+"&notice="+out.message);
}
