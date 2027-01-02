import {AcademicLink} from "@/app/academic-link";
import "./admin-people-restyle.css";
import "./s3-admin.css";
import {redirect} from "next/navigation";
import {LaunchReadiness} from "./launch-readiness";
import {BatchScheduleFields} from "./batch-schedule-fields";
import {BatchFlow} from "./batch-flow";
import {batchFlow} from "@/lib/batch-phase";
import {readBatchStart} from "@/lib/batch-schedule";
import {CourseOverview,CourseStrip} from "./course-overview";
import {OverviewCharts} from "./overview-charts";
import {StudentDirectory,type DirectoryParams} from "./student-directory";
import {reminderPreview} from "@/lib/class-reminders";
import {ArrowRight,BookOpen,CalendarDays,ChartNoAxesColumn,Contact,Globe,GraduationCap,LayoutDashboard,Plus,ShieldCheck,Users,Wallet} from "lucide-react";
import {adminSections,adminTarget,adminUrl,adminViews,resolveSection,type AdminSection} from "@/lib/admin-navigation";
import {PortalAccessDenied,PortalAccount,PortalNotice} from "@/app/portal-ui";
import {FinanceWorkspace} from "./finance-workspace";
import {AdminRefundsView} from "./payments/refunds-view";
import {AdminChargebacksView} from "./payments/chargebacks-view";
import {readFlags} from "@/lib/feature-flags";
import type {FinanceParams} from "@/lib/finance";
import {PermissionsDashboard,type PermissionParams} from "./permissions-dashboard";
import {StaffPanel,SupportPanel,type StaffParams} from "./staff-panel";
import {ControlCenter} from "./control-center";
import {IntakePanel,SiteControlsPanel,intakeMessages} from "./intake-panel";
import {Group} from "./admin-ui";
import {SaveBar} from "./form-helpers";
import {AdminPortalPanel,facultyMessages} from "./portal-panel";
import {AdministratorPanel} from "./administrator-panel";
import {AdminPayoutBankPanel} from "./payout-bank-panel";
import {headers} from "next/headers";
import {crashCourse,getBannerFields} from "@/lib/course-banners";
import {cDayNumber,CRASH_SLUG,isCShortCourse} from "@/lib/courses";
import {getClassSessions,getSharedClassLink} from "@/lib/class-sessions";
import {batchRoster,completedDays,sessionState} from "@/lib/class-slides";
import {batchPerformance,batchStudents,getAssessments} from "@/lib/assessments";
import {getBatchRules,getMaterials,priceText} from "@/lib/admin-controls";
import {overviewData} from "@/lib/admin-overview";
import {batchCode,courseAndBatchIds} from "@/lib/ids";
import {Frame} from "@/app/ui";
import {requestIdentity} from "@/lib/portals";
import {canApply,db,getSiteControls,isAdminIdentity,isPortalAdmin,getCourses,paymentMode} from "@/lib/enrollment";
import {Applications, type ApplicationParams} from "./applications";

export const dynamic="force-dynamic";
export const metadata={title:"Admin Portal",robots:{index:false,follow:false}};
const messages:Record<string,string>={"window-invalid":"Course saved, but the open or close date is not valid.","window-order":"Course saved, but applications must close after they open.","window-stale":"This batch changed. Reload and set the dates again.","window-locked":"This batch is completed, so its dates are locked.","courses-bulk-deleted":"Selected courses were deleted. Their applications, students and payments are kept, and you can restore them from Deleted courses.","courses-bulk-restored":"Course restored as a draft.","student-deleted":"Student account and unpaid application records were permanently deleted.","student-deleted-storage":"Student database records deleted. A private file could not be removed; check file storage cleanup.","reviewed-refund":"Status saved. This student already paid: issue the refund in Razorpay. The application shows Refunded once Razorpay processes it.","banner-saved":"Homepage banner saved.","banner-invalid":"Check the batch, start time and photo URL.","classes-saved":"Class schedule saved.","classes-invalid":"Check the batch, start and end times, and HTTPS links.","access-saved":"Class access updated.","access-invalid":"Accept the application before granting class access.",saved:"Course changes saved.","courses-bulk-saved":"Selected courses updated.","courses-bulk-invalid":"Nothing was changed. The selected courses may already be in that state.",reviewed:"Application status updated.",invalid:"The details could not be saved. Check the form and try again.",schedule:"Enter the schedule and delivery mode before opening applications.","schedule-invalid":"Choose a valid date, time and delivery mode.","course-batch-stale":"The active batch changed. Reload this course before saving.",instructor:"Save one instructor in the course banner section for this batch before opening applications.","parent-course":"Open applications on the full C Programming course, not on an individual day plan.",retry:"The request could not be completed. Please try again."};

