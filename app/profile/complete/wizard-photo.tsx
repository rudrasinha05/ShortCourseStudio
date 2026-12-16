"use client";
import {useState} from "react";
// Profile photo inside the profile wizard. Uploads straight away to the same private photo store as the Profile page.
export function WizardPhoto(){
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[note,setNote]=useState(""),[v,setV]=useState(()=>Date.now());
 async function save(file:File){
  setBusy(true);setError("");setNote("");let bitmap:ImageBitmap|undefined;
  try{
   if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>8*1024*1024)throw Error("Choose a JPG, PNG or WebP image up to 8 MB.");
   bitmap=await createImageBitmap(file);const size=Math.min(bitmap.width,bitmap.height);
   const canvas=document.createElement("canvas");canvas.width=512;canvas.height=512;
   canvas.getContext("2d")!.drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,512,512);
   const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Could not process this image.")),"image/png"));
   const r=await fetch("/profile/photo",{method:"POST",headers:{"Content-Type":"image/png"},body:blob});
   if(!r.ok)throw Error(await r.text());
   setV(Date.now());setNote("Photo saved.");
  }catch(e){setError(e instanceof Error?e.message:"Could not save photo.");}finally{bitmap?.close();setBusy(false);}
 }
 return <section className="pw-photo" aria-label="Profile photo">
  {/* eslint-disable-next-line @next/next/no-img-element */}
  <img src={"/profile/photo?v="+v} alt="Your profile photo" width={88} height={88}/>
  <div>
   <strong>Profile photo <span className="apply-optional">Optional</span></strong>
   <label className="btn secondary pw-photo-btn">{busy?"Saving…":"Upload photo"}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} hidden onChange={e=>{const f=e.target.files?.[0];if(f)void save(f);e.target.value="";}}/></label>
   <small>JPG, PNG or WebP, up to 8 MB. Saved as a square photo and kept private to your account. A clear face photo is used on your certificate and student ID.</small>
   {note&&<p role="status" className="success">{note}</p>}
   {error&&<p role="alert" className="error">{error}</p>}
  </div>
 </section>;
}
