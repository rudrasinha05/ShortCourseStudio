import {studentPost} from "@/lib/academic-actions";
export const dynamic="force-dynamic";
export const POST=(req:Request)=>studentPost(req);
