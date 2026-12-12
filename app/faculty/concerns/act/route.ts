import {facultyPost} from "@/lib/faculty-missing-actions";
import {fileConcern} from "@/lib/scenarios-staff";
export const dynamic="force-dynamic";
export const POST=(req:Request)=>facultyPost(req,{flag:"conduct_reports",back:"/faculty/concerns",run:(desk,f)=>fileConcern(desk,f.get("kind")??"",f.get("application")??"",f.get("body")??"")});
