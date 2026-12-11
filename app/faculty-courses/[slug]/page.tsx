import "@/app/public-restyle.css";
import {WishlistButton} from "@/app/wishlist-client";
import {BackLink} from "@/app/back-link";
import {priceText} from "@/lib/admin-controls";
import {wishlistStudentIdentity} from "@/lib/wishlist";
import {headers} from "next/headers";
import {notFound} from "next/navigation";
import {ArrowLeft,ArrowRight} from "lucide-react";
import {Badge,Frame} from "@/app/ui";
import {regularModules} from "@/lib/courses";
import {canApply,enrollmentUnavailable,intakeStatus,lookup,paymentMode} from "@/lib/enrollment";
import {scheduleLabel} from "@/lib/batch-schedule";
import {courseBrief,publicCourseTitle} from "@/lib/programme";
import {facultyTemplates} from "@/lib/faculty-templates";
import {NOINDEX_ROBOTS,publicPageMetadata} from "@/lib/seo";

export const dynamic="force-dynamic";
const publicTitle=(course:{title:string;instructor?:string|null;track?:string},templateInstructor:string|null)=>{
 const first=publicCourseTitle(course);
 if(!templateInstructor)return first;
 return publicCourseTitle({title:first,instructor:templateInstructor,track:course.track});
};
export async function generateMetadata({params}:{params:Promise<{slug:string}>}){
 const slug=(await params).slug;
 const template=facultyTemplates.find(course=>course.slug===slug);
 if(!template)return {title:"Course not found",robots:NOINDEX_ROBOTS};
 const course=await lookup(slug);
 if(!course||course.visibility!=="published")return {title:"Course not found",robots:NOINDEX_ROBOTS};
 return publicPageMetadata({
  title:publicTitle(course,template.instructor),
  description:course.blurb,
  path:"/faculty-courses/"+course.slug,
 });
}
export default async function FacultyCourse({params}:{params:Promise<{slug:string}>}) {
 const slug=(await params).slug;
 const template=facultyTemplates.find(course=>course.slug===slug);
 if(!template)notFound();
 const c=await lookup(slug);
 if(!c||c.visibility!=="published")notFound();
 // Rendered per request (force-dynamic), so reading the clock here is safe.
 // eslint-disable-next-line react-hooks/purity
 const now=Date.now();
 const student=!!wishlistStudentIdentity(await headers());
 const brief=courseBrief(c);
 const modules=regularModules(c.track);
 const title=publicTitle(c,template.instructor);
 return <Frame hideBack><section className="detail-hero"><div className="wrap"><BackLink className="back" href="/courses#exclusive-subjects"><ArrowLeft size={16}/> Back to {c.track}</BackLink><div className="detail-grid"><div><span className="eyebrow">EXCLUSIVE SHORT-TERM COURSE</span><h1>{title}</h1><p>{c.blurb}</p><div className="course-detail-wishlist"><WishlistButton student={student} slug={c.slug} title={title}/></div></div><aside className="enroll"><Badge status={intakeStatus(c)}/><h2>Registration details</h2><dl><dt>Course fee</dt><dd>{priceText(c.feePaise)} for all five days</dd><dt>Duration</dt><dd>5 days · 3 hours/day · 15 hours total</dd><dt>Batch schedule</dt><dd>{c.schedule?scheduleLabel(c.schedule,now):"To be announced"}</dd><dt>Mode / venue</dt><dd>{c.mode||"To be announced"}</dd></dl>{canApply(c)?<a className="btn primary" href={"/apply?course="+c.slug}>Start application <ArrowRight size={17}/></a>:<div className="mutedbox">{enrollmentUnavailable(intakeStatus(c))}</div>}{canApply(c)&&paymentMode()==="live"&&<small className="paymethods">Online payment options may include UPI, cards and net banking.</small>}</aside></div></div></section>
 <section className="wrap syllabus"><div><span className="eyebrow">DAY-WISE COURSE CONTENT</span><h2>Five-day intensive plan</h2><p className="plan-time">One instructor covers one module per three-hour session. The plan condenses the core topics and practicals of all five modules into 15 hours.</p>
 <ol className="days">{c.days.map(([dayTitle,practical],i)=>{const sessionModule=modules[i]?.title===dayTitle?modules[i]:null;return <li key={i}><span className="day-no">DAY {String(i+1).padStart(2,"0")}</span><div><h3>{dayTitle}</h3><p><strong>Guided practical</strong> {practical}</p><p><strong>Session length</strong> 3 hours</p>{sessionModule&&<details className="intensive-topics"><summary>Topics covered in this session</summary><ul>{sessionModule.days.map(([topic])=><li key={topic}>{topic}</li>)}</ul></details>}</div></li>})}</ol></div>
 <div className="course-sidebar"><aside className="outcome"><h3>Learning objectives</h3><ul>{brief.objectives.map(item=><li key={item}>{item}</li>)}</ul><h3>Final project</h3><p>{c.outcome}</p></aside><aside className="outcome"><h3>Who should attend</h3><p>{brief.audience}</p><h3>Prerequisites</h3><p>{brief.prerequisite}</p><h3>Tools &amp; resources</h3><p>{c.tools}.</p><p>{brief.resources}</p></aside></div></section>
 </Frame>;
}
