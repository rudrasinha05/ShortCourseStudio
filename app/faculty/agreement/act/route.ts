import {facultyPost} from "@/lib/faculty-missing-actions";
import {signAgreement} from "@/lib/faculty-missing";
export const dynamic="force-dynamic";
export const POST=(req:Request)=>facultyPost(req,{flag:"faculty_agreement",back:"/faculty/agreement",run:(desk,f)=>signAgreement(desk,f.get("name")??"",f.get("consent")??"")});