type Course=Awaited<ReturnType<typeof getCourses>>[number];
type Params=ApplicationParams&DirectoryParams&StaffParams&PermissionParams&FinanceParams&{financeMessage?:string;section?:string;view?:string;course?:string;message?:string;portalMessage?:string;intakeMessage?:string;controlMessage?:string;adminStatus?:string;q?:string;actor?:string;action?:string;from?:string;to?:string;page?:string};
const icons={overview:LayoutDashboard,students:Users,courses:BookOpen,classes:CalendarDays,faculty:GraduationCap,staff:Contact,finance:Wallet,permissions:ShieldCheck,website:Globe,reports:ChartNoAxesColumn};
const quickLinks=[
 {label:"Review applications",description:"Check new submissions and update application status.",anchor:"applications",icon:Users},
 {label:"Manage batch admissions",description:"Open or close applications for a course.",anchor:"enrollment-controls",icon:BookOpen},
 {label:"Add an instructor",description:"Create an instructor profile with a short bio.",anchor:"add-faculty",icon:Plus},
 {label:"Set up a class",description:"Add class timings, live links or recordings.",anchor:"class-schedule",icon:CalendarDays},
] as const;
export default async function Page({searchParams}:{searchParams:Promise<Params>}){
 const h=await headers(),user=requestIdentity(h);
 if(!user)redirect("/admin/login");
 if(!isPortalAdmin(h))return <PortalAccessDenied role="Admin" path="/admin" email={user.email}><p>The Admin Portal is restricted to registered administrators. If you were assigned a staff role, open the <a className="textlink" href="/staff">Staff Portal</a>.</p></PortalAccessDenied>;
 const owner=isAdminIdentity(h);
 const [p,everyCourse]=await Promise.all([searchParams,getCourses()]);
 const courses=everyCourse.filter(c=>c.visibility!=="deleted"),deletedCourses=everyCourse.filter(c=>c.visibility==="deleted");
 const applicationFilters=!!(p.filter||p.q||p.page||p.batch||p.payment||p.review||p.reference||p.applicant||p.college||p.application||p.exception);
 if(p.section==="reports"&&p.view==="access")redirect(adminTarget("staff-access"));
 if(p.section==="staff"&&(p.staffAdd==="yes"||typeof p.staffEdit==="string")){
  redirect(adminTarget("permissions-dashboard",{permissionAssign:"staff",permissionEmail:typeof p.staffEdit==="string"?p.staffEdit:typeof p.staffEmail==="string"?p.staffEmail:""}));
 }
 const section=resolveSection(p.section,applicationFilters);
 const views=section==="overview"?[]:adminViews[section].filter(([id])=>id!=="payouts"||owner);
 const financeFlags=section==="finance"&&(p.view==="refunds"||p.view==="chargebacks")?await readFlags(db()):null;
 const financeSpecialView=section==="finance"&&p.view==="refunds"&&financeFlags?.refund_flow?"refunds":section==="finance"&&p.view==="chargebacks"&&financeFlags?.chargeback_dispute?"chargebacks":"";
 const view=financeSpecialView||views.find(([id])=>id===p.view)?.[0]||(section==="students"&&applicationFilters?"applications":views[0]?.[0]??"");
 if(!courses.length)return <Frame portalHeader={{role:"Admin",path:"/admin",signedIn:true}}><div className="wrap portal"><h1>Admin Portal</h1><p>There are no courses yet. Add the first course from a completed Instructor Course Submission Form.</p><p><a className="btn primary" href="/admin/add-course">Add a course</a> <a className="btn secondary" href="/admin/data-reset">Data reset (owner)</a></p></div></Frame>;
 const explicitCourse=courses.find(x=>x.slug===p.course);
 const selected=explicitCourse??courses.find(x=>x.slug===CRASH_SLUG)??courses[0];
 const c=cDayNumber(selected.slug)&&view!=="syllabus"?courses.find(x=>x.slug===CRASH_SLUG)??selected:selected;
 const group=adminSections.find(x=>x.id===section)!;
 const idMap=await courseAndBatchIds(courses);
 const navCourse:Record<string,string>=explicitCourse?{course:explicitCourse.slug}:{};
 const picker=({
  batch:{label:"Select course to launch or configure batch",button:"Load course"},
  syllabus:{label:"Course or day plan to edit",button:"Load syllabus"},
  catalogue:{label:"Course for catalogue visibility",button:"Load course visibility"},
  schedule:{label:"Course for class timetable",button:"Load timetable"},
  resources:{label:"Course for learning materials",button:"Load resources"},
  assignments:{label:"Course for instructor assignment",button:"Load assignments"},
  banners:{label:"Course for homepage banner",button:"Load banner"},
 } as Record<string,{label:string;button:string}>)[view];
 const intakeCourse=explicitCourse&&explicitCourse.visibility==="published"&&!cDayNumber(explicitCourse.slug)?explicitCourse:undefined;
 const notice=p.message?messages[p.message]:p.portalMessage?facultyMessages[p.portalMessage]:p.intakeMessage?intakeMessages[p.intakeMessage]:p.controlMessage?({
  saved:"Changes saved.",invalid:"Nothing was saved. Check the fields and try again.",
  "faculty-updated":"Instructor profile updated.",
  "approval-saved":"Course approval updated.",
  "approval-blocked":"The approval step was not changed. See the reasons in the Approval panel.",
  "batch-faculty-saved":"Batch instructor assignment saved.",
  "batch-faculty-blocked":"Could not assign instructor. Check that the instructor profile and batch are active. A batch with recorded income or completed classes cannot be reassigned.",
  "faculty-email-in-use":"That email is already used by another instructor profile.",
  "faculty-email-confirm":"Confirm the new email belongs to this instructor before saving.",
  "faculty-profile-stale":"This instructor profile changed. Review the current email and try again.",
 } as Record<string,string>)[p.controlMessage]:undefined;
 const ok=["courses-bulk-deleted","courses-bulk-restored","saved","reviewed","reviewed-refund","classes-saved","access-saved","banner-saved","faculty-added","faculty-updated","assignment-saved","proposal-reviewed","account-verified","account-removed","student-deleted","courses-bulk-saved","approval-saved","intake-saved","intake-faculty-saved","batch-faculty-saved","site-saved"].includes(p.message??p.portalMessage??p.intakeMessage??p.controlMessage??"");
 return <Frame portalHeader={{role:"Admin",path:"/admin",signedIn:true}}><div className="wrap portal admin-shell">
  <header className="admin-hero"><div><p className="admin-kicker">Short Course Studio</p><h1>Admin Portal</h1><p>Manage courses, students and the website from one place.</p></div><div className="admin-header-account"><PortalAccount email={user.email} path="/admin" actions={<><a className="admin-site-link" href={adminTarget("administrator-access")}>Manage admins</a>{owner&&<a className="admin-site-link" href="/admin/security">Admin security</a>}</>}/></div></header>
   <AcademicLink kind="admin"/>
  <div className="admin-layout">
   <nav className="admin-sidebar" aria-label="Admin sections"><p className="admin-nav-label">Workspace</p>{adminSections.map(item=>{const Icon=icons[item.id];return <a key={item.id} aria-current={item.id===section?"page":undefined} href={adminUrl(item.id,navCourse)}><Icon size={17} aria-hidden="true"/><span>{item.label}</span></a>;})}</nav>
   <div className="admin-workspace" id="admin-workspace">
    <div className="admin-section-head" style={{display:"flex",flexWrap:"wrap",alignItems:"flex-end",justifyContent:"space-between",gap:12}}>
     <div><p className="admin-kicker">Workspace / {group.label}</p><h2>{group.label}</h2><p>{group.description}</p></div>
     {section==="overview"&&<a className="btn primary" href={"/admin/batches?course="+c.slug+"#launch"}>Launch a batch</a>}{section==="overview"&&<a className="btn secondary" href="/admin/add-course">Add a course</a>}{section==="overview"&&<a className="btn secondary" href="/admin/data-reset">Data reset (owner)</a>}
    </div>
    {views.length>0&&<nav aria-label={group.label+" tools"} className="admin-tabs">{views.map(([id,label])=><a key={id} aria-current={id===view?"page":undefined} href={adminUrl(section,{view:id,...navCourse})}>{label}</a>)}</nav>}
    <PortalNotice message={notice} ok={ok}/>
    {section!=="overview"&&await (await import("./reports-link")).AttentionBar()}
    {picker&&<CoursePicker courses={courses} selected={c} section={section} view={view} ids={idMap} {...picker}/>}
    {section==="courses"&&view!=="admissions"?<CourseStrip c={c} ids={idMap}/>:section!=="overview"?<SelectedContextBar c={c} ids={idMap}/>:null}
    {section==="overview"&&await (await import("./reports-link")).ReportsLink()}
    {section==="overview"&&await (await import("./reports-link")).AdminToolLinks()}
    {section==="overview"&&await (await import("./reports-link")).ConductReportsLink()}
    {section==="courses"&&await (await import("./reports-link")).BatchOpsLink()}
    {section==="students"&&view==="roster"&&await (await import("./reports-link")).DuplicatesLink()}
    {section==="courses"&&view==="catalogue"&&<CourseOverview courses={courses} deleted={deletedCourses} ids={idMap}/>}
    {section==="overview"?<Overview courses={courses} selected={c} ids={idMap}/>:
     view==="roster"?<StudentDirectory courses={courses} params={p}/>:
     view==="applications"?<Applications courses={courses} p={p}/>:
     view==="support"?<SupportPanel/>:
     view==="admissions"?<IntakePanel courses={courses} selected={intakeCourse} ids={idMap}/>:
     view==="syllabus"?<CourseEditor c={c}/>:
     view==="schedule"?<ClassSchedule c={c} ids={idMap}/>:
     view==="payouts"&&owner?<AdminPayoutBankPanel/>:
     section==="faculty"?<AdminPortalPanel courses={courses} selected={c} view={view as "directory"|"proposals"|"assignments"}/>:
     view==="banners"?<CourseBanners c={c}/>:
     view==="controls"?<SiteControlsPanel selected={c}/>:
     section==="finance"?(view==="refunds"?<AdminRefundsView/>:view==="chargebacks"?<AdminChargebacksView/>:<FinanceWorkspace courses={courses} params={{...p,financeView:view}} admin/>):section==="staff"?<StaffPanel params={p}/>:section==="permissions"?<PermissionsDashboard params={p}/>:
     view==="admins"?<AdministratorPanel owner={owner} status={p.adminStatus}/>:
     view==="launch"?<LaunchReadiness courses={courses}/>:
     <ControlCenter courses={courses} selected={c} view={view} audit={{q:p.q,actor:p.actor,action:p.action,from:p.from,to:p.to,page:p.page}}/>}
   </div>
  </div>
 </div></Frame>;
}
type IdMap=Map<string,{courseId:string;batchId:string}>;
function SelectedContextBar({c,ids}:{c:Course;ids:IdMap}){
 const id=ids.get(c.slug)??{courseId:"",batchId:c.batch};
 return <section className="panel admin-status" aria-label="Selected course and batch">
  <div><strong>Selected course</strong><span>{c.title} · Course ID: <code>{id.courseId}</code></span></div>
  <div><strong>Active batch</strong><span>Batch ID: <code>{id.batchId}</code>{c.batch!==id.batchId.toLowerCase()?" ("+c.batch+")":""} · {c.status}</span></div>
  <div><strong>Manage</strong><a className="textlink" href={"/admin/batches?course="+c.slug+"#launch"}>Launch a batch</a> <a className="textlink" href={adminTarget("batch-rules",{course:c.slug})}>Batch rules</a></div>
 </section>;
}
function CoursePicker({courses,selected,section,view,label,button,ids}:{courses:Course[];selected:Course;section:AdminSection;view:string;label:string;button:string;ids:IdMap}){
 const options=courses.filter(x=>view==="syllabus"||!cDayNumber(x.slug));
 const selectedId=ids.get(selected.slug);
 return <form className="panel formpanel admin-course-picker" method="get" action="/admin">
  <input type="hidden" name="section" value={section}/><input type="hidden" name="view" value={view}/>
  <label>{label}<select name="course" defaultValue={selected.slug}>{options.map(x=>{const id=ids.get(x.slug);return <option key={x.slug} value={x.slug}>{cDayNumber(x.slug)?"C · Day "+cDayNumber(x.slug)+" · ":""}{x.title}{id?" · "+id.courseId+" · "+id.batchId:""}</option>;})}</select></label>
  <button className="btn secondary">{button}</button><span className="admin-field-hint">Course ID: <code>{selectedId?.courseId}</code> · Batch ID: <code>{selectedId?.batchId??selected.batch}</code>{selected.batch!==(selectedId?.batchId??"").toLowerCase()?" ("+selected.batch+")":""}</span>
 </form>;
}
const when=(s:string)=>new Date(s.length===16?s+":00+05:30":s+"+05:30").toLocaleString("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"});
const label=(s:string)=>s.replace(/_/g," ");
async function Overview({courses,selected,ids:idMap}:{courses:Course[];selected:Course;ids:IdMap}){
 const overviewFlags=await readFlags(db()),oversightLinks={oversight:overviewFlags.admin_oversight,cases:overviewFlags.conduct_cases};
 const d=db(),mode=paymentMode();
 const [o,controls,exceptions,learningExceptions]=await Promise.all([
  overviewData(),
  getSiteControls(),
  d.prepare(`SELECT
   COUNT(CASE WHEN payment_state='unpaid' AND review_state<>'declined' AND order_id IS NOT NULL AND (payment_id IS NULL OR payment_id NOT LIKE 'offline:%') THEN 1 END) AS awaitingOnline,
   COUNT(CASE WHEN payment_state='unpaid' AND order_id IS NOT NULL AND (payment_id IS NULL OR payment_id NOT LIKE 'offline:%') AND COALESCE(payment_order_mode,'')<>? THEN 1 END) AS wrongMode,
   COUNT(CASE WHEN review_state='declined' AND payment_state='paid' THEN 1 END) AS refundPaid,
   COUNT(CASE WHEN review_state='declined' AND payment_state='test_paid' THEN 1 END) AS refundTestPaid
   FROM applications`).bind(mode??"").first<{awaitingOnline:number;wrongMode:number;refundPaid:number;refundTestPaid:number}>(),
  d.prepare(`SELECT COUNT(DISTINCT id) AS n FROM applications WHERE EXISTS(SELECT 1 FROM assessment_attempts t WHERE t.application_id=applications.id AND (t.violations>0 OR t.status IN ('terminated','expired'))) OR EXISTS(SELECT 1 FROM learning_records l WHERE l.application_id=applications.id AND (l.result='not_passed' OR (l.result='passed' AND l.certificate_id IS NULL)))`).first<{n:number}>(),
 ]);
 const t=o.totals,open=courses.filter(c=>!cDayNumber(c.slug)&&canApply(c)).length;
 const title=(slug:string)=>courses.find(c=>c.slug===slug)?.title??slug;
 const snapshot=o.reports.slice(0,12);
 const ids=await Promise.all(snapshot.map(r=>batchCode(r.slug,r.batch,title(r.slug))));
 const awaitingOnline=exceptions?.awaitingOnline??0,wrongMode=exceptions?.wrongMode??0,refundPaid=exceptions?.refundPaid??0,refundTestPaid=exceptions?.refundTestPaid??0;
 const refundDue=refundPaid+refundTestPaid,paymentExceptions=awaitingOnline+refundDue;
 const learningExceptionsCount=learningExceptions?.n??0;
 const upcomingCount=o.live.length+o.today.length+o.week.length;
 const upcomingCourse=o.live[0]?.slug??o.today[0]?.slug??o.week[0]?.slug??selected.slug;
 const refundFilterUrl=adminTarget("applications",{review:"declined",payment:refundPaid>0?"paid":"test_paid"});
 const awaitingFilterUrl=adminUrl("finance",{view:"finance-ledger",financeCheck:"awaiting",financeState:"unpaid",financeChannel:"online"},"finance-workspace");
 const wrongModeFilterUrl=adminUrl("finance",{view:"finance-ledger",financeCheck:"wrong-mode",financeState:"unpaid"},"finance-workspace");
 const paymentExceptionUrl=refundDue>0&&awaitingOnline===0?refundFilterUrl:awaitingFilterUrl;
 const queues=[
  {name:"Pending reviews",value:t?.pending??0,detail:"Applications waiting for review",href:adminTarget("applications",{review:"pending"})},
  {name:"Upcoming classes",value:upcomingCount,detail:o.live.length+" live · "+o.today.length+" today · "+o.week.length+" next 7 days",href:adminTarget("class-schedule",{course:upcomingCourse})},
  {name:"Payment exceptions",value:paymentExceptions,detail:awaitingOnline+" awaiting · "+refundDue+" refund review",href:paymentExceptionUrl},
  {name:"Support requests",value:t?.support??0,detail:"Open student requests",href:adminTarget("support-requests",{})},
 ] as const;
 const exceptionQueues=[
  {name:"Wrong-mode payment orders",value:wrongMode,detail:"Unpaid orders created in a different checkout mode than "+(mode??"current"),href:adminTarget("applications",{exception:"wrong-mode"})},
  {name:"Awaiting online captures",value:awaitingOnline,detail:"Online orders started without captured payment",href:awaitingFilterUrl},
  {name:"Declined paid refunds",value:refundDue,detail:"Paid or test-paid applications declined during review",href:adminUrl("finance",{view:"finance-ledger",financeCheck:"refund-due"},"finance-workspace")},
  {name:"Learning & test exceptions",value:learningExceptionsCount,detail:"Proctoring violations, failed or expired day tests, results and certificates to issue",href:adminTarget("applications",{exception:"learning"})},
  {name:"Open support requests",value:t?.support??0,detail:"Student questions waiting for a reply",href:adminTarget("support-requests",{})},
 ] as const;
 const stats=[
  ["Open batches",open,"enrollment-controls",{}],["Applications",t?.applications??0,"applications",{}],["New this week",t?.newWeek??0,"applications",{}],
  ["Awaiting review",t?.pending??0,"applications",{review:"pending"}],["Enrolled students",t?.enrolled??0,"applications",{}],["Student accounts",t?.students??0,"applications",{}],
  ["Active instructors",t?.faculty??0,"faculty-directory",{}],["Verified payments",priceText(t?.verified??0),"batch-reports",{}],
 ] as const;
 const attention=[
  t?.pending?{text:t.pending+" application"+(t.pending===1?"":"s")+" waiting for review",href:adminTarget("applications",{review:"pending"})}:null,
  wrongMode?{text:wrongMode+" wrong-mode payment order"+(wrongMode===1?"":"s")+" needing reset",href:wrongModeFilterUrl}:null,
  awaitingOnline?{text:awaitingOnline+" online order"+(awaitingOnline===1?"":"s")+" awaiting payment confirmation",href:awaitingFilterUrl}:null,
  refundDue?{text:refundDue+" declined paid application"+(refundDue===1?"":"s")+" needing refund review",href:refundFilterUrl}:null,
  learningExceptionsCount?{text:learningExceptionsCount+" attendance, test, or certificate exception"+(learningExceptionsCount===1?"":"s")+" to review",href:adminTarget("applications",{exception:"learning"})}:null,
  t?.support?{text:t.support+" open support request"+(t.support===1?"":"s"),href:adminTarget("support-requests",{})}:null,
  o.proposals?{text:o.proposals+" course proposal"+(o.proposals===1?"":"s")+" to review",href:adminTarget("faculty-proposals",{})}:null,
  o.noLink.length?{text:o.noLink.length+" class"+(o.noLink.length===1?"":"es")+" in the next 7 days without a meeting link",href:adminTarget("class-schedule",{course:o.noLink[0].slug})}:null,
  o.noTest.length?{text:o.noTest.length+" upcoming class day"+(o.noTest.length===1?"":"s")+" without a test",href:adminTarget("learning-materials",{course:o.noTest[0].slug})}:null,
  controls.intake_paused?{text:"New applications are paused site-wide",href:adminTarget("site-controls",{})}:null,
  mode!=="live"?{text:mode==="test"?"Online checkout is in test mode":"Online checkout is not configured",href:adminTarget("launch-readiness",{})}:null,
 ].filter((x):x is {text:string;href:string}=>!!x);
 const classLine=(s:{slug:string;batch:string;day:number;starts_at:string;live_url:string})=><li key={s.slug+s.batch+s.day}><a className="textlink" href={adminTarget("class-schedule",{course:s.slug})}><strong>{title(s.slug)} · Day {s.day}</strong></a><span>{when(s.starts_at)} IST · {idMap.get(s.slug)?.courseId??""} · Batch {s.batch}{s.live_url?"":" · No meeting link"}</span></li>;
 const readinessItems=[
  {ok:mode==="live",text:mode==="live"?"Payments are in live mode":mode==="test"?"Payments are in test mode":"Online payments not configured",href:adminTarget("launch-readiness",{}),cta:"Check readiness"},
  {ok:!controls.intake_paused,text:controls.intake_paused?"New applications are paused site-wide":"New applications open for active batches",href:adminTarget("site-controls",{}),cta:"Site controls"},
  {ok:open>0,text:open>0?`${open} batch${open===1?" is":"es are"} accepting applications`:"No batches currently open for applications",href:adminTarget("enrollment-controls",{}),cta:"Open a batch"},
  {ok:paymentExceptions===0&&wrongMode===0,text:paymentExceptions===0&&wrongMode===0?"No unresolved payment exceptions":`${paymentExceptions+wrongMode} payment exception${paymentExceptions+wrongMode===1?"":"s"} need review`,href:paymentExceptionUrl,cta:"Review finance"},
 ];
 const readyCount=readinessItems.filter(r=>r.ok).length;
 return <div className="admin-overview">
  <section className="panel" aria-label="Launch readiness" style={{padding:"20px 24px"}}>
   <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:8}}>
    <h2 style={{margin:0,fontSize:18}}>Launch readiness</h2>
    <span className={"k-pill"+(readyCount===readinessItems.length?"":" warn")}>{readyCount} of {readinessItems.length} ready</span>
   </div>
   <ul className="k-readiness-list">
    {readinessItems.map(item=><li key={item.text}>
     <span className={"k-check-badge"+(item.ok?"":" alert")} aria-hidden="true">{item.ok?"✓":"!"}</span>
     <span>{item.ok?item.text:<><strong>{item.text}</strong> <a className="textlink" style={{marginTop:0}} href={item.href}>{item.cta}</a></>}</span>
    </li>)}
   </ul>
  </section>
  <section className="portal-section"><h2>Actionable queues</h2>
   <div className="admin-metrics" aria-label="Actionable queues">{queues.map(q=><a key={q.name} href={q.href}><span>{q.name}</span><strong>{q.value}</strong><small>{q.detail}</small><ArrowRight size={16} aria-hidden="true"/></a>)}</div>
  </section>
  <div className="admin-metrics" aria-label="Key numbers">{stats.map(([name,value,target,args])=><a key={name} href={adminTarget(target,args)}><span>{name}</span><strong>{value}</strong><ArrowRight size={16} aria-hidden="true"/></a>)}</div>
  <OverviewCharts titles={Object.fromEntries(courses.map(c=>[c.slug,c.title]))}/>
  <section className="portal-section"><h2>Needs your attention</h2>
   {attention.length?<ul className="panel portal-checklist overview-attention">{attention.map(x=><li key={x.text}><span>{x.text}</span><a className="textlink" href={x.href}>Open</a></li>)}</ul>:<p className="mutedbox">Nothing needs attention right now.</p>}
  </section>
  <section className="portal-section" aria-labelledby="exception-queues-heading"><h2 id="exception-queues-heading">Exception queues</h2>
   <div className="admin-metrics" aria-label="Exception queues">{exceptionQueues.map(q=><a key={q.name} href={q.href}><span>{q.name} ({q.value})</span><strong>{q.value}</strong><small>{q.detail}</small><ArrowRight size={16} aria-hidden="true"/></a>)}</div>
  </section>
  {(oversightLinks.oversight||oversightLinks.cases)&&<section className="portal-section" aria-labelledby="oversight-links-heading"><h2 id="oversight-links-heading">Oversight</h2>
   <ul className="panel portal-checklist">
    {oversightLinks.oversight&&<li><strong>Admin oversight</strong><span>Administrator cover, safe-to-publish check, test and live mode check, revenue and webhook health.</span><a className="textlink" href="/admin/oversight">Open oversight</a></li>}
    {oversightLinks.cases&&<li><strong>Conduct cases</strong><span>Confidential log of complaints against students, staff or instructors.</span><a className="textlink" href="/admin/conduct-cases">Open conduct cases</a></li>}
   </ul>
  </section>}
  <section className="portal-section"><h2>Classes</h2>
   <div className="overview-columns">
    <div className="panel"><h3>Live now</h3>{o.live.length?<ul className="portal-checklist">{o.live.map(classLine)}</ul>:<p className="mutedbox">No class is live.</p>}</div>
    <div className="panel"><h3>Today</h3>{o.today.length?<ul className="portal-checklist">{o.today.map(classLine)}</ul>:<p className="mutedbox">No more classes today.</p>}</div>
    <div className="panel"><h3>Next 7 days</h3>{o.week.length?<ul className="portal-checklist">{o.week.slice(0,6).map(classLine)}</ul>:<p className="mutedbox">No classes scheduled.</p>}</div>
   </div>
  </section>
  <section className="portal-section"><h2>Tests and performance</h2>
   <div className="admin-metrics" aria-label="Test summary">
    <a href={adminTarget("class-schedule")}><span>Tests submitted</span><strong>{o.tests?.taken??0}</strong><ArrowRight size={16} aria-hidden="true"/></a>
    <a href={adminTarget("class-schedule")}><span>Average score</span><strong>{o.tests?.avg==null?"—":Math.round(o.tests.avg)+"%"}</strong><ArrowRight size={16} aria-hidden="true"/></a>
    <a href={adminTarget("class-schedule")}><span>Attempts with violations</span><strong>{o.tests?.flagged??0}</strong><ArrowRight size={16} aria-hidden="true"/></a>
   </div>
  </section>
  {o.reports.length>0&&<section className="portal-section"><h2>Course and batch snapshot</h2>
   <div className="student-table-wrap" role="region" aria-label="Course and batch snapshot"><table><caption>Applications and enrollment by batch</caption><thead><tr><th>Course</th><th>Course ID</th><th>Batch</th><th>Batch ID</th><th>Starts</th><th>Applications</th><th>Accepted</th><th>Enrolled</th><th>Verified payments</th></tr></thead><tbody>
    {snapshot.map((r,i)=><tr key={r.slug+r.batch}><td><a className="textlink" href={adminTarget("applications",{course:r.slug,filter:r.slug,batch:r.batch})}>{title(r.slug)}</a></td><td><code>{idMap.get(r.slug)?.courseId??""}</code></td><td>{r.batch}</td><td><code>{ids[i].code}</code></td><td>{ids[i].start_date}</td><td>{r.applications}</td><td>{r.accepted}</td><td>{r.enrolled}</td><td>{priceText(r.verified)}</td></tr>)}
   </tbody></table></div></section>}
  <section className="portal-section"><h2>Recent activity</h2>
   <div className="overview-columns two">
    <div className="panel"><h3>Latest applications</h3>{o.recent.length?<ul className="portal-checklist">{o.recent.map(a=><li key={a.id}><a className="textlink" href={adminTarget("applications",{application:a.id})}><strong>{a.name}</strong></a><span>{title(a.slug)} · {label(a.review_state)} · {label(a.payment_state)}</span><small>{new Date(a.created_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</small></li>)}</ul>:<p className="mutedbox">No applications yet.</p>}<a className="textlink" href={adminTarget("applications")}>All applications</a></div>
    <div className="panel"><h3>Latest admin changes</h3>{o.audit.length?<ul className="portal-checklist">{o.audit.map(e=><li key={e.id}><strong>{e.action} · {e.target}</strong><small>{new Date(e.created_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST · {e.actor}</small></li>)}</ul>:<p className="mutedbox">No admin changes yet.</p>}<a className="textlink" href={adminTarget("change-history")}>Full change history</a></div>
   </div>
  </section>
  <section className="portal-section"><h2>Quick actions</h2><div className="admin-quick-grid">{quickLinks.map(({label,description,anchor,icon:Icon})=><a className="panel admin-quick-card" key={anchor} href={anchor==="add-faculty"?adminTarget("permissions-dashboard",{permissionAssign:"faculty"}):adminTarget(anchor,{course:selected.slug})}><span className="admin-icon"><Icon size={19} aria-hidden="true"/></span><span><strong>{label}</strong><small>{description}</small></span></a>)}</div></section>
  <section className="panel admin-status" aria-label="Website status">
   <div><strong>New applications</strong><span>{controls.intake_paused?"Paused site-wide":"Allowed for open batches"}</span></div>
   <div><strong>Online checkout</strong><a className="textlink" href={adminTarget("launch-readiness")}>{mode==="live"?"Live":mode==="test"?"Test only":"Not configured"} · Launch checklist</a></div>
   <div><strong>Open support requests</strong><a className="textlink" href={adminTarget("support-requests")}>{t?.support??0} · View requests</a></div>
  </section>
 </div>;
}
function courseFlow(c:Course,closesAt:string,x:{opensAt?:string;completedAt?:string;cancelledAt?:string},enrolled:number){
 const start=readBatchStart(c.schedule);
 return batchFlow({status:c.status,opensAt:x.opensAt,closesAt,startAt:start?Date.parse(start+"+05:30"):undefined,completedAt:x.completedAt,cancelledAt:x.cancelledAt,enrolled,intakeConstraint:c.intakeConstraint,now:Date.now()});
}
async function CourseEditor({c}:{c:Course}){
 const [windowRules,windowExtras,windowRoster]=await Promise.all([getBatchRules(c.slug,c.batch),import("@/lib/batch-extras").then(m=>m.getExtras(c.slug,c.batch)),batchRoster(c.slug,c.batch)]);
 const flowStages=courseFlow(c,windowRules.closes_at,windowExtras,windowRoster.enrolled);
 const istLocal=(iso:string)=>iso&&Number.isFinite(Date.parse(iso))?new Date(Date.parse(iso)+330*60000).toISOString().slice(0,16):"";
 return <section className="portal-section" id="course-management"><h2>Course details &amp; syllabus</h2><p>Edit what students see on the course page.</p>
 <form key={c.slug+"/"+c.batch} className="panel formpanel" action="/forms/admin/course" method="post">
 <h2>Edit course</h2>{c.facultyProfile&&<p>Assigned instructor <a className="textlink" href={adminTarget("faculty-directory").split("#")[0]+"#faculty-"+c.facultyProfile.id}>{c.facultyProfile.name}</a>{c.facultyProfile.qualification&&<> · {c.facultyProfile.qualification}</>}</p>}<p>{cDayNumber(c.slug)?"Exclusive day plan · Applications are managed on the full course.":c.exclusive?"Exclusive Short-Term Course · One instructor":"Regular Short-Term Course · One module"}</p><input type="hidden" name="slug" value={c.slug}/>
 <fieldset className="admin-fieldset"><legend>Course details</legend>
 <label>Title<input name="title" required minLength={3} maxLength={100} defaultValue={c.title}/><small className="admin-field-hint">3–100 characters</small></label>
 <label>Introduction<textarea name="blurb" required minLength={4} maxLength={450} defaultValue={c.blurb}/><small className="admin-field-hint">Up to 450 characters. Shown on the course card and page.</small></label>
 <label>Project outcome<textarea name="outcome" required minLength={4} maxLength={300} defaultValue={c.outcome}/><small className="admin-field-hint">Up to 300 characters. What the student can show at the end.</small></label>
 </fieldset>
 <input type="hidden" name="dayTotal" value={c.days.length}/>
 {c.days.map(([topic,practical],i)=><fieldset className="admin-fieldset admin-day" key={i}><legend>{cDayNumber(c.slug)?"Topic":"Day"} {i+1} of {c.days.length}</legend><label>Lecture topic<input name={"topic"+i} required minLength={2} maxLength={140} defaultValue={topic}/></label><label>Practical<textarea name={"practical"+i} required minLength={2} maxLength={320} defaultValue={practical}/></label></fieldset>)}
 <details className="admin-detail"><summary>Batch and application settings</summary><div className="formpanel"><BatchFlow stages={flowStages}/>
 <p>Every batch runs in this order. Set when applications open and close here. Add the class start date after applications close.</p>
 <input type="hidden" name="windowForm" value="1"/>
 <div className="portal-fields">
  <label>Applications open from (IST)<input type="datetime-local" name="opensAt" defaultValue={istLocal(windowExtras.opensAt??"")} min="2000-01-01T00:00" max="2099-12-31T23:59"/><small className="admin-field-hint">Keep the status below on &quot;not open yet&quot; and applications open by themselves at this time.</small></label>
  <label>Applications close on (IST)<input type="datetime-local" name="closesAtWindow" defaultValue={istLocal(windowRules.closes_at)} min="2000-01-01T00:00" max="2099-12-31T23:59"/><small className="admin-field-hint">Students see a countdown in the last 2 days.</small></label>
 </div>
 <BatchScheduleFields schedule={c.schedule} mode={c.mode}/>
 <input type="hidden" name="batch" value={c.batch}/><p>Batch ID: <strong>{(c.batch||"").toUpperCase()}</strong>. Use Fees, deadlines &amp; batches to start a different cohort.</p>
 <label>Application status<select name="status" defaultValue={cDayNumber(c.slug)?"soon":c.status}><option value="soon">Not open yet — applications locked</option>{!cDayNumber(c.slug)&&<option value="open">Open applications now</option>}<option value="closed">Applications closed</option></select></label></div></details>
 <div className="actions admin-sticky-actions"><button className="btn primary">Save changes</button><a className="btn secondary" href={"/courses/"+c.slug}>View course page</a></div></form>
 </section>;
}
async function ClassSchedule({c,ids}:{c:Course;ids:IdMap}){
 const [sessions,reminders,done,roster,mats,tests,perf,students,sharedLink]=await Promise.all([getClassSessions(c.slug,c.batch),cDayNumber(c.slug)?null:reminderPreview(c.slug,c.batch),completedDays(c.slug,c.batch),batchRoster(c.slug,c.batch),getMaterials(c.slug,c.batch),getAssessments(c.slug,c.batch),batchPerformance(c.slug,c.batch),batchStudents(c.slug,c.batch),getSharedClassLink(c.slug,c.batch)]);
 const ownLinks=await getClassSessions(c.slug,c.batch,true);
 const id=ids.get(c.slug);
 const batchLabel=(id?.batchId??c.batch)+(c.batch!==(id?.batchId??"").toLowerCase()?" ("+c.batch+")":"");
 return <section className="portal-section">
 {!cDayNumber(c.slug)&&<section className="panel admin-summary" aria-labelledby="batch-progress-title"><h2 id="batch-progress-title">Batch progress</h2>
  <p>{c.title} · Course ID: <code>{id?.courseId??""}</code> · Batch ID: <code>{id?.batchId??c.batch}</code> · {roster.enrolled} enrolled student{roster.enrolled===1?"":"s"} · {done.size}/{c.days.length} days marked complete by the instructor</p>
  <progress max={100} value={done.size*20} aria-label="Batch progress"/>
  <ul className="portal-checklist">{sessions.map(s=><li key={s.day}><strong>Day {s.day}</strong><span>{{upcoming:"Upcoming",live:"Live now",completed:"Completed"}[sessionState(s,done.has(s.day))]} · {roster.perDay[s.day-1]}/{roster.enrolled} attended · {mats.find(m=>m.day===s.day)?.slides_url?"Slides added":"No slides yet"}{s.live_url?"":" · No live link"}{tests.some(t=>t.day===s.day)?" · Test: "+(perf.get(s.day)?.submitted??0)+" submitted"+(perf.get(s.day)?", average "+perf.get(s.day)!.average+"%":""):" · No test"}</span></li>)}</ul>
  {students.length>0&&<div className="student-table-wrap" role="region" aria-label="Student performance"><table><caption>Student performance</caption><thead><tr><th>Student</th><th>Tests taken</th><th>Average</th><th>Violations</th><th>Reset a test</th></tr></thead><tbody>{students.map(st=><tr key={st.id}><td>{st.full_name}<br/><small>{st.email}</small></td><td>{st.taken}/{tests.length}</td><td>{st.avg===null?"—":st.avg+"%"}</td><td>{st.violations}</td><td>{st.taken>0&&<details className="admin-detail"><summary>Reset test</summary><form className="formpanel" method="post" action="/forms/admin/control/assessment-reset"><input type="hidden" name="slug" value={c.slug}/><input type="hidden" name="id" value={st.id}/><small>Clears 1 selected day attempt for {st.full_name} in {c.title} ({batchLabel}).</small><select name="day" aria-label="Day to reset">{[1,2,3,4,5].map(d=><option key={d} value={d}>Day {d}</option>)}</select><button className="btn secondary">Confirm reset</button></form></details>}</td></tr>)}</tbody></table></div>}
 </section>}
 {!cDayNumber(c.slug)&&<form id="class-schedule" className="panel formpanel" action="/forms/admin/sessions" method="post">
 <h2>Class schedule &amp; recordings</h2><p>Batch ID: <code>{id?.batchId??c.batch}</code>{c.batch!==(id?.batchId??"").toLowerCase()&&<> ({c.batch})</>}. Enter times in India Standard Time. Use private links restricted to enrolled students on your chosen platform.</p>
 <input type="hidden" name="slug" value={c.slug}/><input type="hidden" name="batch" value={c.batch}/>
 <label>One class link for the whole course <small>(for example a recurring Webex meeting — students see the same “Join the class” link every day)</small><input type="url" name="sharedLive" maxLength={1500} defaultValue={sharedLink} placeholder="https://…webex.com/…"/></label>
 <p><small>A link entered for a single day below replaces this one for that day only.</small></p>
 {sessions.map(s=><details className="admin-detail" key={s.day} open={s.day===1||undefined}><summary>Day {s.day} {s.starts_at?"· Scheduled":""}</summary><div className="formpanel">
 <label>Starts (IST)<input type="datetime-local" name={"start"+s.day} defaultValue={s.starts_at}/></label>
 <label>Ends (IST)<input type="datetime-local" name={"end"+s.day} defaultValue={s.ends_at}/></label>
 <label>Live class link<input type="url" name={"live"+s.day} maxLength={1500} defaultValue={ownLinks.find(o=>o.day===s.day)?.live_url??""} placeholder={sharedLink?"Uses the course link":""}/></label>
 <label>Recording link<input type="url" name={"replay"+s.day} maxLength={1500} defaultValue={s.replay_url}/></label>
 </div></details>)}
 <button className="btn primary">Save class schedule</button></form>}
 {reminders&&<section className="panel admin-summary" aria-labelledby="reminder-status-title">
  <h2 id="reminder-status-title">Class reminders</h2>
  <p>Scheduled reminders are for enrolled students and instructors assigned to this batch. WhatsApp is sent only to people who opt in.</p>
  <p><strong>Email:</strong> {reminders.channels.email?"Sender configured":"Not connected"} · <strong>WhatsApp:</strong> {reminders.channels.whatsapp?"Sender configured":"Not connected"}</p>
  {reminders.channels.email||reminders.channels.whatsapp?<p>The scheduled delivery job must also be connected. Batch delivery attempts: {reminders.totals.accepted??0} accepted by providers, {reminders.totals.failed??0} failed or unconfirmed, {reminders.totals.attempting??0} in progress or interrupted.</p>:<p>Reminders aren’t being sent yet. Connect the senders and scheduled delivery job to activate them.</p>}
 </section>}
 </section>;
}
async function CourseBanners({c}:{c:Course}){
 const [crashBanner,courseBanner]=await Promise.all([getBannerFields(crashCourse.slug,crashCourse.batch),isCShortCourse(c.slug)?null:getBannerFields(c.slug,c.batch)]);
 return <section className="portal-section"><h2>Course banners</h2><p>Set the instructor, image and timing for homepage batch promotions.</p>
 {courseBanner?<BannerForm id="course-banner" heading={c.title} slug={c.slug} batch={c.batch} data={courseBanner}/>:<BannerForm id="crash-banner" heading={c.slug===CRASH_SLUG?c.title:crashCourse.title} slug={crashCourse.slug} batch={crashCourse.batch} data={crashBanner}/>}
 </section>;
}
function BannerForm({id,heading,slug,batch,data}:{id:string;heading:string;slug:string;batch:string;data:Awaited<ReturnType<typeof getBannerFields>>}){
 return <form id={id} className="panel formpanel" action="/forms/admin/banner" method="post">
 <div className="admin-panel-line"><div><h2>Homepage banner</h2><p>{heading} · Batch {batch}</p></div><span className={"badge "+(data.visible?"open":"closed")}><i/>{data.visible?"Showing on homepage":"Hidden"}</span></div>
 <input type="hidden" name="slug" value={slug}/><input type="hidden" name="batch" value={batch}/>
 <Group title="Instructor" note="Who is teaching this batch.">
  <div className="admin-banner-photo">{data.photo&&/^https:\/\//.test(data.photo)?<img src={data.photo} alt="Current instructor photo" width={72} height={72} loading="lazy"/>:<span aria-hidden="true">No photo</span>}<div>
   <label>Instructor name<input name="faculty" maxLength={100} defaultValue={data.faculty}/></label>
   <label>Instructor photo URL<input name="photo" type={slug===crashCourse.slug?"text":"url"} maxLength={1500} defaultValue={data.photo} placeholder="https://…"/></label></div></div>
  <label>Qualification<input name="qualification" maxLength={150} defaultValue={data.qualification}/></label>
  <label>Working profile<input name="profile" maxLength={180} defaultValue={data.profile}/></label>
 </Group>
 <Group title="Schedule and visibility" note="When the batch starts and whether the banner is on the homepage.">
  <div className="portal-fields"><label>Start date and time (IST)<input name="startsAt" type="datetime-local" defaultValue={data.starts_at}/></label>
  <label>Timing or batch notes<input name="timing" maxLength={180} defaultValue={data.timing}/></label></div>
  <label className="check"><input type="checkbox" name="visible" value="yes" defaultChecked={!!data.visible}/> Show on homepage</label>
  <p>{slug===crashCourse.slug?"Leave the start and photo blank to use the launch defaults.":"Leave start time blank to use the first scheduled class, when available. Saving the instructor does not open applications."} Past batches are automatically removed.</p>
 </Group>
 <SaveBar formId={id} label="Save homepage banner"/></form>
}
