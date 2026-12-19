import {CourseDescription} from "@/app/course-description";
import {PosterTheme} from "./poster-theme";
import {FacultyPortrait} from "@/app/faculty-portrait";
import {courseCardArtwork} from "@/lib/course-card-artwork";
import {BatchCountdown} from "./batch-countdown";
import {canApply,intakeStatus,applicationsStatus,getCourses} from "@/lib/enrollment";
import {Award,CalendarDays,Clock3,Code2} from "lucide-react";
import {publicCourseTitle} from "@/lib/programme";
import {bannerStart,getUpcomingBanners} from "@/lib/course-banners";
import "./featured-course-poster.css";

type Item=Awaited<ReturnType<typeof getUpcomingBanners>>[number];
type Course=Awaited<ReturnType<typeof getCourses>>[number];

const motifs:Record<string,string[]>={
 DA:["import pandas as pd","data = pd.read_csv('dataset.csv')","insights = data.describe()"],
 DB:["SELECT topic, COUNT(*)","FROM course_projects","GROUP BY topic;"],
 CN:["workstation → switch","switch → router","router → destination"],
 CA:["01  FETCH","02  DECODE","03  EXECUTE"],
 TC:["Q = { q₀, q₁, q₂ }","Σ = { 0, 1 }","q₀ → q₁ → q₂"],
 C:["#include <stdio.h>","int main(void) {","  return 0;","}"],
};

function PosterFaculty({course}:{course:Course}){
 const faculty=course.facultyProfile;
 if(!faculty)return null;
 const initials=faculty.name.replace(/^(?:Mr|Ms|Mrs|Dr|Prof)\.?\s+/i,"").trim().split(/\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase()||"F";
 return <aside className="scs-poster-faculty" aria-label="Course faculty">
  <div className="scs-poster-portrait" aria-hidden="true">
   <FacultyPortrait facultyId={faculty.id} fallback={initials}/>
  </div>
  <div className="scs-poster-faculty-copy">
   <span className="scs-poster-label">Course faculty</span>
   <a className="scs-poster-faculty-name" href={"/courses/"+encodeURIComponent(course.slug)+"/instructor"}>{faculty.name}</a>
   {faculty.designation&&<p>{faculty.designation}</p>}
   {faculty.qualification&&<p>{faculty.qualification}</p>}
   {faculty.department&&<p className="scs-poster-department">{faculty.department}</p>}
  </div>
 </aside>;
}

export function FeaturedBanner({item,course,now}:{item:Item;course:Course;now:number}){
 const artwork=courseCardArtwork(course.slug,course.track,course.artwork),open=canApply(course);
 const status=intakeStatus(course);
 const courseUrl="/courses/"+encodeURIComponent(course.slug);
 return <PosterTheme artwork={artwork??"/logo-shield.svg"} hasFaculty={!!course.facultyProfile}>
  {artwork&&<div className="scs-poster-background" style={{backgroundImage:"url("+artwork+")"}} aria-hidden="true"/>}
  <div className="scs-poster-shade" aria-hidden="true"/>
  <div className="scs-poster-copy">
   <div className="scs-poster-meta">
    <span className="scs-poster-label">{item.exclusive?"Exclusive Short-Term Course":item.trackLabel}</span>
    <span className="scs-poster-status" data-status={status}>{applicationsStatus(status)}</span>
   </div>
   <h2>{publicCourseTitle(course)}</h2>
   <CourseDescription text={course.blurb}/>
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
  <div className="scs-poster-media">
   {artwork?<div className="scs-poster-course-art" aria-hidden="true">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={artwork} alt="" width={1200} height={1200} decoding="async"/>
   </div>:<div className="subject-art scs-poster-code" aria-hidden="true"><div className="subject-art-code"><strong>{item.tag}</strong><pre>{(motifs[item.tag]??motifs.C).join("\n")}</pre></div></div>}
   <PosterFaculty course={course}/>
  </div>
 </PosterTheme>;
}
