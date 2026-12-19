import {authorizedAdmin,cfg,db,lookup} from "@/lib/enrollment";
import {actorFor,audit} from "@/lib/admin-controls";
import {approvedFormOrigin} from "@/lib/same-origin-form";
import {cDayNumber} from "@/lib/courses";
import {courseArtworkKey,courseArtworkMaxBytes,courseArtworkPrefix,validArtworkSlug,validArtworkVersion,validCourseArtworkPng} from "@/lib/course-artwork";

export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin","Content-Security-Policy":"sandbox"};
const respond=(status:number,message?:string)=>new Response(message??null,{status,headers:{...headers,...(message?{"Content-Type":"text/plain; charset=utf-8"}:{})}});
type Context={params:Promise<{slug:string}>};
async function target(req:Request,{params}:Context,write=false){
 if(!await authorizedAdmin(req))return respond(403,"Administrator access is required.");
 if(write&&!approvedFormOrigin(req))return respond(403,"Open the course management page and try again.");
 const {slug}=await params;
 if(!validArtworkSlug(slug)||cDayNumber(slug))return respond(404,"Course not found.");
 const pending=slug.startsWith("faculty-")&&await db().prepare("SELECT 1 FROM faculty_proposals WHERE id=? AND status IN ('submitted','revision_requested')").bind(slug.slice(8)).first();
 const course=pending?null:await lookup(slug);
 if(!pending&&(!course||course.visibility==="deleted"))return respond(404,"Course not found.");
 if(!cfg.BUCKET)return respond(503,"Image storage is unavailable. Try again later.");
 const setting=courseArtworkPrefix+slug;
 const version=await db().prepare("SELECT value FROM admin_settings WHERE key=?").bind(setting).first<string>("value");
 return {slug,setting,version,bucket:cfg.BUCKET};
}
export async function GET(req:Request,context:Context){
 const t=await target(req,context);if(t instanceof Response)return t;
 const photo=validArtworkVersion(t.version)?await t.bucket.get(courseArtworkKey(t.slug,t.version)):null;
 return photo?new Response(photo.body,{headers:{...headers,"Content-Type":"image/png"}}):respond(404);
}
export async function POST(req:Request,context:Context){
 const t=await target(req,context,true);if(t instanceof Response)return t;
 if(req.headers.get("content-type")!=="image/png")return respond(415,"Choose a JPG, PNG or WebP image in the uploader.");
 if(Number(req.headers.get("content-length")??0)>courseArtworkMaxBytes)return respond(413,"Image is too large.");
 const reader=req.body?.getReader();if(!reader)return respond(400,"Image required.");
 const chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>courseArtworkMaxBytes){await reader.cancel();return respond(413,"Image is too large.");}chunks.push(part.value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 if(!validCourseArtworkPng(bytes))return respond(400,"Choose a valid course image.");
 const version=crypto.randomUUID(),key=courseArtworkKey(t.slug,version),now=new Date().toISOString();
 await t.bucket.put(key,bytes,{httpMetadata:{contentType:"image/png"}});
 try{
  await db().batch([
   db().prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at").bind(t.setting,version,now),
   db().prepare("INSERT INTO admin_audit(actor,action,target,created_at) VALUES(?,?,?,?)").bind(actorFor(req),"upload course artwork",t.slug,now),
  ]);
 }catch{await t.bucket.delete(key).catch(()=>{});return respond(500,"Could not save the course image.");}
 // Each upload has an immutable key, so an older cached response can never show a newer upload.
 if(validArtworkVersion(t.version))await t.bucket.delete(courseArtworkKey(t.slug,t.version)).catch(()=>{});
 return respond(204);
}
export async function DELETE(req:Request,context:Context){
 const t=await target(req,context,true);if(t instanceof Response)return t;
 if(validArtworkVersion(t.version)){
  const result=await db().prepare("DELETE FROM admin_settings WHERE key=? AND value=?").bind(t.setting,t.version).run();
  if(result.meta.changes){await t.bucket.delete(courseArtworkKey(t.slug,t.version)).catch(()=>{});await audit(actorFor(req),"remove course artwork",t.slug);}
 }
 return respond(204);
}
