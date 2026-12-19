import type {ReactNode} from "react";
import "./course-card-design.css";

export function CourseCardArtwork({src,status}:{src:string;status?:ReactNode}){
 return <div className="scs-course-artwork">
  {/* Illustrative course media is decorative; the adjacent title identifies the course. */}
  {/* eslint-disable-next-line @next/next/no-img-element */}
  <img src={src} alt="" aria-hidden="true" width={1200} height={500} loading="lazy" decoding="async"/>
  {status&&<div className="scs-course-artwork-status">{status}</div>}
 </div>;
}
