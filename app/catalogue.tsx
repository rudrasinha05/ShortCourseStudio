import "./catalogue-grid.css";
import {CourseDescription} from "@/app/course-description";
import {CourseFormatFilter} from "./course-format-filter";
import {WishlistCourseCard} from "./wishlist-course-card";
import {courseHref} from "@/lib/wishlist";
import {priceText} from "@/lib/admin-controls";
import {Badge} from "./ui";
import {intakeStatus,type getCourses} from "@/lib/enrollment";
import {REGULAR_TRACKS,TRACK_DETAILS,CRASH_SLUG,cDayNumber,type Track} from "@/lib/courses";
import {publicCourseTitle} from "@/lib/programme";
import {durationText} from "@/lib/duration";
import {courseCardArtwork} from "@/lib/course-card-artwork";
type Course=Awaited<ReturnType<typeof getCourses>>[number];

export function discoveryList(courses:Course[]){
return courses.filter(course=>!cDayNumber(course.slug)).map(course=>({
  slug:course.slug,title:publicCourseTitle(course),track:course.track,
  format:(course.exclusive?"Exclusive":"Regular") as "Regular"|"Exclusive",
  level:course.level,blurb:course.blurb,href:courseHref(course.slug),
 }));
}
export function Catalogue({courses,content,student}:{courses:Course[];content:{catalogue?:string};student:boolean}){
 const cCourse=courses.find(c=>c.slug===CRASH_SLUG);
 const regular=courses.filter(c=>!c.exclusive&&!cDayNumber(c.slug));
 const regularTracks=[...REGULAR_TRACKS,"C Programming" as const].filter(track=>regular.some(course=>course.track===track));
 const regularAnchor=(track:typeof regularTracks[number])=>track==="C Programming"?"regular-c-programming":TRACK_DETAILS[track].id;
 const exclusive=courses.filter(c=>c.exclusive&&c.slug!==CRASH_SLUG);
 const firstExclusiveBySubject=new Map<Track,string>();
 for(const course of exclusive)if(!firstExclusiveBySubject.has(course.track))firstExclusiveBySubject.set(course.track,course.slug);
 const exclusiveAnchor=(track:Track)=>"exclusive-"+TRACK_DETAILS[track].id;

return <>
  <section className="wrap catalog" id="courses">
   <div className="section-head"><div><h2>{content.catalogue||"Find your course"}</h2></div><p>Browse any syllabus. Applications open individually when the organiser announces a batch.</p></div>
   <CourseFormatFilter regular={<section className="course-format" id="regular-courses" aria-labelledby="regular-heading">
    <h3 id="regular-heading">Regular Short-Term Courses</h3>
    <div className="grid scs-catalogue-grid regular-course-grid">
     {regularTracks.flatMap(track=>{
      const details=TRACK_DETAILS[track];
      return regular.filter(c=>c.track===track).map((c,j)=>{
       const artwork=courseCardArtwork(c.slug,c.track);
       const code=details.tag+"-"+String(j+1).padStart(2,"0");
       const status=<Badge status={intakeStatus(c)}/>;
       const duration=durationText(c);
       return <WishlistCourseCard id={j===0?regularAnchor(track):undefined} student={student} slug={c.slug} title={publicCourseTitle(c)} href={courseHref(c.slug)} label="View syllabus" key={c.slug} illustrated={artwork?{artwork,code,status}:undefined}>
        {!artwork&&<div className="cardtop"><span className="course-code">{code}</span>{status}</div>}
        <span className="scs-catalogue-subject">{track}</span>
        <h4>{publicCourseTitle(c)}</h4><CourseDescription text={c.blurb} always moreLabel="...more"/>
        {artwork?<><p className="scs-course-prerequisite"><strong>Prerequisite:</strong> {c.level}</p><ul className="course-meta" aria-label="Course summary">{duration.split(" · ").map((part,index)=><li key={index}>{part}</li>)}<li>{priceText(c.feePaise)}</li></ul></>:<ul className="course-meta" aria-label="Course summary"><li>{c.level}</li><li>{duration}</li><li>{priceText(c.feePaise)}</li></ul>}
       </WishlistCourseCard>;
      });
     })}
    </div>
   </section>} exclusive={<section className="course-format" id="exclusive-courses" aria-labelledby="exclusive-heading">
    <h3 id="exclusive-heading">Exclusive Short-Term Courses</h3>
    {cCourse&&<section className="track exclusive-c-track" id="c-programming">
     <div className="track-heading"><div><h4><a href={courseHref(cCourse.slug)}>{publicCourseTitle(cCourse)}</a></h4><p>{durationText(cCourse)}</p></div><Badge status={intakeStatus(cCourse)}/></div>
     <div className="grid scs-catalogue-grid">{courses.filter(c=>cDayNumber(c.slug)).map(c=><WishlistCourseCard student={student} slug={c.slug} title={publicCourseTitle(c)} href={courseHref(c.slug)} label="View day plan" key={c.slug}>
      <div className="cardtop"><span className="course-code">Day {cDayNumber(c.slug)}</span></div><h4>{c.title}</h4><CourseDescription text={c.blurb} always moreLabel="...more"/>
      <ul className="course-meta" aria-label="Course summary"><li>{c.level}</li><li>3 hours</li></ul>
     </WishlistCourseCard>)}</div>
    </section>}
    <div className="grid scs-catalogue-grid exclusive-course-grid" id="exclusive-subjects">{exclusive.map(c=>{
     const artwork=courseCardArtwork(c.slug,c.track);
     const code=TRACK_DETAILS[c.track].tag+" · EXCLUSIVE";
     const status=<Badge status={intakeStatus(c)}/>;
     const duration=durationText(c);
     return <WishlistCourseCard id={c.track!==cCourse?.track&&firstExclusiveBySubject.get(c.track)===c.slug?exclusiveAnchor(c.track):undefined} student={student} slug={c.slug} title={publicCourseTitle(c)} href={courseHref(c.slug)} label="View syllabus" key={c.slug} illustrated={artwork?{artwork,code,status}:undefined}>
      {!artwork&&<div className="cardtop"><span className="course-code">{code}</span>{status}</div>}
      <span className="scs-catalogue-subject">{c.track}</span>
      <h4>{publicCourseTitle(c)}</h4><CourseDescription text={c.blurb} always moreLabel="...more"/>
      <ul className="course-meta" aria-label="Exclusive course summary">{(artwork?duration.split(" · "):[duration]).map((part,index)=><li key={index}>{part}</li>)}<li>{priceText(c.feePaise)}</li></ul>
     </WishlistCourseCard>;
    })}</div>
   </section>}/>
  </section>
</>;
}
