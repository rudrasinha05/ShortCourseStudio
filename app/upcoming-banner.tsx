import {ClampText} from "./clamp-text";
import {CourseDescription} from "@/app/course-description";
import {FacultyPortrait} from "@/app/faculty-portrait";
import {courseCardImage} from "@/lib/course-card-artwork";
import {BatchCountdown} from "./batch-countdown";
import {canApply,intakeStatus,applicationsStatus,getCourses} from "@/lib/enrollment";
import {Award,CalendarDays,Clock3,Code2,GraduationCap} from "lucide-react";
import {publicCourseTitle} from "@/lib/programme";
import {bannerStart,getUpcomingBanners} from "@/lib/course-banners";
import "./featured-course-poster.css";

type Item=Awaited<ReturnType<typeof getUpcomingBanners>>[number];
type Course=Awaited<ReturnType<typeof getCourses>>[number];

function PosterFaculty({course}:{course:Course}){
 const faculty=course.facultyProfile;
 const initials=faculty?.name.replace(/^(?:Mr|Ms|Mrs|Dr|Prof)\.?\s+/i,"").trim().split(/\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase()||"";
 return <aside className="scs-poster-faculty" aria-label="Course faculty">
  <div className="scs-poster-portrait" aria-hidden="true">
   {faculty?<FacultyPortrait facultyId={faculty.id} fallback={initials||<GraduationCap size={32}/>}/>:<GraduationCap size={32}/>}
  </div>
  <div className="scs-poster-faculty-copy">
   <span className="scs-poster-label">Course faculty</span>
   {faculty?<><a className="scs-poster-faculty-name" href={"/courses/"+encodeURIComponent(course.slug)+"/instructor"}>{faculty.name}</a>
    {faculty.designation&&<p>{faculty.designation}</p>}
    {faculty.qualification&&<p>{faculty.qualification}</p>}
    {faculty.department&&<p className="scs-poster-department">{faculty.department}</p>}
   </>:<strong className="scs-poster-faculty-name">Faculty to be announced</strong>}
  </div>
 </aside>;
}

export function FeaturedBanner({item,course,now}:{item:Item;course:Course;now:number}){
 const artwork=courseCardImage(course.slug,course.track,course.artwork),open=canApply(course);
 const status=intakeStatus(course);
 const courseUrl="/courses/"+encodeURIComponent(course.slug);
 return <article className="scs-featured-poster">
  {artwork&&<div className="scs-poster-background" style={{backgroundImage:"url("+artwork+")"}} aria-hidden="true"/>}
  <div className="scs-poster-shade" aria-hidden="true"/>
  <div className="scs-poster-copy">
   <div className="scs-poster-meta">
    <span className="scs-poster-label">{item.exclusive?"Exclusive Short-Term Course":item.trackLabel}</span>
    <span className="scs-poster-status" data-status={status}>{applicationsStatus(status)}</span>
   </div>
   <h2>{publicCourseTitle(course)}</h2>
   <div className="portal-blurb-desktop"><ClampText text={course.blurb} mode="inline" className="poster-clamp"/></div><div className="portal-blurb-mobile"><CourseDescription text={course.blurb}/></div>
   <div className="scs-poster-highlights">
    <span><Clock3 size={17} aria-hidden="true"/> Instructor-led</span>
    <span><Code2 size={17} aria-hidden="true"/> Guided labs</span>
    {item.crash&&<span><Award size={17} aria-hidden="true"/> Certificate included</span>}
   </div>
   <div className="scs-poster-time"><CalendarDays size={20} aria-hidden="true"/><div>
    <strong>{item.start?<>{item.started&&"Started "}<time dateTime={item.start+"+05:30"}>{bannerStart(item.start)}</time></>:"Date and time to be announced"}</strong>
    {item.timing&&<span>{item.timing}</span>}
    {item.mode&&<span>{item.mode}</span>}
   </div></div>
   {open&&item.start&&!item.started&&<BatchCountdown target={item.when} initialNow={now}/>}
   <div className="scs-poster-actions">
    {open&&<a className="scs-poster-button scs-poster-primary" href={"/apply?course="+encodeURIComponent(course.slug)}>Apply now</a>}
    <a className={"scs-poster-button "+(open?"scs-poster-secondary":"scs-poster-primary")} href={courseUrl}>View course plan</a>
   </div>
  </div>
  <PosterFaculty course={course}/>
 </article>;
}
