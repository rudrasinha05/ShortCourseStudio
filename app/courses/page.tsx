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
import {visiblePrograms} from "@/lib/programs";
import {publicPageMetadata} from "@/lib/seo";

export const dynamic="force-dynamic";
export const metadata=publicPageMetadata({
 title:"Courses",
 description:"Browse every practical and exclusive course with syllabus, level and fees.",
 path:"/courses",
});
export default async function Courses({searchParams}:{searchParams:Promise<{program?:string}>}){
 const [all,content,requestHeaders,programs,{program}]=await Promise.all([getCourses(),getSiteContent(),headers(),visiblePrograms(),searchParams]);
 const active=programs.find(p=>p.slug===program);
 const courses=publicCatalogue(all).filter(c=>!active||(c.program||"step")===active.slug);
 const student=!!wishlistStudentIdentity(requestHeaders);
 // Server component rendered per request (force-dynamic), so reading the clock here is safe.
 // eslint-disable-next-line react-hooks/purity
 const now=Date.now();
 const slides=(await getUpcomingBanners(courses,now,true)).slice(0,5);
 return <Frame homeNavigation headerSearch={<HomeCourseDiscovery courses={discoveryList(courses)}/>}>
  <h1 className="sr-only">Course catalogue</h1>
  {programs.length>1&&<nav className="wrap program-filter" aria-label="Filter by programme"><a href="/courses" aria-current={active?undefined:"page"}>All programmes</a>{programs.map(p=><a key={p.slug} href={"/courses?program="+p.slug} aria-current={active?.slug===p.slug?"page":undefined}>{p.name}</a>)}</nav>}
  {slides.length>0&&<section className="wrap home-section featured-batches s3-cat-featured" aria-label="Featured batches"><div className="section-head"><div><span className="eyebrow">FEATURED BATCHES</span><h2>Now opening</h2></div></div>
   <HomeCarousel slides={slides.map(item=>({id:item.slug,title:publicCourseTitle(item),content:<FeaturedBanner item={item} now={now}/>}))}/>
  </section>}
  <Catalogue courses={courses} content={content} student={student}/>
 </Frame>;
}
