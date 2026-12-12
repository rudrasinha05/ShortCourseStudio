import "@/app/public-restyle.css";
import "@/app/s3-public-apply.css";
import {headers} from "next/headers";
import {Catalogue,discoveryList} from "../catalogue";
import {HomeCourseDiscovery} from "../home-course-discovery";
import {Frame} from "../ui";
import {getSiteContent} from "@/lib/admin-controls";
import {canApply,getCourses,publicCatalogue} from "@/lib/enrollment";
import {cDayNumber} from "@/lib/courses";
import {wishlistStudentIdentity} from "@/lib/wishlist";
import {publicCourseTitle} from "@/lib/programme";
import {getUpcomingBanners} from "@/lib/course-banners";
import {FeaturedBanner} from "../upcoming-banner";
import {HomeCarousel} from "../home-carousel";
import {publicPageMetadata} from "@/lib/seo";

export const dynamic="force-dynamic";
export const metadata=publicPageMetadata({
 title:"Courses",
 description:"Browse every five-day practical course and exclusive 15-hour course with syllabus, level and fees.",
 path:"/courses",
});
export default async function Courses(){
 const [all,content,requestHeaders]=await Promise.all([getCourses(),getSiteContent(),headers()]);
 const courses=publicCatalogue(all);
 const listedCourses=courses.filter(c=>!cDayNumber(c.slug));
 const openCount=listedCourses.filter(c=>canApply(c)).length;
 const student=!!wishlistStudentIdentity(requestHeaders);
 // Server component rendered per request (force-dynamic), so reading the clock here is safe.
 // eslint-disable-next-line react-hooks/purity
 const now=Date.now();
 const slides=(await getUpcomingBanners(courses,now,true)).slice(0,5);
 return <Frame homeNavigation headerSearch={<HomeCourseDiscovery courses={discoveryList(courses)}/>}>
  <section className="page-hero s3-cat-hero"><div className="wrap s3-cat-hero-inner">
   <div className="s3-cat-hero-copy">
    <span className="eyebrow">COURSE CATALOGUE</span>
    <h1>{content.catalogue||"Find your course"}</h1>
    <p>Every short course in one place. Open a syllabus to see what you will learn, practise and build, and apply when a batch is announced.</p>
   </div>
   <div className="s3-cat-pills" aria-label="Catalogue summary">
    <span className="k-pill muted">{listedCourses.length} courses</span>
    {openCount>0&&<span className="k-pill"><span className="k-pill-dot" aria-hidden="true"/>{openCount} open now</span>}
    <span className="k-pill muted">5-day · 15-hour format</span>
   </div>
  </div></section>
  {slides.length>0&&<section className="wrap home-section featured-batches s3-cat-featured" aria-label="Featured batches"><div className="section-head"><div><span className="eyebrow">FEATURED BATCHES</span><h2>Now opening</h2></div></div>
   <HomeCarousel slides={slides.map(item=>({id:item.slug,title:publicCourseTitle(item),content:<FeaturedBanner item={item} now={now}/>}))}/>
  </section>}
  <Catalogue courses={courses} content={content} student={student}/>
 </Frame>;
}
