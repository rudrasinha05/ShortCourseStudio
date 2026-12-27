import {facultyLinkFields,getFacultyLinks} from "@/lib/faculty-links";
import {FacultyPortrait} from "@/app/faculty-portrait";
import {notFound} from "next/navigation";
import {ArrowLeft,ArrowRight,BookOpen,Building2,ExternalLink,GraduationCap} from "lucide-react";
import {Frame} from "@/app/ui";
import {lookup} from "@/lib/enrollment";
import {publicCourseTitle} from "@/lib/programme";
import {durationText} from "@/lib/duration";
import styles from "./instructor.module.css";

export const dynamic="force-dynamic";
export const metadata={title:"Course instructor"};

export default async function InstructorPage({params}:{params:Promise<{slug:string}>}){
 const {slug}=await params;
 const course=await lookup(slug);
 if(!course||course.visibility!=="published"||!course.facultyProfile)notFound();
 const {name,qualification,department,designation}=course.facultyProfile;
 const socialLinks=await getFacultyLinks(course.facultyProfile.id);
 const title=publicCourseTitle(course), courseUrl="/courses/"+slug;
 const initials=name.replace(/^(?:Mr|Ms|Mrs|Dr|Prof)\.?\s+/i,"").trim().split(/\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase();
 return <Frame><section className={"wrap "+styles.profile} aria-labelledby="instructor-name">
  <a className={"textlink "+styles.back} href={courseUrl}><ArrowLeft size={16} aria-hidden="true"/> Back to course</a>
  <header className={styles.header}>
   <div className={styles.avatar} aria-hidden="true"><FacultyPortrait facultyId={course.facultyProfile.id} fallback={initials}/></div>
   <div>
    <h1 id="instructor-name">{name}</h1>
    {designation&&<p>{designation}</p>}
    {Object.keys(socialLinks).length>0&&<nav className={styles.socialLinks} aria-label="Faculty profile links">
     {facultyLinkFields.map(({name:field,label})=>socialLinks[field]&&(
      <a key={field} className={field==="linkedin"?"textlink "+styles.linkedin:"textlink"} href={socialLinks[field]} target="_blank" rel="noopener noreferrer" aria-label={field==="linkedin"?"LinkedIn profile of "+name:undefined} title={field==="linkedin"?"LinkedIn":undefined}>
       {field==="linkedin"?
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
         <rect width="24" height="24" rx="4" fill="#0a66c2"/>
         <path fill="#fff" d="M5 9h3v10H5zM6.5 5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM10 9h3v1.4c.6-1 1.6-1.6 2.9-1.6 2.6 0 3.1 1.7 3.1 3.9V19h-3v-5.6c0-1.2-.2-2.1-1.5-2.1-1.3 0-1.5 1-1.5 2.1V19h-3z"/>
        </svg>
        :<>{label} <ExternalLink size={14} aria-hidden="true"/></>}
      </a>
     ))}
    </nav>}
   </div>
  </header>
  <div className={styles.grid}>
   {(department||qualification)&&<section className={styles.card} aria-labelledby="faculty-details">
    <h2 id="faculty-details">Faculty details</h2>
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
