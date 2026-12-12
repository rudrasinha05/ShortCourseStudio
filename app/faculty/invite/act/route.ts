import {facultyPost} from "@/lib/faculty-missing-actions";
import {decideInvite} from "@/lib/faculty-missing";
export const dynamic="force-dynamic";
export const POST=(req:Request)=>facultyPost(req,{flag:"faculty_invites",back:"/faculty/invite",run:(desk,f)=>decideInvite(desk,f.get("id")??"",f.get("decision")??"",f.get("note")??"")});
