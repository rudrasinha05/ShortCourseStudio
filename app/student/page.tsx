import {wishlistStudentPath} from "@/lib/wishlist-path";
import {WishlistPanel} from "@/app/wishlist-client";
import {WishlistCourseCard} from "@/app/wishlist-course-card";
import {courseHref,wishlistCourseSummary,wishlistStudentIdentity} from "@/lib/wishlist";
import {loadReminderContact} from "@/lib/class-reminders";
import {ReminderContactForm} from "@/app/reminder-contact-form";
import {LearningPreferenceFields} from "@/app/learning-preference-fields";
import {emptyLearningPreferences,matchCourses} from "@/lib/learning-preferences";
import {loadLearningProfile} from "@/lib/student-learning-profile";
import {studentSupport,supportTypes} from "@/lib/staff";
import {readFlags} from "@/lib/feature-flags";
import {certificateRevokedForApplication,getMaterials,getNoticeTemplates,getSiteContent,learningFor} from "@/lib/admin-controls";
import {batchCode,courseIdFor} from "@/lib/ids";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {portalLoginPath} from "@/app/site-auth";
import {ArrowRight,BookOpen,Compass,LayoutDashboard,LifeBuoy,ClipboardList,Heart,CalendarPlus} from "lucide-react";
import {Badge,Frame} from "@/app/ui";
import {PortalAccount,PortalNotice} from "@/app/portal-ui";
import {CourseSlideshow} from "./course-slideshow";
import {courseCardArtwork,courseCardImage} from "@/lib/course-card-artwork";
import {CourseGroup,JourneyCard} from "./course-cards";
import "./student-dash.css";
import {canApply,db,getCourses,intakeStatus,isPaidState,publicCatalogue} from "@/lib/enrollment";
import {getClassSessions,hasClassAccess,istNow} from "@/lib/class-sessions";
import {buildTimeline,completedDays,courseProgress} from "@/lib/class-slides";
import {CourseJourneyTimeline} from "./course-journey";
import {CalendarPrompt} from "./calendar-prompt";
import {getAssessments,getAttempts} from "@/lib/assessments";
import {reviewLabels} from "@/lib/form-workflows";
import {studentApplications} from "@/lib/portals";
import {cDayNumber} from "@/lib/courses";
import {publicCourseTitle} from "@/lib/programme";

export const dynamic="force-dynamic";
export const metadata={title:"Student Portal",robots:{index:false,follow:false}};
type Course=Awaited<ReturnType<typeof getCourses>>[number];
const portalNotices:Record<string,string>={"reminders-saved":"Reminder preferences saved.","reminders-invalid":"Enter an Indian mobile number or include the country code.","support-saved":"Support request received.","support-invalid":"Select an application and request type, and enter a message of 3 to 1,000 characters.","support-duplicate":"A request of this type is already open for this application. Check Your requests below for the status or reply.","support-unlinked":"This application is no longer linked to your account. Link it from Applications before submitting a request.",linked:"Application linked to your account.","preferences-saved":"Learning preferences saved.","preferences-invalid":"Could not save those preferences. Check your entries and try again.","not-linked":"Could not link that application. Check your reference, tracking code and signed-in email.",retry:"Could not complete the request. Please try again."};
const paymentLabel=(state:string)=>state==="paid"?"Paid":state==="test_paid"?"Test payment":state==="refunded"?"Refunded":state==="waived"?"Fee waived":"Not paid";

