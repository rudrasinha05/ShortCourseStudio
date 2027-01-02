import {FacultyPortrait} from "@/app/faculty-portrait";
import {notFound} from "next/navigation";
import {ArrowLeft,ArrowRight,BookOpen,Building2,GraduationCap} from "lucide-react";
import {Frame} from "@/app/ui";
import {lookup} from "@/lib/enrollment";
import {isExternalExpert} from "@/lib/public-instructor";
import {publicCourseTitle} from "@/lib/programme";
import {durationText} from "@/lib/duration";
import styles from "./instructor.module.css";

export const dynamic="force-dynamic";
export const metadata={title:"Course instructor"};

export default async function InstructorPage({params}:{params:Promise<{slug:string}>}){
 const {slug}=await params;
 const course=await lookup(slug);
 if(!course||course.visibility!=="published"||!course.facultyProfile||await isExternalExpert(course.facultyProfile.id))notFound();
 const {name,qualification,department,designation}=course.facultyProfile;
 const title=publicCourseTitle(course), courseUrl="/courses/"+slug;
 const initials=name.replace(/^(?:Mr|Ms|Mrs|Dr|Prof)\.?\s+/i,"").trim().split(/\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase();
 return <Frame><section className={"wrap "+styles.profile} aria-labelledby="instructor-name">
  <a className={"textlink "+styles.back} href={courseUrl}><ArrowLeft size={16} aria-hidden="true"/> Back to course</a>
  <header className={styles.header}>
   <div className={styles.avatar} aria-hidden="true"><FacultyPortrait facultyId={course.facultyProfile.id} fallback={initials}/></div>
   <div>
    <h1 id="instructor-name">{name}</h1>
    {designation&&<p>{designation}</p>}
   </div>
  </header>
  <div className={styles.grid}>
   {(department||qualification)&&<section className={styles.card} aria-labelledby="faculty-details">
    <h2 id="faculty-details">Instructor details</h2>
    <dl className={styles.facts}>
     {department&&<div><dt><Building2 size={18} aria-hidden="true"/> Department</dt><dd>{department}</dd></div>}
     {qualification&&<div><dt><GraduationCap size={18} aria-hidden="true"/> Qualification</dt><dd>{qualification}</dd></div>}
    </dl>
   </section>}
   <section className={styles.card} aria-labelledby="faculty-course-title">
    <p className={styles.courseLabel}><BookOpen size={18} aria-hidden="true"/> Course taught</p>
    <h2 id="faculty-course-title">{title}</h2>
    {course.teachingDetails&&<p className={styles.duration}>{durationText(course)}</p>}
    <a className="textlink" href={courseUrl}>View syllabus <ArrowRight size={16} aria-hidden="true"/></a>
   </section>
  </div>
 </section></Frame>;
}
