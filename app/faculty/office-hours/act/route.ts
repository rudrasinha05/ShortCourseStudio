import {facultyPost} from "@/lib/faculty-missing-actions";
import {cancelSlot,createSlot} from "@/lib/scenarios-staff";
export const dynamic="force-dynamic";
export const POST=(req:Request)=>facultyPost(req,{flag:"office_hours",back:"/faculty/office-hours",run:async(desk,f)=>{
 if(f.get("intent")==="cancel")return cancelSlot(desk,f.get("id")??"");
 if(f.get("intent")==="create"){const [slug="",batch=""]=(f.get("pair")??"").split("|");return createSlot(desk,slug,batch,f.get("start")??"",f.get("end")??"",f.get("url")??"",f.get("note")??"");}
 return "invalid";
}});
