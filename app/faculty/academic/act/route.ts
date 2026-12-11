import {deskPost} from "@/lib/academic-actions";
export const dynamic="force-dynamic";
export const POST=(req:Request)=>deskPost(req,"faculty");
