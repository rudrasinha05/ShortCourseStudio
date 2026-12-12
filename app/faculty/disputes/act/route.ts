import {facultyPost} from "@/lib/faculty-missing-actions";
import {resolveDispute} from "@/lib/academic-extensions";
export const dynamic="force-dynamic";
export const POST=(req:Request)=>facultyPost(req,{flag:"marks_dispute",back:"/faculty/disputes",run:(desk,f)=>resolveDispute(desk,f.get("id")??"",f.get("decision")??"",f.get("note")??"")});
