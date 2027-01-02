import {authorizedAdmin,cfg,db} from "@/lib/enrollment";
import {actorFor,audit} from "@/lib/admin-controls";
import {facultyPhotoKey} from "@/lib/faculty-photo";
import {approvedFormOrigin} from "@/lib/same-origin-form";
import {z} from "zod";

export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin","Content-Security-Policy":"sandbox"};
const respond=(status:number,message?:string)=>new Response(message??null,{status,headers:{...headers,...(message?{"Content-Type":"text/plain; charset=utf-8"}:{})}});
type Context={params:Promise<{id:string}>};
const maxBytes=2*1024*1024;
async function target(req:Request,context:Context,write=false){
 if(!await authorizedAdmin(req))return respond(403,"Administrator access is required.");
 if(write&&!approvedFormOrigin(req))return respond(403,"Open the instructor directory and try again.");
 const {id}=await context.params;
 if(!z.string().uuid().safeParse(id).success||!await db().prepare("SELECT 1 FROM faculty_profiles WHERE id=?").bind(id).first())return respond(404,"Instructor profile not found.");
 if(!cfg.BUCKET)return respond(503,"Photo storage is unavailable. Try again later.");
 return {id,bucket:cfg.BUCKET,key:facultyPhotoKey(id)};
}
function validPng(bytes:Uint8Array){
 if(bytes.length<45||![137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b))return false;
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(view.getUint32(8)!==13||view.getUint32(12)!==0x49484452)return false;
 const width=view.getUint32(16),height=view.getUint32(20);
 if(!width||!height||width>1024||height>1024||width!==height)return false;
 let offset=8,idat=false;
 while(offset+12<=bytes.length){
  const length=view.getUint32(offset),kind=view.getUint32(offset+4),end=offset+12+length;
  if(end>bytes.length)return false;
  if(kind===0x49444154&&length)idat=true;
  if(kind===0x49454e44)return idat&&length===0&&end===bytes.length;
  offset=end;
 }
 return false;
}
export async function GET(req:Request,context:Context){
 const t=await target(req,context);if(t instanceof Response)return t;
 const photo=await t.bucket.get(t.key);
 return photo?new Response(photo.body,{headers:{...headers,"Content-Type":"image/png"}}):respond(404);
}
export async function POST(req:Request,context:Context){
 const t=await target(req,context,true);if(t instanceof Response)return t;
 if(req.headers.get("content-type")!=="image/png")return respond(415,"Choose a valid JPG, PNG or WebP image in the uploader.");
 if(Number(req.headers.get("content-length")??0)>maxBytes)return respond(413,"Photo is too large.");
 const reader=req.body?.getReader();if(!reader)return respond(400,"Photo required.");
 const chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>maxBytes){await reader.cancel();return respond(413,"Photo is too large.");}chunks.push(part.value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 if(!validPng(bytes))return respond(400,"Choose a valid square photo.");
 await t.bucket.put(t.key,bytes,{httpMetadata:{contentType:"image/png"}});
 await audit(actorFor(req),"upload faculty photo",t.id);
 return respond(204);
}
export async function DELETE(req:Request,context:Context){
 const t=await target(req,context,true);if(t instanceof Response)return t;
 if(await t.bucket.head(t.key)){await t.bucket.delete(t.key);await audit(actorFor(req),"remove faculty photo",t.id);}
 return respond(204);
}
