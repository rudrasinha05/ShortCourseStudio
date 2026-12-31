import {FacultyPortrait} from "@/app/faculty-portrait";
import {JsonLd} from "@/app/json-ld";
import "@/app/public-restyle.css";
import {WishlistButton} from "@/app/wishlist-client";
import {BackLink} from "@/app/back-link";
import {getBatchRules,priceText} from "@/lib/admin-controls";
import {BatchCountdown} from "@/app/batch-countdown";
import {wishlistStudentIdentity} from "@/lib/wishlist";
import {headers} from "next/headers";
import {notFound} from "next/navigation";
import {ArrowLeft,ArrowRight,ArrowDownToLine,CalendarPlus,Award,CalendarDays,Clock,Video} from "lucide-react";
import {Badge,Facts,Frame} from "@/app/ui";
import {getCourse,TRACK_DETAILS,CRASH_TITLE,cDayNumber,registrationSlug,isCShortCourse,C_DAY_SLUGS,regularModules} from "@/lib/courses";
import {canApply,cfg,db,enrollmentUnavailable,intakeStatus,lookup,paymentMode} from "@/lib/enrollment";
import {readBatchStart,scheduleLabel} from "@/lib/batch-schedule";
import {isExternalExpert} from "@/lib/public-instructor";
import {flagEnabled} from "@/lib/feature-flags";
import {WaitlistSlot} from "@/app/waitlist-slot";
import {courseBrief,DEPARTMENT,pythonDetails,publicCourseTitle} from "@/lib/programme";
import {NOINDEX_ROBOTS,publicPageMetadata} from "@/lib/seo";
import {durationText} from "@/lib/duration";
import {PosterTheme} from "@/app/poster-theme";
import {CourseDescription} from "@/app/course-description";
import {courseCardImage} from "@/lib/course-card-artwork";
import "@/app/detail-poster.css";
import {getPrograms,programName} from "@/lib/programs";
export const dynamic="force-dynamic";
export async function generateMetadata({params}:{params:Promise<{slug:string}>}){
 const course=await lookup((await params).slug);
 if(!course||course.visibility!=="published")return {title:"Course not found",robots:NOINDEX_ROBOTS};
 const day=cDayNumber(course.slug);
 return publicPageMetadata({
  title:(day?"Day "+day+" · ":"")+publicCourseTitle(course),
  description:course.blurb,
  path:"/courses/"+course.slug,
 });
}
export default async function CoursePage({params,searchParams}:{params:Promise<{slug:string}>;searchParams?:Promise<{waitlist?:string}>}){
 const c=await lookup((await params).slug);if(!c||c.visibility!=="published"||(cDayNumber(c.slug)&&(await lookup(registrationSlug(c.slug)))?.visibility!=="published"))notFound();
 // Rendered per request (force-dynamic), so reading the clock here is safe.
 // eslint-disable-next-line react-hooks/purity
 const now=Date.now();
 const student=!!wishlistStudentIdentity(await headers());
 const brief=courseBrief(c),python=c.slug==="python-for-data-analytics";
 const defaults=getCourse(c.slug)??c;
 const anchor=TRACK_DETAILS[c.track].id;
 const day=cDayNumber(c.slug),cShortCourse=isCShortCourse(c.slug),registration=day?await lookup(registrationSlug(c.slug)):c;
 // External experts stay internal: no name, qualification, photo or instructor page on the public course page.
 const externalInstructor=await isExternalExpert(c.facultyProfile?.id),publicFaculty=externalInstructor?undefined:c.facultyProfile;
 const exclusive=!!day||!!c.exclusive;
 const modules=c.exclusive&&!cShortCourse&&getCourse(c.slug)?regularModules(c.track):[];
 const backHref=exclusive&&!cShortCourse?"/courses#exclusive-subjects":c.track==="C Programming"&&!cShortCourse?"/courses#regular-c-programming":"/courses#"+anchor;
 const trackTag=TRACK_DETAILS[c.track].tag;
 const programLabel=programName(await getPrograms(),c.program);
 const regStatus=intakeStatus(registration??c);
 const regSchedule=registration?.schedule?scheduleLabel(registration.schedule,now):"To be announced after applications close";
 const regMode=registration?.mode||"Live online";
 const closesMs=registration&&canApply(registration)?Date.parse((await getBatchRules(registration.slug,registration.batch)).closes_at||""):NaN;
 const closingSoon=Number.isFinite(closesMs)&&closesMs>now&&closesMs-now<=2*86400000;
 const objectives=[...brief.objectives.slice(0,3),c.outcome];
 const showCalendarIcs=!!readBatchStart((registration??c).schedule)&&(cfg.DB?await flagEnabled(db(),"calendar_ics").catch(()=>false):false);
 const hours=(c as {teachingDetails?:{hours:number}}).teachingDetails?.hours;
 return <Frame hideBack>
  <JsonLd data={{"@context":"https://schema.org","@type":"Course",name:publicCourseTitle(c),description:c.blurb,url:"https://www.shortcoursestudio.in/courses/"+c.slug,inLanguage:"en-IN",educationalLevel:c.level,
   provider:{"@type":"EducationalOrganization",name:"Short Course Studio",url:"https://www.shortcoursestudio.in/"},
   ...(c.feePaise>0?{offers:{"@type":"Offer",priceCurrency:"INR",price:c.feePaise/100,category:"Paid"}}:{}),
   hasCourseInstance:{"@type":"CourseInstance",courseMode:"online",...(hours?{courseWorkload:"PT"+hours+"H"}:{})}}}/>
  <PosterTheme className="detail-hero k-detail-hero scs-detail-poster" artwork={courseCardImage(c.slug,c.track,(c as {artwork?:string}).artwork)} hasFaculty={false}>
   <div className="scs-detail-bg" aria-hidden="true" style={{backgroundImage:"url("+courseCardImage(c.slug,c.track,(c as {artwork?:string}).artwork)+")"}}/><div className="scs-detail-shade" aria-hidden="true"/>
   <div className="wrap scs-detail-content">
    <p className="k-breadcrumb"><a href="/courses">Courses</a> / <a href={backHref}>{c.track}</a> / <span>{publicCourseTitle(c)}</span></p>
    <BackLink className="back" href={backHref}><ArrowLeft size={16}/> Back to {c.track}</BackLink>
    <div className="k-detail-chips">
     <Badge status={regStatus}/>
     <a className="k-pill" href={"/programs/"+(c.program||"step")}>{programLabel}</a>
     <span className="k-pill mono-outline">{trackTag}{registration?.batch?` · ${registration.batch.toUpperCase()}`:""}</span>
     <span className="k-pill muted">{day?(registration?publicCourseTitle(registration):CRASH_TITLE).toUpperCase()+" · DAY "+day:exclusive?"EXCLUSIVE SHORT-TERM COURSE":"REGULAR SHORT-TERM COURSE"}</span>
    </div>
    <h1>{publicCourseTitle(c)}</h1>
    <div className="k-detail-subtitle scs-detail-overview"><CourseDescription text={c.blurb} always/></div>
    <div className="k-detail-meta-row">
     <span className="k-detail-meta-item"><CalendarDays size={18} aria-hidden="true"/> {durationText(c)}</span>
     <span className="k-detail-meta-item"><Clock size={18} aria-hidden="true"/> {regSchedule}</span>
     <span className="k-detail-meta-item"><Video size={18} aria-hidden="true"/> {regMode}, recordings kept</span>
     <span className="k-detail-meta-item"><Award size={18} aria-hidden="true"/> Certificate anyone can verify</span>
    </div>
    {!day&&!exclusive&&<div style={{marginTop:16}}><Facts fee={priceText(c.feePaise)}/></div>}
    {python&&<a className="textlink" href="/brochure.pdf?v=network-builder-final-20261222" target="_blank" rel="noopener">Download the detailed brochure <ArrowDownToLine size={17}/></a>}
   </div>
  </PosterTheme>

  <div className="wrap k-detail-body">
   <div className="k-detail-main">
    <section className="k-detail-section" aria-labelledby="what-you-learn">
     <h2 id="what-you-learn">Learning objectives</h2>
     <div className="k-objectives-grid">
      {objectives.map((item,idx)=><div className="k-objective-card" key={item}>
       <h3>{idx===objectives.length-1?"Final project":`Outcome ${idx+1}`}</h3>
       <p>{item}</p>
      </div>)}
     </div>
    </section>

    <section className="k-detail-section" aria-labelledby="day-by-day-heading">
     {c.teachingDetails&&!day&&<p className="plan-time">{durationText(c)}</p>}
     <h2 id="day-by-day-heading">{day?"Day "+day+" plan":exclusive?"Day by day · Intensive plan":"Day by day"}</h2>
     {exclusive&&!day?<p className="plan-time" style={{marginBottom:14}}>One instructor covers one module per session. The plan condenses the core topics and practicals of all five modules.</p>:!exclusive&&<p className="plan-time" style={{marginBottom:14}}>Each session combines a lecture, a guided lab, a short review and a proctored test. The schedule and total length are set by the instructor.</p>}
     <ol className="days k-days-card">{c.days.map(([title,practical],i)=>{const original=python&&title===defaults.days[i][0]&&practical===defaults.days[i][1];const sessionModule=modules[i]?.title===title?modules[i]:null;return <li key={i}><span className="day-no">{day?"TOPIC":"DAY"} {String(i+1).padStart(2,"0")}</span><div style={{minWidth:0,flex:1}}><h3>{title}</h3>{original&&<p><strong>Lecture topics</strong>: {pythonDetails.lecture[i]}</p>}<p><strong>Guided practical</strong>: {original?pythonDetails.practical[i]:practical}</p>{original&&<p><strong>Lab output</strong>: {pythonDetails.evidence[i]}</p>}{c.exclusive&&!day&&<p><strong>Session length</strong>: as per the course plan</p>}{sessionModule&&<details className="intensive-topics"><summary>Topics covered in this session</summary><ul>{sessionModule.days.map(([topic])=><li key={topic}>{topic}</li>)}</ul></details>}{cShortCourse&&!day&&C_DAY_SLUGS[i]&&<a className="textlink" href={"/courses/"+C_DAY_SLUGS[i]}>View detailed day plan</a>}</div></li>})}</ol>
    </section>

    <section className="k-detail-section" aria-labelledby="earn-cert-heading">
     <h2 id="earn-cert-heading">How you earn the certificate</h2>
     <p style={{margin:"0 0 14px"}}>You pass by meeting all three criteria. Your Student Portal shows exactly where you stand.</p>
     <div className="k-cert-criteria-grid">
      <div className="k-cert-criteria-card"><div className="k-big">75%</div><p>minimum attendance across the course</p></div>
      <div className="k-cert-criteria-card"><div className="k-big">50%</div><p>average across the daily proctored tests</p></div>
      <div className="k-cert-criteria-card"><div className="k-big">Pass</div><p>on the CodeChef final assessment</p></div>
     </div>
     <div className="k-cert-sample-bar">
      <div>
       <div style={{fontSize:14,color:"var(--k-muted)"}}>Every certificate has a unique ID and a public check page</div>
       <div className="mono" style={{fontSize:14,marginTop:3}}>SCS-{trackTag}-2612-01-0042</div>
      </div>
      <a className="btn secondary" href="/certificate">See a sample certificate</a>
     </div>
    </section>

    <section className="k-detail-section" aria-labelledby="who-teaches-heading">
     <h2 id="who-teaches-heading">Who teaches</h2>
     <div className="k-teacher-card">
      <div className="k-teacher-avatar" aria-hidden="true"><FacultyPortrait facultyId={publicFaculty?.id} fallback="F"/></div>
      <div>
       {publicFaculty?<><a className="textlink" href={"/courses/"+c.slug+"/instructor"}>{publicFaculty.name}</a>{publicFaculty.qualification&&<p style={{margin:"3px 0 0",fontSize:14}}>{publicFaculty.qualification}</p>}</>:externalInstructor?<><strong style={{display:"block",fontSize:15,color:"var(--k-ink)"}}>Industry expert</strong><p style={{margin:"3px 0 0",fontSize:14}}>The instructor is an approved subject expert. Details are shared with enrolled students.</p></>:<><strong style={{display:"block",fontSize:15,color:"var(--k-ink)"}}>Host department faculty</strong><p style={{margin:"3px 0 0",fontSize:14}}>A faculty member from {DEPARTMENT}, GL Bajaj. The assigned instructor is confirmed when the batch opens.</p></>}
      </div>
     </div>
    </section>

    <section className="k-detail-section" aria-labelledby="before-apply-heading">
     <h2 id="before-apply-heading">Before you apply</h2>
     <div className="k-objective-card">
      <ul style={{margin:0,paddingLeft:20,display:"grid",gap:6,fontSize:14.5,color:"var(--k-ink-2)"}}>
       <li><strong>Who should attend:</strong> {brief.audience}</li>
       <li><strong>Prerequisites:</strong> {brief.prerequisite}</li>
       <li><strong>Tools &amp; setup:</strong> {c.tools}. {brief.resources}</li>
       <li><strong>Proctored tests:</strong> A laptop with a current browser, steady internet connection and working camera.</li>
      </ul>
     </div>
    </section>

    <section className="k-detail-section" aria-labelledby="common-questions-heading">
     <h2 id="common-questions-heading">Common questions</h2>
     <div className="k-faq-card">
      <div><strong>Can I change my course after paying?</strong><p>Fees are non-refundable. We can consider the application for alternate courses on the coordinator’s approval. <a className="textlink" style={{marginTop:0}} href="/fee-policy">Read the fee policy</a>.</p></div>
      <div><strong>What if I miss a live class?</strong><p>Recordings and lecture slides are posted in your Student Portal after the session ends so you can review and stay on track.</p></div>
     </div>
    </section>
   </div>

   <aside className="k-enroll-aside" aria-label="Registration details">
    <div className="enroll">
     <div className="k-batch-card-top" style={{marginBottom:6}}>
      <span className="mono" style={{fontSize:12,color:"var(--k-muted)"}}>BATCH {registration?.batch?registration.batch.toUpperCase():trackTag}</span>
      <Badge status={regStatus}/>
     </div>
     <h2 className="sr-only">Registration details</h2>
     <div className="k-enroll-price-row">
      {exclusive?<span className="k-enroll-price" style={{fontSize:22}}>{priceText(registration?.feePaise)} course fee</span>:<><span className="k-enroll-price">{priceText(registration?.feePaise)}</span><span style={{fontSize:13.5,color:"var(--k-muted)"}}>per participant</span></>}
     </div>
     {closingSoon&&<BatchCountdown target={closesMs} initialNow={now} label="Applications close in" doneLabel="Applications are closing" aria="Countdown to application deadline"/>}
     <dl>
      <dt>Duration</dt><dd>{durationText(c)}</dd>
      <dt>Batch schedule</dt><dd>{regSchedule}</dd>
      <dt>Mode / venue</dt><dd>{regMode}</dd>
     </dl>
     <div className="apply-row">
      {canApply(registration)?<a className="btn primary" href={"/apply?course="+registrationSlug(c.slug)}>Start application <ArrowRight size={17}/></a>:<div className="mutedbox">{enrollmentUnavailable(regStatus)}</div>}
      {showCalendarIcs&&<a className="btn secondary cal-icon-btn" href={"/api/calendar/"+registrationSlug(c.slug)} aria-label="Add batch to calendar (.ics)" title="Add batch to calendar"><CalendarPlus size={20} aria-hidden="true"/></a>}
     </div>
     <div className="course-detail-wishlist"><WishlistButton student={student} slug={c.slug} title={publicCourseTitle(c)}/></div>
     {canApply(registration)&&paymentMode()==="live"&&<small className="paymethods">Online payment options may include UPI, cards and net banking.</small>}
     <p style={{margin:"12px 0 0",fontSize:12.5,color:"var(--k-muted)"}}>You will sign in first. Your seat is confirmed after payment or college verification. <a href="/fee-policy" style={{textDecoration:"underline"}}>Fee policy</a></p>
     <WaitlistSlot slug={registrationSlug(c.slug)} status={regStatus} result={(await searchParams)?.waitlist}/>
    </div>
    <p className="k-enroll-help">Questions before you apply? <a className="textlink" style={{marginTop:0}} href="/help">Ask Student Support</a></p>
   </aside>
  </div>
 </Frame>;
}
