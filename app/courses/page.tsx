import "@/app/public-restyle.css";
import "@/app/s3-public-apply.css";
import {headers} from "next/headers";
import {Catalogue,discoveryList} from "../catalogue";
import {HomeCourseDiscovery} from "../home-course-discovery";
import {Frame} from "../ui";
import {getSiteContent} from "@/lib/admin-controls";
import {getCourses,publicCatalogue} from "@/lib/enrollment";
import {wishlistStudentIdentity} from "@/lib/wishlist";
import {publicCourseTitle} from "@/lib/programme";
import {getUpcomingBanners} from "@/lib/course-banners";
import {FeaturedBanner} from "../upcoming-banner";
import {HomeCarousel} from "../home-carousel";
import {publicPageMetadata} from "@/lib/seo";

export const dynamic="force-dynamic";
export const metadata=publicPageMetadata({
 title:"Courses",
 description:"Browse every practical and exclusive course with syllabus, level and fees.",
 path:"/courses",
});
export default async function Courses(){
 const [all,content,requestHeaders]=await Promise.all([getCourses(),getSiteContent(),headers()]);
 const courses=publicCatalogue(all);
 const student=!!wishlistStudentIdentity(requestHeaders);
 // Server component rendered per request (force-dynamic), so reading the clock here is safe.
 // eslint-disable-next-line react-hooks/purity
 const now=Date.now();
 const courseBySlug=new Map(courses.map(course=>[course.slug,course]));
 const slides=(await getUpcomingBanners(courses,now,true,true)).flatMap(item=>{
  const course=courseBySlug.get(item.slug);
  return course?[{id:item.slug,title:publicCourseTitle(course),content:<FeaturedBanner item={item} course={course} now={now}/>}]:[];
 });
 return <Frame homeNavigation headerSearch={<HomeCourseDiscovery courses={discoveryList(courses)}/>}>
  <h1 className="sr-only">Course catalogue</h1>
  {slides.length>0&&<section className="wrap home-section featured-batches s3-cat-featured" aria-label="Featured courses"><div className="section-head"><div><span className="eyebrow">FEATURED COURSES</span><h2>Course spotlight</h2></div></div>
   <HomeCarousel slides={slides}/>
  </section>}
  <Catalogue courses={courses} content={content} student={student}/>
 </Frame>;
}
