import type {ReactNode} from "react";
import {ArrowRight,Play} from "lucide-react";
import {WishlistButton} from "./wishlist-client";
import {CourseCardArtwork} from "./course-card-artwork";

type IllustratedHeader={artwork:string;code:string;status?:ReactNode};
// Every course card has the same shape: picture on the left, content on the right, fixed card size.
export function WishlistCourseCard({slug,title,href,label,children,student,id,illustrated,image}:{image?:string;id?:string;student:boolean;slug:string;title:string;href:string;label:string;children:ReactNode;illustrated?:IllustratedHeader}){
 if(illustrated)return <article className="course wishlist-course-card" data-scs-course-card="true" id={id} tabIndex={id?-1:undefined}>
  <CourseCardArtwork src={illustrated.artwork} status={illustrated.status}/>
  <div className="scs-card-body">
   <div className="cardtop scs-course-top"><span className="course-code">{illustrated.code}</span><WishlistButton student={student} slug={slug} title={title}/></div>
   {children}
   <div className="cardbottom scs-course-actions"><a href={href} aria-label={label+" for "+title}>{label} <ArrowRight size={15} aria-hidden="true"/></a>
    <a className="scs-explore-course" href={href} aria-label={"Explore course: "+title}><Play size={15} fill="currentColor" aria-hidden="true"/> Explore Course <ArrowRight size={15} aria-hidden="true"/></a></div>
  </div>
 </article>;
 return <article className="course wishlist-course-card" data-scs-course-card="true" id={id} tabIndex={id?-1:undefined}>
  <CourseCardArtwork src={image??"/logo-shield.svg"}/>
  <div className="scs-card-body">
   {children}
   <div className="cardbottom"><a href={href} aria-label={label+" for "+title}>{label} <ArrowRight size={15} aria-hidden="true"/></a><WishlistButton student={student} slug={slug} title={title}/></div>
  </div>
 </article>;
}
