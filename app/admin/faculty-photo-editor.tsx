"use client";
import {useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {Upload} from "lucide-react";

export function AdminFacultyPhotoEditor({facultyId,name,initials,hasPhoto}:{facultyId:string;name:string;initials:string;hasPhoto:boolean}){
 const router=useRouter(),input=useRef<HTMLInputElement>(null);
 const [chosen,setChosen]=useState<File|null>(null),[uploaded,setUploaded]=useState(hasPhoto),[version,setVersion]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(""),[status,setStatus]=useState("");
 const endpoint="/admin/faculty-photo/"+encodeURIComponent(facultyId);
 async function upload(){
  if(!chosen||busy)return;
  setBusy(true);setError("");setStatus("");let bitmap:ImageBitmap|undefined;
  try{
   if(!["image/jpeg","image/png","image/webp"].includes(chosen.type)||chosen.size>8*1024*1024)throw Error("Choose a JPG, PNG or WebP image up to 8 MB.");
   bitmap=await createImageBitmap(chosen);const size=Math.min(bitmap.width,bitmap.height);
   const canvas=document.createElement("canvas");canvas.width=512;canvas.height=512;
   const context=canvas.getContext("2d");if(!context)throw Error("Could not process this image.");
   context.drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,512,512);
   const photo=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Could not process this image.")),"image/png"));
   const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"image/png"},body:photo});if(!r.ok)throw Error(await r.text()||"Could not save photo.");
   setUploaded(true);setVersion(Date.now());setChosen(null);if(input.current)input.current.value="";setStatus("Instructor photo saved.");router.refresh();
  }catch(e){setError(e instanceof Error?e.message:"Could not save photo.");}finally{bitmap?.close();setBusy(false);}
 }
 async function remove(){
  if(busy||!window.confirm("Remove the uploaded photo for "+name+"?"))return;
  setBusy(true);setError("");setStatus("");
  try{const r=await fetch(endpoint,{method:"DELETE"});if(!r.ok)throw Error(await r.text()||"Could not remove photo.");setUploaded(false);setStatus("Uploaded instructor photo removed.");router.refresh();}
  catch(e){setError(e instanceof Error?e.message:"Could not remove photo.");}finally{setBusy(false);}
 }
 return <div className="admin-faculty-photo-editor">
  <div className="admin-faculty-photo-preview" aria-hidden="true">
   {/* eslint-disable-next-line @next/next/no-img-element */}
   {uploaded?<img src={endpoint+"?v="+version} alt="" width={80} height={80}/>:<span>{initials}</span>}
  </div>
  <div className="admin-faculty-photo-fields">
   <label className="admin-faculty-photo-label" htmlFor={"faculty-photo-"+facultyId}>Instructor photo</label>
   <input ref={input} id={"faculty-photo-"+facultyId} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{setChosen(e.target.files?.[0]??null);setError("");setStatus("");}}/>
   <small className="admin-field-hint">JPG, PNG or WebP · up to 8 MB. Saved as a square profile photo. It may appear on existing public instructor pages.</small>
   <div className="actions">
    <button type="button" className="btn secondary" disabled={!chosen||busy} onClick={upload}><Upload size={16} aria-hidden="true"/> {uploaded?"Replace instructor photo":"Upload instructor photo"}</button>
    {uploaded&&<button type="button" className="btn secondary" disabled={busy} onClick={remove}>Remove uploaded photo</button>}
   </div>
   {busy&&<p role="status">Updating photo…</p>}{status&&<p role="status">{status}</p>}{error&&<p className="error" role="alert">{error}</p>}
  </div>
 </div>;
}
