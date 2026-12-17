import {cfg,db} from "./enrollment";
import {validDay} from "./course-days";
import {getClassSessions,hasClassAccess} from "./class-sessions";
import {completedDays,sessionState} from "./class-slides";
import {facultyFor,studentApplications,type Identity} from "./portals";

export const MAX_SLIDE_BYTES=20*1024*1024;
const KINDS={
 pptx:"application/vnd.openxmlformats-officedocument.presentationml.presentation",
 ppt:"application/vnd.ms-powerpoint",
 pdf:"application/pdf",
} as const;
export type SlideKind=keyof typeof KINDS;
const slideKey=(slug:string,batch:string,day:number)=>"class-slides/"+slug+"/"+batch+"/"+day;
export const slideUrl=(slug:string,batch:string,day:number)=>"/api/class-slides?slug="+encodeURIComponent(slug)+"&batch="+encodeURIComponent(batch)+"&day="+day;
export const isUploadedSlide=(url:string)=>url.startsWith("/api/class-slides?");

// Checks extension and file signature, so a renamed file is rejected.
export async function slideKind(file:File):Promise<SlideKind|null>{
 if(file.size<8||file.size>MAX_SLIDE_BYTES)return null;
 const ext=file.name.toLowerCase().split(".").pop()??"",head=new Uint8Array(await file.slice(0,8).arrayBuffer());
 const is=(...b:number[])=>b.every((x,i)=>head[i]===x);
 if(ext==="pptx"&&is(0x50,0x4b,0x03,0x04))return "pptx";
 if(ext==="ppt"&&is(0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1))return "ppt";
 if(ext==="pdf"&&is(0x25,0x50,0x44,0x46,0x2d))return "pdf";
 return null;
}

export async function storeSlides(slug:string,batch:string,day:number,file:File){
 const kind=await slideKind(file),bucket=cfg.BUCKET;
 if(!kind||!bucket||!validDay(day))return false;
 const name=file.name.replace(/[^\w.\- ]+/g,"_").slice(0,100);
 await bucket.put(slideKey(slug,batch,day),await file.arrayBuffer(),{httpMetadata:{contentType:KINDS[kind]},customMetadata:{filename:name}});
 return {url:slideUrl(slug,batch,day),name};
}
export async function removeSlides(slug:string,batch:string,day:number){
 try{await cfg.BUCKET?.delete(slideKey(slug,batch,day));}catch{}
}

// Admin and the batch's own faculty can always open the file. A student can once the class day is over.
export async function openSlides(admin:boolean,user:Identity|null,studentUser:Identity|null,slug:string,batch:string,day:number){
 if(!cfg.BUCKET||!/^[a-z0-9-]{1,90}$/.test(slug)||!/^[\w-]{1,30}$/.test(batch)||!validDay(day))return null;
 const row=await db().prepare("SELECT slides_url FROM batch_learning_material WHERE slug=? AND batch=? AND day=?").bind(slug,batch,day).first<{slides_url:string}>();
 if(!row||row.slides_url!==slideUrl(slug,batch,day))return null;
 let allowed=admin;
 if(!allowed&&user){
  const f=await facultyFor(user);
  allowed=!!f&&!!await db().prepare("SELECT 1 AS ok FROM faculty_assignments WHERE slug=? AND batch=? AND faculty_id=?").bind(slug,batch,f.id).first();
 }
 if(!allowed&&studentUser){
  const mine=(await studentApplications(studentUser)).find(r=>r.slug===slug&&r.batch===batch&&hasClassAccess(r));
  if(mine){
   const [sessions,done]=await Promise.all([getClassSessions(slug,batch,true),completedDays(slug,batch)]);
   const s=sessions.find(x=>x.day===day);
   allowed=!!s&&sessionState(s,done.has(day))==="completed";
  }
 }
 if(!allowed)return null;
 const object=await cfg.BUCKET.get(slideKey(slug,batch,day));
 return object?{object,name:object.customMetadata?.filename||("day-"+day+"-slides")}:null;
}
