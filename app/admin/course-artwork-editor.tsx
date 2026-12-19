"use client";
import {useId,useRef,useState} from "react";
import {ImagePlus} from "lucide-react";

export function CourseArtworkEditor({slug,title,hasPhoto,fallback}:{slug:string;title:string;hasPhoto:boolean;fallback?:string}){
 const id=useId(),input=useRef<HTMLInputElement>(null);
 const [chosen,setChosen]=useState<File|null>(null),[uploaded,setUploaded]=useState(hasPhoto),[version,setVersion]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(""),[status,setStatus]=useState("");
 const endpoint="/admin/course-artwork/"+encodeURIComponent(slug);
 const preview=uploaded?endpoint+"?v="+version:fallback;
 async function upload(){
  if(!chosen||busy)return;
  setBusy(true);setError("");setStatus("");let bitmap:ImageBitmap|undefined;
  try{
   if(!["image/jpeg","image/png","image/webp"].includes(chosen.type)||chosen.size>8*1024*1024)throw Error("Choose a JPG, PNG or WebP image up to 8 MB.");
   bitmap=await createImageBitmap(chosen);
   const scale=Math.min(1,1200/bitmap.width,750/bitmap.height);
   const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   const context=canvas.getContext("2d");if(!context)throw Error("Could not process this image.");
   context.drawImage(bitmap,0,0,canvas.width,canvas.height);
   const image=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Could not process this image.")),"image/png"));
   const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"image/png"},body:image});
   if(!response.ok)throw Error(await response.text()||"Could not save the course image.");
   setUploaded(true);setVersion(Date.now());setChosen(null);if(input.current)input.current.value="";
   setStatus("Course image saved. It will appear on public cards and posters once the course is published.");
  }catch(e){setError(e instanceof Error?e.message:"Could not save the course image.");}finally{bitmap?.close();setBusy(false);}
 }
 async function remove(){
  if(busy||!window.confirm("Remove the uploaded image for "+title+" and restore the default artwork?"))return;
  setBusy(true);setError("");setStatus("");
  try{
   const response=await fetch(endpoint,{method:"DELETE"});if(!response.ok)throw Error(await response.text()||"Could not remove the image.");
   setUploaded(false);setStatus("Default course artwork restored.");
  }catch(e){setError(e instanceof Error?e.message:"Could not remove the image.");}finally{setBusy(false);}
 }
 return <section className="admin-course-artwork-editor" aria-label="Course picture">
  <div className="admin-course-artwork-preview" aria-hidden="true">
   {/* eslint-disable-next-line @next/next/no-img-element */}
   {preview?<img src={preview} alt="" width={180} height={112}/>:<ImagePlus size={32}/>}
  </div>
  <div className="admin-course-artwork-fields">
   <label htmlFor={id}><strong>Course picture</strong> <span className="admin-field-hint">(Optional)</span></label>
   <input ref={input} id={id} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{setChosen(e.target.files?.[0]??null);setError("");setStatus("");}}/>
   <small className="admin-field-hint">JPG, PNG or WebP · up to 8 MB. A wide image works best. The same picture is used on course cards, posters and student views. Save before approving, or leave blank to use the default.</small>
   <div className="actions"><button type="button" className="btn secondary" disabled={!chosen||busy} onClick={upload}><ImagePlus size={16} aria-hidden="true"/> {uploaded?"Replace picture":"Upload picture"}</button>
    {uploaded&&<button type="button" className="btn secondary" disabled={busy} onClick={remove}>Remove picture</button>}</div>
   {busy&&<p role="status">Saving picture…</p>}{status&&<p role="status">{status}</p>}{error&&<p className="error" role="alert">{error}</p>}
  </div>
 </section>;
}
