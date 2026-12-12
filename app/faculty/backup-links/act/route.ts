import {facultyPost} from "@/lib/faculty-missing-actions";
import {saveBackup} from "@/lib/scenarios-staff";
export const dynamic="force-dynamic";
export const POST=(req:Request)=>facultyPost(req,{flag:"backup_class_link",back:"/faculty/backup-links",run:(desk,f)=>saveBackup(desk,f.get("slug")??"",f.get("batch")??"",f.get("day")??"",f.get("url")??"",f.get("dial")??"",f.get("note")??"",f.get("notify")==="yes")});
