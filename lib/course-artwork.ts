// Shared artwork metadata; only a validated version can become a public URL.
export const courseArtworkPrefix="course-artwork:";
export const courseArtworkMaxBytes=4*1024*1024;
export const validArtworkSlug=(slug:string)=>/^[a-z0-9][a-z0-9-]{0,89}$/.test(slug);
export const validArtworkVersion=(version:string|undefined|null):version is string=>typeof version==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(version);
export const courseArtworkKey=(slug:string,version:string)=>`course-artwork/${slug}/${version}.png`;
export function uploadedCourseArtworkHref(slug:string,version?:string){
 return validArtworkSlug(slug)&&validArtworkVersion(version)?`/course-artwork/${slug}?v=${version}`:undefined;
}
export function validCourseArtworkPng(bytes:Uint8Array){
 if(bytes.length<45||bytes.length>courseArtworkMaxBytes||![137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b))return false;
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(view.getUint32(8)!==13||view.getUint32(12)!==0x49484452)return false;
 const width=view.getUint32(16),height=view.getUint32(20);
 if(!width||!height||width>1600||height>1000)return false;
 // Restrict uploads to ordinary 8-bit canvas PNGs, with bounded dimensions.
 if(bytes[24]!==8||![2,6].includes(bytes[25])||bytes[26]!==0||bytes[27]!==0||bytes[28]!==0)return false;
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
