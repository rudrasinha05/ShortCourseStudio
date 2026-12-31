import {cfg,db} from "@/lib/enrollment";
import {facultyPhotoKey} from "@/lib/faculty-photo";
import {isExternalExpert} from "@/lib/public-instructor";
import {z} from "zod";

export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};

export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 if(!z.string().uuid().safeParse(id).success)return new Response(null,{status:404,headers});
 const active=await db().prepare("SELECT 1 FROM faculty_profiles WHERE id=? AND active=1").bind(id).first();
 const photo=active&&!await isExternalExpert(id)?await cfg.BUCKET?.get(facultyPhotoKey(id)):null;
 return photo?new Response(photo.body,{headers:{...headers,"Content-Type":"image/png"}}):new Response(null,{status:404,headers});
}
