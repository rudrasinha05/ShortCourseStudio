import {facultyPost} from "@/lib/faculty-missing-actions";
import {decideFlagReview,openFlagReview} from "@/lib/academic-extensions";
export const dynamic="force-dynamic";
export const POST=(req:Request)=>facultyPost(req,{flag:"proctoring_review",back:"/faculty/flags",run:async(desk,f)=>{
 const intent=f.get("intent");
 if(intent==="flag-open")return openFlagReview(desk,f.get("application")??"",Number(f.get("day")));
 if(intent==="flag-decide")return decideFlagReview(desk,f.get("id")??"",f.get("decision")??"",f.get("note")??"");
 return "invalid";
}});
