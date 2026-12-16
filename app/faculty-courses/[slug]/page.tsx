import {requestIdentity} from "@/lib/portals";
import {eligibleForCollegeWaiver} from "@/lib/onboarding";
import "@/app/public-restyle.css";
import {WishlistButton} from "@/app/wishlist-client";
import {BackLink} from "@/app/back-link";
import {priceText} from "@/lib/admin-controls";
import {wishlistStudentIdentity} from "@/lib/wishlist";
import {headers} from "next/headers";
import {notFound} from "next/navigation";
import {ArrowLeft,ArrowRight,Award,CalendarDays,Clock,Video} from "lucide-react";
import {Badge,Frame} from "@/app/ui";
import {regularModules,TRACK_DETAILS} from "@/lib/courses";
import {canApply,enrollmentUnavailable,intakeStatus,lookup,paymentMode} from "@/lib/enrollment";
import {scheduleLabel} from "@/lib/batch-schedule";
import {courseBrief,DEPARTMENT,publicCourseTitle} from "@/lib/programme";
import {facultyTemplates} from "@/lib/faculty-templates";
import {NOINDEX_ROBOTS,publicPageMetadata} from "@/lib/seo";
import {durationText} from "@/lib/duration";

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
 const waiverIdentity=requestIdentity(await headers());
 const waiverOk=!!waiverIdentity&&await eligibleForCollegeWaiver(waiverIdentity.id,waiverIdentity.email);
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
 const trackTag=TRACK_DETAILS[c.track].tag;
 const regSchedule=c.schedule?scheduleLabel(c.schedule,now):"To be announced";
 const regMode=c.mode||"Live online";
 const objectives=[...brief.objectives.slice(0,3),c.outcome];
 return <Frame hideBack>
  <section className="detail-hero k-detail-hero">
   <div className="wrap">
    <p className="k-breadcrumb"><a href="/courses">Courses</a> / <a href="/courses#exclusive-subjects">{c.track}</a> / <span>{title}</span></p>
    <BackLink className="back" href="/courses#exclusive-subjects"><ArrowLeft size={16}/> Back to {c.track}</BackLink>
    <div className="k-detail-chips">
     <Badge status={intakeStatus(c)}/>
     <span className="k-pill mono-outline">{trackTag} · EXCLUSIVE SHORT-TERM COURSE</span>
     <span className="k-pill muted">{durationText(c)}</span>
    </div>
    <h1>{title}</h1>
    <p className="k-detail-subtitle">{c.blurb}</p>
    <div className="k-detail-meta-row">
     <span className="k-detail-meta-item"><CalendarDays size={18} aria-hidden="true"/> {durationText(c)}</span>
     <span className="k-detail-meta-item"><Clock size={18} aria-hidden="true"/> {regSchedule}</span>
     <span className="k-detail-meta-item"><Video size={18} aria-hidden="true"/> {regMode}, recordings kept</span>
     <span className="k-detail-meta-item"><Award size={18} aria-hidden="true"/> Certificate anyone can verify</span>
    </div>
   </div>
  </section>

  <div className="wrap k-detail-body">
   <div className="k-detail-main">
    <section className="k-detail-section" aria-labelledby="fc-outcomes">
     <h2 id="fc-outcomes">What you will be able to do</h2>
     <div className="k-objectives-grid">
      {objectives.map((item,idx)=><div className="k-objective-card" key={item}><h3>{idx===objectives.length-1?"Final project":`Outcome ${idx+1}`}</h3><p>{item}</p></div>)}
     </div>
    </section>

    <section className="k-detail-section" aria-labelledby="fc-days">
     <h2 id="fc-days">Intensive plan</h2>
     <p className="plan-time" style={{marginBottom:14}}>One instructor covers one module per session. The plan condenses the core topics and practicals of all five modules together.</p>
     <ol className="days k-days-card">{c.days.map(([dayTitle,practical],i)=>{const sessionModule=modules[i]?.title===dayTitle?modules[i]:null;return <li key={i}><span className="day-no">DAY {String(i+1).padStart(2,"0")}</span><div style={{minWidth:0,flex:1}}><h3>{dayTitle}</h3><p><strong>Guided practical:</strong> {practical}</p><p><strong>Session length:</strong> as per the course plan</p>{sessionModule&&<details className="intensive-topics"><summary>Topics covered in this session</summary><ul>{sessionModule.days.map(([topic])=><li key={topic}>{topic}</li>)}</ul></details>}</div></li>})}</ol>
    </section>

    <section className="k-detail-section" aria-labelledby="fc-teacher">
     <h2 id="fc-teacher">Who teaches</h2>
     <div className="k-teacher-card">
      <div className="k-teacher-avatar" aria-hidden="true">F</div>
      <div>
       <strong style={{display:"block",fontSize:15,color:"var(--k-ink)"}}>Host department faculty</strong>
       <p style={{margin:"3px 0 0",fontSize:14}}>Faculty member from {DEPARTMENT}, GL Bajaj.</p>
      </div>
     </div>
    </section>

    <section className="k-detail-section" aria-labelledby="fc-prereq">
     <h2 id="fc-prereq">Before you apply</h2>
     <div className="k-objective-card">
      <ul style={{margin:0,paddingLeft:20,display:"grid",gap:6,fontSize:14.5,color:"var(--k-ink-2)"}}>
       <li><strong>Who should attend:</strong> {brief.audience}</li>
       <li><strong>Prerequisites:</strong> {brief.prerequisite}</li>
       <li><strong>Tools &amp; resources:</strong> {c.tools}. {brief.resources}</li>
      </ul>
     </div>
    </section>
   </div>

   <aside className="k-enroll-aside" aria-label="Registration details">
    <div className="enroll">
     <div className="k-batch-card-top" style={{marginBottom:6}}>
      <span className="mono" style={{fontSize:12,color:"var(--k-muted)"}}>EXCLUSIVE · {trackTag}</span>
      <Badge status={intakeStatus(c)}/>
     </div>
     <h2 className="sr-only">Registration details</h2>
     <div className="k-enroll-price-row">
      <span className="k-enroll-price">{priceText(c.feePaise)}</span>
      <span style={{fontSize:13.5,color:"var(--k-muted)"}}>course fee</span>
     </div>
     {waiverOk&&<div className="k-enroll-waiver">Free (₹0) for verified students of GL Bajaj. <a href="/faq" style={{textDecoration:"underline"}}>How verification works</a></div>}
     <dl>
      <dt>Duration</dt><dd>{durationText(c)}</dd>
      <dt>Batch schedule</dt><dd>{regSchedule}</dd>
      <dt>Mode / venue</dt><dd>{regMode}</dd>
     </dl>
     {canApply(c)?<a className="btn primary" href={"/apply?course="+c.slug}>Start application <ArrowRight size={17}/></a>:<div className="mutedbox">{enrollmentUnavailable(intakeStatus(c))}</div>}
     <div className="course-detail-wishlist"><WishlistButton student={student} slug={c.slug} title={title}/></div>
     {canApply(c)&&paymentMode()==="live"&&<small className="paymethods">Online payment options may include UPI, cards and net banking.</small>}
    </div>
   </aside>
  </div>
 </Frame>;
}
