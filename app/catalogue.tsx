import {CourseFormatFilter} from "./course-format-filter";
import {KakshaCatalogueFilter} from "./courses/kaksha-filter-bar";
import {WishlistCourseCard} from "./wishlist-course-card";
import {courseHref} from "@/lib/wishlist";
import {priceText} from "@/lib/admin-controls";
import {ArrowRight} from "lucide-react";
import {Badge} from "./ui";
import {canApply,intakeStatus} from "@/lib/enrollment";
import {REGULAR_TRACKS,TRACK_DETAILS,CRASH_SLUG,cDayNumber,type Track} from "@/lib/courses";
import {publicCourseTitle} from "@/lib/programme";
import {enrollmentUnavailable} from "@/lib/enrollment";
import {WishlistButton} from "./wishlist-client";
import type {getCourses} from "@/lib/enrollment";
type Course=Awaited<ReturnType<typeof getCourses>>[number];

// The full course catalogue, shown on the /courses page.
function SubjectNav({format,links}:{format:"regular"|"exclusive";links:ReadonlyArray<readonly [Track,string]>}){
 if(!links.length)return null;
 return <nav className="subject-nav" aria-label={"Jump to "+format+" subject"}>{links.map(([track,id])=><a href={"#"+id} key={track}><span>{TRACK_DETAILS[track].tag}</span> {TRACK_DETAILS[track].label}</a>)}</nav>;
}

export function discoveryList(courses:Course[]){
return courses.filter(course=>!cDayNumber(course.slug)).map(course=>({
  slug:course.slug,title:publicCourseTitle(course),track:course.track,
  format:(course.exclusive?"Exclusive":"Regular") as "Regular"|"Exclusive",
  level:course.level,blurb:course.blurb,href:courseHref(course.slug),
 }));
}
export function Catalogue({courses,content,student}:{courses:Course[];content:{catalogue?:string;cta?:string};student:boolean}){
 const cCourse=courses.find(c=>c.slug===CRASH_SLUG);
 const regular=courses.filter(c=>!c.exclusive&&!cDayNumber(c.slug));
 const regularTracks=[...REGULAR_TRACKS,...(regular.some(c=>c.track==="C Programming")?["C Programming" as const]:[])];
 const regularAnchor=(track:typeof regularTracks[number])=>track==="C Programming"?"regular-c-programming":TRACK_DETAILS[track].id;
 const exclusive=courses.filter(c=>c.exclusive&&c.slug!==CRASH_SLUG);
 const firstExclusiveBySubject=new Map<Track,string>();
 for(const course of exclusive)if(!firstExclusiveBySubject.has(course.track))firstExclusiveBySubject.set(course.track,course.slug);
 const exclusiveAnchor=(track:Track)=>"exclusive-"+TRACK_DETAILS[track].id;
 const exclusiveLinks:Array<readonly [Track,string]>=cCourse?[[cCourse.track,"c-programming"]]:[];
 for(const track of firstExclusiveBySubject.keys())if(track!==cCourse?.track)exclusiveLinks.push([track,exclusiveAnchor(track)]);


return <>
  <section className="wrap catalog" id="courses">
   <div className="section-head"><div><h2>{content.catalogue||"All courses"}</h2></div><p>Search or filter by subject and by status. Applications open individually when a batch is announced.</p></div>
   <KakshaCatalogueFilter subjects={regularTracks.map(track=>({id:regularAnchor(track),label:TRACK_DETAILS[track].label}))}/>
   <CourseFormatFilter regular={<section className="course-format" id="regular-courses" aria-labelledby="regular-heading">
    <h3 id="regular-heading">Regular Short-Term Courses</h3>
    <p>Build practical skills one course at a time. Pick a subject below, then explore focused five-day courses and see what you’ll learn, practise and build.</p>
    <SubjectNav format="regular" links={regularTracks.map(track=>[track,regularAnchor(track)])}/>
    {regularTracks.map((track,i)=>{
     const items=regular.filter(c=>c.track===track);
     const details=TRACK_DETAILS[track];
     return <section className="track" id={regularAnchor(track)} key={track}>
      <div className="track-heading"><span className="track-num">{String(i+1).padStart(2,"0")}</span><div><h4>{track}</h4><p>{details.description}</p></div><small>{items.length} courses</small></div>
      <div className="grid">{items.map((c,j)=><WishlistCourseCard student={student} slug={c.slug} title={publicCourseTitle(c)} href={courseHref(c.slug)} label="View syllabus" key={c.slug}>
       <div className="cardtop"><span className="course-code">{details.tag}-{String(j+1).padStart(2,"0")}</span><Badge status={intakeStatus(c)}/></div>
       <h4>{publicCourseTitle(c)}</h4><p>{c.blurb}</p>
       <ul className="course-meta" aria-label="Course summary"><li>{c.level}</li><li>5 days</li><li>{priceText(c.feePaise)}</li></ul>
      </WishlistCourseCard>)}</div>
     </section>;
    })}
   </section>} exclusive={<section className="course-format" id="exclusive-courses" aria-labelledby="exclusive-heading">
    <h3 id="exclusive-heading">Exclusive Short-Term Courses</h3>
    <SubjectNav format="exclusive" links={exclusiveLinks}/>
    {cCourse&&<section className="track exclusive-c-track" id="c-programming">
     <div className="track-heading"><div><h4>{publicCourseTitle(cCourse)}</h4><p>5 days · 15 hours total</p></div><Badge status={intakeStatus(cCourse)}/></div>
     <div className="actions exclusive-actions"><strong>{priceText(cCourse.feePaise)} for all five days</strong><a className="btn secondary" href={"/courses/"+cCourse.slug}>View full course <ArrowRight size={15}/></a>{canApply(cCourse)?<a className="btn primary" href={"/apply?course="+cCourse.slug}>{content.cta||"Start application"} <ArrowRight size={15}/></a>:<p>{enrollmentUnavailable(intakeStatus(cCourse))}</p>}<WishlistButton student={student} title={cCourse.title} slug={cCourse.slug}/></div>
     <div className="grid">{courses.filter(c=>cDayNumber(c.slug)).map(c=><WishlistCourseCard student={student} slug={c.slug} title={publicCourseTitle(c)} href={courseHref(c.slug)} label="View day plan" key={c.slug}>
      <div className="cardtop"><span className="course-code">Day {cDayNumber(c.slug)}</span></div><h4>{c.title}</h4><p>{c.blurb}</p>
      <ul className="course-meta" aria-label="Course summary"><li>{c.level}</li><li>3 hours</li></ul>
     </WishlistCourseCard>)}</div>
    </section>}
    <div className="grid exclusive-course-grid" id="exclusive-subjects">{exclusive.map(c=><WishlistCourseCard id={c.track!==cCourse?.track&&firstExclusiveBySubject.get(c.track)===c.slug?exclusiveAnchor(c.track):undefined} student={student} slug={c.slug} title={publicCourseTitle(c)} href={courseHref(c.slug)} label="View syllabus" key={c.slug}>
      <div className="cardtop"><span className="course-code">{TRACK_DETAILS[c.track].tag} · EXCLUSIVE</span><Badge status={intakeStatus(c)}/></div>
      <h4>{publicCourseTitle(c)}</h4><p>{c.blurb}</p>
      <ul className="course-meta" aria-label="Exclusive course summary"><li>5 sessions</li><li>15 hours total</li><li>{priceText(c.feePaise)}</li></ul>
    </WishlistCourseCard>)}</div>
   </section>}/>
  </section>
</>;
}
