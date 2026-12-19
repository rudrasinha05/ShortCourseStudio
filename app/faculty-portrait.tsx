import Image from "next/image";
import type {ReactNode} from "react";
import {cfg} from "@/lib/enrollment";
import {facultyPhotoKey} from "@/lib/faculty-photo";

const facultyPhotos: Readonly<Record<string, string>> = {
 "e685ba0b-afc7-427c-81af-4e7fb87ba5dd": "/faculty/horesh-kumar.webp",
 "33b28284-a465-40ad-ad68-e69dc0689ab0": "/faculty/vikul-kumar.webp",
};

export async function FacultyPortrait({facultyId, fallback, admin=false, uploaded, photoVersion}: {facultyId?: string; fallback: ReactNode; admin?: boolean; uploaded?: boolean; photoVersion?: string}) {
 const photo=uploaded??(facultyId?!!(await cfg.BUCKET?.head(facultyPhotoKey(facultyId))):false);
 const src=photo?(admin?"/admin/faculty-photo/":"/faculty/photo/")+facultyId+(admin&&photoVersion?"?v="+encodeURIComponent(photoVersion):""):facultyId?facultyPhotos[facultyId]:undefined;
 return src ? <Image src={src} alt="" width={96} height={96} unoptimized
  style={{width:"100%",height:"100%",objectFit:"cover",objectPosition:"center 22%",borderRadius:"inherit"}}/> : fallback;
}
