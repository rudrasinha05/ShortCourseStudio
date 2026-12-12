import {facultyPost} from "@/lib/faculty-missing-actions";
import {saveFinalResult} from "@/lib/scenarios-staff";
export const dynamic="force-dynamic";
export const POST=(req:Request)=>facultyPost(req,{flag:"final_result_link",back:"/faculty/final-results",run:(desk,f)=>saveFinalResult(desk,f.get("application")??"",f.get("score")??"",f.get("url")??"",f.get("note")??"")});