function Suggestions({id,title,description,courses,reasons,empty}:{id:string;title:string;description:string;courses:Course[];reasons?:Map<string,string[]>;empty?:string}){
 return <section id={id} className="portal-section"><h2>{title}</h2><p>{description}</p>
  {courses.length?<div className="grid">{courses.map(c=><WishlistCourseCard student key={c.slug} slug={c.slug} title={publicCourseTitle(c)} href={courseHref(c.slug)} label="View syllabus" image={courseCardImage(c.slug,c.track)}><Badge status={intakeStatus(c)}/><h4>{publicCourseTitle(c)}</h4><p>{c.track}</p>{reasons?.has(c.slug)&&<ul className="course-match-reasons" aria-label="Why this course">{reasons.get(c.slug)!.map(reason=><li key={reason}>{reason}</li>)}</ul>}</WishlistCourseCard>)}</div>:<p className="mutedbox">{empty??"No additional courses to show here yet."}</p>}
 </section>;
}
const studentSections=[
 {id:"overview",label:"Overview",description:"Your learning progress and next steps.",icon:LayoutDashboard},
 {id:"courses",label:"My courses",description:"Class links, materials and certificates for your enrolled courses.",icon:BookOpen},
 {id:"applications",label:"Applications",description:"Manage applications and check payment status.",icon:ClipboardList},
 {id:"explore",label:"Explore courses",description:"Find related courses and recommended next steps.",icon:Compass},
 {id:"wishlist",label:"Wishlist",description:"Find the courses you saved for later.",icon:Heart},
 {id:"support",label:"Help & support",description:"Send a question about your application to the organiser.",icon:LifeBuoy},
] as const;
type StudentView=typeof studentSections[number]["id"];
const studentUrl=(view:StudentView)=>view==="overview"?"/student":"/student?view="+view;
export default async function Student({searchParams}:{searchParams:Promise<{message?:string;view?:string;course?:string}>}){
 const user=wishlistStudentIdentity(await headers());
 const p=await searchParams;
 const group=studentSections.find(({id})=>id===p.view)??studentSections[0];
 const view=group.id;
 const selectedSlug=view==="wishlist"&&typeof p.course==="string"&&/^[a-z0-9][a-z0-9-]{0,99}$/.test(p.course)?p.course:undefined;
 if(!user)redirect(portalLoginPath(selectedSlug?wishlistStudentPath(selectedSlug):studentUrl(view)));
 const [courses,rows,content,notices,support,preferences,reminderContact,appMetaRows]=await Promise.all([getCourses(),studentApplications(user),getSiteContent(),view==="courses"?getNoticeTemplates():null,view==="support"?studentSupport(user.id):[],view==="explore"?loadLearningProfile(user.id):null,view==="support"?loadReminderContact(user.id):null,view==="courses"?db().prepare("SELECT id,created_at,amount FROM applications WHERE student_user_id=?").bind(user.id).all<{id:string;created_at:string;amount:number}>().then(r=>r.results):Promise.resolve([])]);
 const sdFlags=view==="support"||view==="courses"?await readFlags(db()):null;
 const appMeta=new Map(appMetaRows.map(m=>[m.id,m]));
 const publicCourses=publicCatalogue(courses);
 const enrolled=rows.filter(hasClassAccess),taken=new Set(rows.map(row=>row.slug));
 const selectedEnrollment=view==="courses"&&p.course?enrolled.find(r=>r.id===p.course):undefined;
 if(view==="courses"&&p.course&&!selectedEnrollment)redirect(studentUrl("courses"));
 const visibleEnrollments=selectedEnrollment?[selectedEnrollment]:enrolled;
 const courseMap=new Map(courses.map(c=>[c.slug,c]));
 const tracks=new Set(enrolled.map(r=>courseMap.get(r.slug)?.track));
 const candidates=publicCourses.filter(c=>!cDayNumber(c.slug)&&c.status!=="closed"&&!taken.has(c.slug));
 candidates.sort((a,b)=>Number(canApply(b))-Number(canApply(a)));
 const related=candidates.filter(c=>tracks.has(c.track)).slice(0,3);
 const prefs=preferences??emptyLearningPreferences;
 const matches=view==="explore"?matchCourses(candidates,prefs,content.recommendations).slice(0,3):[];
 const reasons=new Map(matches.map(match=>[match.course.slug,match.reasons]));
 const hasPreferences=prefs.interests.length>0||!!prefs.skills;
 const featured=publicCourses.filter(c=>!cDayNumber(c.slug)&&c.status!=="closed").sort((a,b)=>Number(canApply(b))-Number(canApply(a)));
 const perTrack=new Set<string>(),defaults=featured.filter(c=>{if(perTrack.has(c.track))return false;perTrack.add(c.track);return true;}).slice(0,6);
 const slides=content.slides.length?content.slides.flatMap(slug=>featured.filter(c=>c.slug===slug)):defaults;
 const [sessions,learning,materials,doneDays,tests,attempts]=view==="courses"?await Promise.all([Promise.all(visibleEnrollments.map(r=>getClassSessions(r.slug,r.batch))),learningFor(visibleEnrollments.map(r=>r.id)),Promise.all(selectedEnrollment?visibleEnrollments.map(r=>getMaterials(r.slug,r.batch)):visibleEnrollments.map(()=>Promise.resolve([]))),Promise.all(visibleEnrollments.map(r=>completedDays(r.slug,r.batch))),Promise.all(selectedEnrollment?visibleEnrollments.map(r=>getAssessments(r.slug,r.batch)):[]),Promise.all(selectedEnrollment?visibleEnrollments.map(r=>getAttempts(r.id)):[])]):[[],[],[],[],[],[]] as const;
 const activePending=!selectedEnrollment&&(view==="courses"||view==="overview")?rows.filter(r=>!hasClassAccess(r)&&!cDayNumber(r.slug)&&r.review_state!=="declined"&&r.payment_state!=="refunded"):[];
 const idTargets=view==="applications"?rows:view==="courses"?[...visibleEnrollments,...activePending]:view==="overview"?[...enrolled,...activePending]:[];
 const courseBatchIds=new Map(await Promise.all(idTargets.map(async r=>{
  const t=courseMap.get(r.slug)?.title??r.slug;
  const [cid,bid]=await Promise.all([courseIdFor(r.slug,t),batchCode(r.slug,r.batch,t)]);
  return [r.id,{courseId:cid,batchId:bid.code}] as const;
 })));
 const selectedRecord=selectedEnrollment?learning.find(item=>item.application_id===selectedEnrollment.id):undefined;
 const revokedCert=selectedEnrollment&&!selectedRecord?.certificate_id?await certificateRevokedForApplication(selectedEnrollment.id):null;

 const overviewLearning=view==="overview"&&enrolled.length?await learningFor(enrolled.map(r=>r.id)):[];
 const learnRows=view==="courses"?learning:overviewLearning;
 const titleOf=(slug:string)=>courseMap.has(slug)?publicCourseTitle(courseMap.get(slug)!):slug;
 const chipsOf=(id:string,batch:string)=>{const ids=courseBatchIds.get(id);return ids?["Course ID "+ids.courseId,"Batch ID "+ids.batchId]:[/^batch[- ]/i.test(batch)?batch.replace(/^batch[- ]/i,"Batch "):"Batch "+batch];};
 const recordOf=(id:string)=>learnRows.find(item=>item.application_id===id);
 const isPast=(id:string)=>{const rec=recordOf(id);return rec?.result==="passed"||rec?.result==="not_passed"||!!rec?.certificate_id;};
 const timelineHref=(id:string)=>studentUrl("courses")+"&course="+encodeURIComponent(id);
 const currentCard=(r:typeof rows[number],extra?:{percent:number;line:string})=><JourneyCard key={r.id} tone="current" title={titleOf(r.slug)} chips={chipsOf(r.id,r.batch)} pill="In progress" pillState="live" line={extra?.line??"Enrolled · "+paymentLabel(r.payment_state)} percent={extra?.percent??null} stages={["done","done","done","live"]} actions={[{href:timelineHref(r.id),label:"Open learning timeline",primary:true}]}/>;
 const pastCard=(r:typeof rows[number])=>{const rec=recordOf(r.id);return <JourneyCard key={r.id} tone="past" title={titleOf(r.slug)} chips={chipsOf(r.id,r.batch)} pill="Completed" pillState="done" line={rec?.certificate_id?"Certificate issued · "+rec.certificate_id:"Result: "+(rec?.result??"").replaceAll("_"," ")} stages={["done","done","done","done"]} actions={[{href:timelineHref(r.id),label:"View timeline"},...(rec?.certificate_id?[{href:"/certificate?id="+encodeURIComponent(rec.certificate_id),label:"Certificate"}]:[])]}/>;};
 const pendingCard=(r:typeof rows[number])=>{
  const payDone=isPaidState(r.payment_state)||r.payment_state==="waived",pay=r.payment_state==="unpaid"&&r.review_state!=="declined";
  return <JourneyCard key={r.id} tone="upcoming" title={titleOf(r.slug)} chips={chipsOf(r.id,r.batch)} pill={pay?"Payment due":"Awaiting access"} pillState="live" line={(reviewLabels[r.review_state]??r.review_state)+" · "+paymentLabel(r.payment_state)} stages={["done",payDone?"done":"live","wait","wait"]} actions={[...(pay?[{href:"/apply/billing?ref="+encodeURIComponent(r.id),label:"Complete payment",primary:true}]:[]),{href:"/apply?ref="+encodeURIComponent(r.id),label:"Open application"}]}/>;
 };
 const enrollCards=!selectedEnrollment&&view==="courses"?visibleEnrollments.map((r,i)=>{
  const rec=learning.find(item=>item.application_id===r.id);
  let attendance:number[]=[];try{const parsed=JSON.parse(rec?.attendance??"[]");if(Array.isArray(parsed))attendance=parsed.filter((d:unknown)=>typeof d==="number");}catch{}
  const tl=buildTimeline(sessions[i],doneDays[i],attendance),prog=courseProgress(tl),past=isPast(r.id);
  return {past,node:past?pastCard(r):currentCard(r,{percent:prog.percent,line:prog.finished+" of "+tl.length+" classes finished · attended "+prog.attended+"/"+tl.length})};
 }):[];
 const stats=[{label:"Enrolled courses",value:enrolled.length,view:"courses"},{label:"Applications",value:rows.length,view:"applications"},{label:"Paid or waived",value:rows.filter(r=>isPaidState(r.payment_state)||r.payment_state==="waived").length,view:"applications"}] as const;
 return <Frame portalHeader={{role:"Student",path:studentUrl(view),signedIn:true}}><div className="wrap portal admin-shell student-shell">
  <h1 className="sr-only">Student Portal</h1>
  <div className="admin-layout">
   <nav className="admin-sidebar" aria-label="Student sections"><p className="admin-nav-label">Workspace</p>{studentSections.map(({id,label,icon:Icon})=><a href={studentUrl(id)} aria-current={id===view?"page":undefined} key={id}><Icon size={17} aria-hidden="true"/><span>{label}</span></a>)}<div className="student-account-foot"><PortalAccount email={user.email} path={studentUrl(view)}/></div></nav>
   <div className="admin-workspace">
    <div className="admin-section-head"><p className="admin-kicker">Workspace / {group.label}</p><h2>{group.label}</h2><p>{group.description}</p></div>
    {view!=="support"&&<PortalNotice ok={p.message==="linked"||p.message==="preferences-saved"} message={p.message?portalNotices[p.message]:undefined}/>}
    {view==="overview"&&<>
     {enrolled[0]?<section className="k-next-step" aria-label="Your next step">
      <div className="k-next-step-copy">
       <div className="k-next-step-kicker">Your next step</div>
       <h3>{courseMap.has(enrolled[0].slug)?publicCourseTitle(courseMap.get(enrolled[0].slug)!):enrolled[0].slug}</h3>
       <p>Open your learning timeline for live class links, lecture slides, daily proctored tests and your certificate progress.</p>
      </div>
      <div className="actions">
       <a className="btn primary" href={studentUrl("courses")+"&course="+encodeURIComponent(enrolled[0].id)}>Open learning timeline <ArrowRight size={16} aria-hidden="true"/></a>
       {sdFlags?.device_check&&<a className="btn secondary" href={"/student/assessment/device-check?course="+encodeURIComponent(enrolled[0].id)}>Check device</a>}
      </div>
     </section>:activePending[0]?<section className="k-next-step" aria-label="Your next step">
      <div className="k-next-step-copy">
       <div className="k-next-step-kicker">Your next step</div>
       <h3>Finish your application for {courseMap.has(activePending[0].slug)?publicCourseTitle(courseMap.get(activePending[0].slug)!):activePending[0].slug}</h3>
       <p>Review status: {reviewLabels[activePending[0].review_state]??activePending[0].review_state} · Payment: {paymentLabel(activePending[0].payment_state)}.</p>
      </div>
      <div className="actions">
       <a className="btn primary" href={activePending[0].payment_state==="unpaid"&&activePending[0].review_state!=="declined"?"/apply/billing?ref="+encodeURIComponent(activePending[0].id):"/apply?ref="+encodeURIComponent(activePending[0].id)}>{activePending[0].payment_state==="unpaid"&&activePending[0].review_state!=="declined"?"Continue to payment":"Open application"} <ArrowRight size={16} aria-hidden="true"/></a>
      </div>
     </section>:<section className="k-next-step" aria-label="Your next step">
      <div className="k-next-step-copy">
       <div className="k-next-step-kicker">Your next step</div>
       <h3>Pick your first short course</h3>
       <p>Live evening classes on Cisco Webex, short daily proctored tests, a CodeChef final assessment and a verifiable certificate.</p>
      </div>
      <div className="actions">
       <a className="btn primary" href="/courses">Browse courses <ArrowRight size={16} aria-hidden="true"/></a>
       <a className="btn secondary" href="/apply">Apply now</a>
      </div>
     </section>}
     <div className="admin-metrics" aria-label="Key numbers">{stats.map(s=><a key={s.label} href={studentUrl(s.view)}><span>{s.label}</span><strong>{s.value}</strong><ArrowRight size={16} aria-hidden="true"/></a>)}</div>
     <section className="portal-section"><h2>Quick actions</h2><div className="admin-quick-grid">
      <a className="panel admin-quick-card" href="/apply"><span className="admin-icon"><ClipboardList size={19} aria-hidden="true"/></span><span><strong>Apply for a course</strong><small>Choose a batch that is accepting applications.</small></span><ArrowRight size={16} aria-hidden="true"/></a>
      <a className="panel admin-quick-card" href={studentUrl("courses")}><span className="admin-icon"><BookOpen size={19} aria-hidden="true"/></span><span><strong>Open my courses</strong><small>Find class links, recordings and learning materials.</small></span><ArrowRight size={16} aria-hidden="true"/></a>
     </div></section>
     {(enrolled.length>0||activePending.length>0)&&<section className="portal-section" aria-label="Active course journeys"><h2>Your course journeys</h2><div className="sd-groups">
      <CourseGroup title="Current courses" count={enrolled.filter(r=>!isPast(r.id)).length} empty="No course is running right now.">{enrolled.filter(r=>!isPast(r.id)).map(r=>currentCard(r))}</CourseGroup>
      <CourseGroup title="Upcoming courses" count={activePending.length} note="Applied, waiting for payment or class access." empty="No pending applications.">{activePending.map(r=>pendingCard(r))}</CourseGroup>
      <CourseGroup title="Past courses" count={enrolled.filter(r=>isPast(r.id)).length} empty="Finished courses and certificates will appear here.">{enrolled.filter(r=>isPast(r.id)).map(r=>pastCard(r))}</CourseGroup>
     </div></section>}
     <a className="textlink" href="/guidelines/students">Read the student guidelines <ArrowRight size={15} aria-hidden="true"/></a>
     <CourseSlideshow slides={slides.map(c=>({...c,title:publicCourseTitle(c),art:courseCardArtwork(c.slug,c.track)}))}/>
    </>}
  {view==="courses"&&<section className="portal-section" id="enrolled">
   {selectedEnrollment?<a className="textlink" href={studentUrl("courses")}>← Back to My courses</a>:<h2>Enrolled courses</h2>}
   {selectedEnrollment&&visibleEnrollments.length?<div className="portal-section">{visibleEnrollments.map((r,i)=>{
    const record=learning.find(item=>item.application_id===r.id);
    let attendance:number[]=[];try{const parsed=JSON.parse(record?.attendance??"[]");if(Array.isArray(parsed))attendance=parsed.filter((d:unknown)=>typeof d==="number");}catch{}
    const timeline=buildTimeline(sessions[i],doneDays[i],attendance),progress=courseProgress(timeline);
    const title=courseMap.has(r.slug)?publicCourseTitle(courseMap.get(r.slug)!):r.slug;
    const href=studentUrl("courses")+"&course="+encodeURIComponent(r.id);
    const ids=courseBatchIds.get(r.id);
    return <article className="panel portal-panel" key={r.id}>
     <div className="portal-panel-head" style={{display:"flex",flexWrap:"wrap",gap:12,alignItems:"flex-start",justifyContent:"space-between"}}>
      <div><h3>{selectedEnrollment?title:<a className="textlink" href={href}>{title}</a>}</h3><p>{/^batch[- ]/i.test(r.batch)?r.batch.replace(/^batch[- ]/i,"Batch "):"Batch "+r.batch}{ids?` · Course ID ${ids.courseId} · Batch ID ${ids.batchId}`:""} · {paymentLabel(r.payment_state)}</p></div>
      {selectedEnrollment&&!!sdFlags?.calendar_ics&&sessions[i].length>0&&["paid","test_paid"].includes(r.payment_state)&&<a className="btn secondary" href={"/api/calendar/"+encodeURIComponent(r.slug)} download><CalendarPlus size={16} aria-hidden="true"/> Add to calendar</a>}
     </div>
     {selectedEnrollment?<>
      {!!sdFlags?.calendar_ics&&sessions[i].length>0&&["paid","test_paid"].includes(r.payment_state)&&<CalendarPrompt slug={r.slug}/>}
      <CourseJourneyTimeline
       application={{...r,created_at:appMeta.get(r.id)?.created_at??"",amount:appMeta.get(r.id)?.amount??0}}
       courseId={ids?.courseId??r.slug}
       batchId={ids?.batchId??r.batch}
       enrolled
       dayTitles={courseMap.get(r.slug)?.days?.map(d=>d[0])}
       slots={sessions[i]}
       nowIst={istNow()}
       timeline={timeline}
       materials={materials[i]}
       tests={tests[i]}
       attempts={attempts[i]}
       record={record}
       revokedCert={revokedCert}
       attendance={attendance}
       classReminder={notices?.classReminder}
       withdrawEnabled={!!sdFlags?.student_withdraw}
       deviceCheckEnabled={!!sdFlags?.device_check}
      />
     </>:null}
    </article>;})}</div>:null}
   {!selectedEnrollment&&<div className="sd-groups">
    <CourseGroup title="Current courses" count={enrollCards.filter(c=>!c.past).length} empty="No enrolled courses yet. An accepted application with class access will appear here.">{enrollCards.filter(c=>!c.past).map(c=>c.node)}</CourseGroup>
    <CourseGroup title="Active course journeys (pending enrollment)" count={activePending.length} note="Applied, waiting for payment or class access." empty="No pending applications.">{activePending.map(r=>pendingCard(r))}</CourseGroup>
    <CourseGroup title="Past courses" count={enrollCards.filter(c=>c.past).length} empty="Finished courses and certificates will appear here.">{enrollCards.filter(c=>c.past).map(c=>c.node)}</CourseGroup>
   </div>}
  </section>}
  {view==="explore"&&<>
   <form className="panel formpanel" method="post" action="/forms/student/learning-profile">
    <h3>Your interests and skills</h3><p>Update the preferences from your application or add them here. They don’t affect admission decisions.</p>
    <LearningPreferenceFields value={prefs}/>
    <button className="btn primary">Save learning preferences</button>
   </form>
   <Suggestions id="related" title="Related courses" description="Build on subjects you’re already studying." courses={related}/>
   <Suggestions id="recommended" title="Recommended for you" description="Based on your interests, existing skills and experience. Each match shows why it fits." courses={matches.map(match=>match.course)} reasons={reasons}
    empty={hasPreferences?"No courses match those interests or skills right now. You can adjust your preferences or browse the full catalogue.":"Add your interests or skills above to see personalised recommendations."}/>
  </>}
  {view==="wishlist"&&<WishlistPanel courses={publicCourses.map(wishlistCourseSummary)} selectedSlug={selectedSlug}/>}
  {view==="applications"&&<section className="portal-section" id="applications"><h2>My applications</h2>
   {rows.length>0&&<ul className="portal-checklist panel">{rows.map(r=>{const ids=courseBatchIds.get(r.id);return <li key={r.id}><strong>{(courseMap.has(r.slug)?publicCourseTitle(courseMap.get(r.slug)!):r.slug)}</strong><span>{r.id}{ids?` · Course ID ${ids.courseId} · Batch ID ${ids.batchId}`:""} · {reviewLabels[r.review_state]??r.review_state} · {paymentLabel(r.payment_state)}</span><a className="textlink" href={"/apply?ref="+r.id}>Open application</a>{r.payment_state==="unpaid"&&r.review_state!=="declined"&&!cDayNumber(r.slug)&&<a className="textlink" href={"/apply/billing?ref="+encodeURIComponent(r.id)}>Complete payment</a>}</li>;})}</ul>}
   <details className="panel portal-panel portal-details"><summary>Link a previous application</summary><form className="formpanel" method="post" action="/forms/student/claim"><h3>Link an existing application</h3><p>Use your reference and tracking code. The application email must match your signed-in account.</p>
    <label>Application reference<input required name="id" maxLength={30} autoComplete="off"/></label>
    <label>Tracking code<input required name="code" type="password" minLength={64} maxLength={64} autoComplete="off"/></label><button className="btn primary">Link application</button>
   </form></details>
   <div className="portal-links"><a className="textlink" href="/apply">Apply for an open batch</a></div>
  </section>}
  {view==="support"&&<section className="portal-section" id="support"><h2>Application support</h2>
   <PortalNotice ok={p.message==="support-saved"||p.message==="reminders-saved"} message={p.message?portalNotices[p.message]:undefined}/>
   {rows.length?<form className="panel formpanel" method="post" action="/forms/student/support">
    <h3>Send a support request</h3><p>You can have one open request per type for each application.</p>
    <label>Application<select name="id" required>{rows.map(r=><option value={r.id} key={r.id}>{(courseMap.has(r.slug)?publicCourseTitle(courseMap.get(r.slug)!):r.slug)} · {r.id}</option>)}</select></label>
    <label>Request type<select name="type" required defaultValue=""><option value="" disabled>Select a request type</option>{Object.entries(supportTypes).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label>
    <label>How can we help?<textarea name="message" required minLength={3} maxLength={1000}/></label><button className="btn primary">Submit support request</button>
   </form>:<p className="mutedbox"><a className="textlink" href="/student?view=applications">Link an application</a> to send a support request.</p>}
   {support.length>0&&<section aria-labelledby="your-requests"><h3 id="your-requests">Your requests</h3><ul className="panel portal-checklist">{support.map(s=><li key={s.id}><strong>{supportTypes[s.type]} · {s.status==="open"?"Open":"Resolved"}</strong><span>{s.application_id}</span><p>{s.message}</p>{s.response&&<p><strong>Organiser reply</strong> {s.response}</p>}{sdFlags?.support_threads&&<a className="textlink" href={"/student/support/"+s.id}>Open thread</a>}</li>)}</ul></section>}
   {sdFlags?.student_data_requests&&<p className="mutedbox"><a className="textlink" href="/student/data">Download or delete my data</a></p>}
   <ReminderContactForm role="student" contact={reminderContact}/>
  </section>}
   </div>
  </div>
 </div></Frame>;
}
