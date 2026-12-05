import {headers} from "next/headers";
import {Catalogue,discoveryList} from "../catalogue";
import {HomeCourseDiscovery} from "../home-course-discovery";
import {Frame} from "../ui";
import {getSiteContent} from "@/lib/admin-controls";
import {getCourses,publicCatalogue} from "@/lib/enrollment";
import {wishlistStudentIdentity} from "@/lib/wishlist";

export const dynamic="force-dynamic";
export const metadata={title:"Courses",description:"Browse every five-day practical course and exclusive 15-hour course with syllabus, level and fees."};
export default async function Courses(){
 const [all,content,requestHeaders]=await Promise.all([getCourses(),getSiteContent(),headers()]);
 const courses=publicCatalogue(all);
 const student=!!wishlistStudentIdentity(requestHeaders);
 return <Frame homeNavigation headerSearch={<HomeCourseDiscovery courses={discoveryList(courses)}/>}>
  <section className="page-hero"><div className="wrap">
   <span className="eyebrow">COURSE CATALOGUE</span><h1>{content.catalogue||"Find your course"}</h1>
   <p>Every short course in one place. Open a syllabus to see what you will learn, practise and build, and apply when a batch is announced.</p>
  </div></section>
  <Catalogue courses={courses} content={content} student={student}/>
 </Frame>;
}
