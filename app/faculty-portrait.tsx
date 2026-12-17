import Image from "next/image";
import type {ReactNode} from "react";

const facultyPhotos: Readonly<Record<string, string>> = {
 "33b28284-a465-40ad-ad68-e69dc0689ab0": "/faculty/vikul-kumar.webp",
};

export function FacultyPortrait({facultyId, fallback}: {facultyId?: string; fallback: ReactNode}) {
 const src = facultyId ? facultyPhotos[facultyId] : undefined;
 return src ? <Image src={src} alt="" width={96} height={96} unoptimized
  style={{width:"100%",height:"100%",objectFit:"cover",objectPosition:"center 22%",borderRadius:"inherit"}}/> : fallback;
}
