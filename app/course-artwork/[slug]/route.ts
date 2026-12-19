import {cfg,lookup} from "@/lib/enrollment";
import {courseArtworkKey,uploadedCourseArtworkHref,validArtworkSlug,validArtworkVersion} from "@/lib/course-artwork";

export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin","Content-Security-Policy":"sandbox"};
export async function GET(req:Request,{params}:{params:Promise<{slug:string}>}){
 const {slug}=await params,version=new URL(req.url).searchParams.get("v");
 const missing=()=>new Response(null,{status:404,headers});
 if(!validArtworkSlug(slug)||!validArtworkVersion(version)||!cfg.BUCKET)return missing();
 const course=await lookup(slug);
 // Pending proposals, draft/archived courses, and superseded image versions are not public.
 if(course?.visibility!=="published"||course.artwork!==uploadedCourseArtworkHref(slug,version))return missing();
 const image=await cfg.BUCKET.get(courseArtworkKey(slug,version));
 return image?new Response(image.body,{headers:{...headers,"Content-Type":"image/png"}}):missing();
}
