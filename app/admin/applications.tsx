import {daysFromDetails} from "@/lib/course-days";
import "./s3-admin.css";
import {ApplicantTools} from "./control-center";
import {certificateRevokedForApplication, learningFor, notesFor, priceText} from "@/lib/admin-controls";
import {adminTarget, adminUrl} from "@/lib/admin-navigation";
import {applicationFlagsFor, getApplicationExtras, getStudentHistory, listExceptionApplications, normalizeExceptionKind, type AppExceptionKind} from "@/lib/admin-students";
import {hasClassAccess} from "@/lib/class-sessions";
import {cDayNumber, CRASH_SLUG} from "@/lib/courses";
import {getCourses, isPaidState, paymentAmount, paymentMode} from "@/lib/enrollment";
import {listApplications, normalizeAppFilters, paymentLabels, REVIEW_STATES, reviewLabels, type AppFilters} from "@/lib/form-workflows";
import {courseAndBatchIds, formatBatchCode} from "@/lib/ids";
import {supportTypes} from "@/lib/staff";
import {getStudentDeletionTarget} from "@/lib/student-deletion";

type Course = Awaited<ReturnType<typeof getCourses>>[number];
export type ApplicationParams = AppFilters & {
 filter?: string; page?: string; application?: string; exception?: string;
 historyCourse?: string; historyBatch?: string; historyReview?: string; historyPayment?: string;
};
const paymentLabel = (state:string) => Object.hasOwn(paymentLabels,state) ? paymentLabels[state as keyof typeof paymentLabels] : state;
const date = new Intl.DateTimeFormat("en-IN", {day:"numeric", month:"short", year:"numeric", timeZone:"Asia/Kolkata"});
const dateTime = new Intl.DateTimeFormat("en-IN", {day:"numeric", month:"short", year:"numeric", hour:"numeric", minute:"2-digit", timeZone:"Asia/Kolkata"});
const appliedOn = (value:string) => Number.isFinite(Date.parse(value)) ? date.format(new Date(value)) : "Not recorded";
const whenIst = (value:string) => Number.isFinite(Date.parse(value)) ? dateTime.format(new Date(value)) + " IST" : "Not recorded";
const EXCEPTION_LABELS:Record<AppExceptionKind,string>={
 "all":"All exceptions",
 "wrong-mode":"Wrong-mode orders",
 "awaiting":"Awaiting online captures",
 "refund-due":"Declined paid (refund due)",
 "learning":"Learning & test exceptions",
 "support":"Open support requests",
};

function StatusFilters({review,payment,history=false}:{review:string;payment:string;history?:boolean}) {
 return <>
  <label>Payment status<select name={history?"historyPayment":"payment"} defaultValue={payment}>
   <option value="">All payment statuses</option>{Object.entries(paymentLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
  </select></label>
  <label>Review status<select name={history?"historyReview":"review"} defaultValue={review}>
   <option value="">All review statuses</option><option value="pending">Awaiting review</option>
   {REVIEW_STATES.map(key=><option key={key} value={key}>{reviewLabels[key]}</option>)}
  </select></label>
 </>;
}

export async function Applications({courses,p}:{courses:Course[];p:ApplicationParams}) {
 const filter=courses.find(course=>course.slug===p.filter)?.slug??"";
 const page=typeof p.page==="string"&&/^[1-9][0-9]{0,4}$/.test(p.page)?Number(p.page):1;
 const filters=normalizeAppFilters(p);
 const exception=normalizeExceptionKind(p.exception);
 const list={filter,page:page>1?String(page):"",exception,...filters};
 const titles=new Map(courses.map(course=>[course.slug,course.title]));
 return <section id="applications" className="panel formpanel records s3a-card">
  {p.application ? <ApplicationDetail reference={p.application} p={p} list={list} titles={titles} courses={courses}/> :
   <><div className="s3a-section-head">
    <div><h2>Student applications</h2><p>Review admissions, verify payments, and resolve exceptions across all batches.</p></div>
    {exception&&<span className="s3a-badge s3a-badge--warn">{EXCEPTION_LABELS[exception]}</span>}
   </div>
   <div className="actions s3a-chip-bar" aria-label="Quick exception filters">
    <a className="textlink" aria-current={!exception&&!filters.review?"page":undefined} href={adminTarget("applications")}>All</a>
    <a className="textlink" aria-current={filters.review==="pending"?"page":undefined} href={adminTarget("applications",{review:"pending"})}>Pending review</a>
    <a className="textlink" aria-current={exception==="wrong-mode"?"page":undefined} href={adminTarget("applications",{exception:"wrong-mode"})}>Wrong-mode orders</a>
    <a className="textlink" aria-current={exception==="awaiting"?"page":undefined} href={adminTarget("applications",{exception:"awaiting"})}>Awaiting captures</a>
    <a className="textlink" aria-current={exception==="refund-due"?"page":undefined} href={adminTarget("applications",{exception:"refund-due"})}>Declined paid refunds</a>
    <a className="textlink" aria-current={exception==="learning"?"page":undefined} href={adminTarget("applications",{exception:"learning"})}>Learning &amp; test exceptions</a>
    <a className="textlink" aria-current={exception==="support"?"page":undefined} href={adminTarget("applications",{exception:"support"})}>Open support</a>
   </div>
   <form className="filter-form admin-filters s3a-toolbar" aria-label="Filter student applications" action="/admin#applications" method="get">
    <input type="hidden" name="section" value="students"/><input type="hidden" name="view" value="applications"/>
    <label>Application number<input name="reference" maxLength={30} defaultValue={filters.reference} placeholder="SCS-…"/></label>
    <label>Student name or email<input name="applicant" maxLength={160} defaultValue={filters.applicant}/></label>
    <label>Course<select name="filter" defaultValue={filter}><option value="">All courses</option>{courses.map(course=><option key={course.slug} value={course.slug}>{cDayNumber(course.slug)?"C · Day "+cDayNumber(course.slug)+" · ":""}{course.title}</option>)}</select></label>
    <label>Batch ID<input name="batch" maxLength={30} defaultValue={filters.batch}/></label>
    <label>College name<input name="college" maxLength={140} defaultValue={filters.college}/></label>
    <StatusFilters review={filters.review} payment={filters.payment}/>
    <label>Exception queue<select name="exception" defaultValue={exception}>
     <option value="">All applications</option>
     {(Object.keys(EXCEPTION_LABELS) as AppExceptionKind[]).map(key=><option key={key} value={key}>{EXCEPTION_LABELS[key]}</option>)}
    </select></label>
    {filters.q&&<label>General search<input name="q" maxLength={120} defaultValue={filters.q}/></label>}
    <div className="actions"><button className="btn primary">Apply filters</button><a className="textlink" href={adminTarget("applications")}>Clear filters</a></div>
   </form>
   <ApplicationResults filter={filter} page={page} filters={filters} exception={exception} list={list} titles={titles}/></>}
 </section>;
}

async function ApplicationResults({filter,page,filters,exception,list,titles}:{
 filter:string;page:number;filters:AppFilters;exception:AppExceptionKind|"";list:Record<string,string>;titles:Map<string,string>;
}) {
 const {rows,next}=exception
  ?await listExceptionApplications(exception,filter,page,filters)
  :await listApplications(filter,page,filters);
 const [flags,mode]=await Promise.all([applicationFlagsFor(rows.map(r=>r.id)),Promise.resolve(paymentMode())]);
 const link=(target:number)=>adminTarget("applications",{...list,page:target>1?String(target):""});
 const exportParams=new URLSearchParams(Object.entries(list).filter(([k,v])=>v&&k!=="exception"));
 return <>
  <div className="s3a-card-head">
   <p>{rows.length?rows.length+" records on page "+page+(exception?" ("+EXCEPTION_LABELS[exception]+")":""):"No applications match these filters."}</p>
   {rows.length>0&&<div className="actions">
    {exception
     ?<>
       <button type="button" className="btn secondary" disabled>Download page as CSV</button>
       <span className="admin-field-hint">CSV export uses standard course, review, and payment filters. Clear the exception queue filter or use Finance → Payment ledger for payment CSV export.</span>
      </>
     :<a className="btn secondary" href={"/forms/admin/export?"+exportParams}>Download page as CSV</a>}
   </div>}
  </div>
  <div className="application-list s3a-record-list">{rows.map(row=>{
   const rowFlags=flags.get(row.id);
   const isDay=!!cDayNumber(row.slug);
   const wrongMode=!isDay&&row.payment_state==="unpaid"&&!!row.order_id&&(!row.payment_id||!row.payment_id.startsWith("offline:"))&&rowFlags?.paymentOrderMode!==mode;
   const refundDue=!isDay&&row.review_state==="declined"&&(row.payment_state==="paid"||row.payment_state==="test_paid");
   const awaiting=!isDay&&row.payment_state==="unpaid"&&row.review_state!=="declined"&&!!row.order_id&&!wrongMode;
   const alerts:string[]=[];
   if(wrongMode)alerts.push("Wrong payment mode");
   else if(awaiting)alerts.push("Awaiting capture");
   if(refundDue)alerts.push("Refund review due");
   if(rowFlags?.openSupport)alerts.push(rowFlags.openSupport+" open support");
   if(rowFlags?.learningAlerts)alerts.push("Learning/test alert");
   const reviewBadge=row.review_state==="accepted"?"s3a-badge":row.review_state==="declined"?"s3a-badge s3a-badge--danger":"s3a-badge s3a-badge--warn";
   const payBadge=row.payment_state==="paid"||row.payment_state==="waived"?"s3a-badge":row.payment_state==="refunded"?"s3a-badge s3a-badge--muted":"s3a-badge s3a-badge--warn";
   return <article className={"app-record s3a-app-card"+(alerts.length?" has-alert":"")} key={row.id}>
    <div className="s3a-app-card-top">
     <a className="textlink s3a-app-card-title" href={adminTarget("applications",{...list,application:row.id})}><span className="s3a-mono">{row.id}</span> · {row.name}</a>
     <div className="s3a-app-card-chips">
      <span className={reviewBadge}>{reviewLabels[row.review_state]??row.review_state}</span>
      {!isDay&&<span className={payBadge}>{paymentLabel(row.payment_state)}</span>}
      <span className={hasClassAccess(row)?"s3a-badge":"s3a-badge s3a-badge--muted"}>{hasClassAccess(row)?"Enrolled":"Not granted"}</span>
     </div>
    </div>
    <p className="s3a-app-card-meta"><span>{row.email}</span><span>{row.college}</span></p>
    <p className="s3a-app-card-meta"><strong>{titles.get(row.slug)??row.slug}</strong><span className="s3a-badge s3a-badge--mono">{row.batch}</span></p>
    <small>Review: {reviewLabels[row.review_state]??row.review_state}{!isDay&&" · Payment: "+paymentLabel(row.payment_state)} · Access: {hasClassAccess(row)?"Enrolled":"Not granted"}</small>
    {alerts.length>0&&<small className="error">Exceptions: {alerts.join(" · ")}</small>}
   </article>;
  })}</div>
  <nav className="actions" aria-label="Application result pages">{page>1&&<a className="btn secondary" href={link(page-1)}>Previous page</a>}{next&&<a className="btn secondary" href={link(page+1)}>Next page</a>}</nav>
 </>;
}

async function ApplicationDetail({reference,p,list,titles,courses}:{
 reference:string;p:ApplicationParams;list:Record<string,string>;titles:Map<string,string>;courses:Course[];
}) {
 const profile=await getStudentHistory(reference);
 const selected=profile?.rows.find(row=>row.id===reference);
 const back=<a className="textlink" href={adminTarget("applications",list)}>Back to application results</a>;
 if(!profile||!selected)return <>{back}<h2>Application not found</h2></>;
 const [notes,learning,extras,revokedCert,idMap,deletionTarget]=await Promise.all([
  notesFor([selected.id]),
  learningFor([selected.id]),
  getApplicationExtras(selected.id),
  certificateRevokedForApplication(selected.id),
  courseAndBatchIds(courses),
  getStudentDeletionTarget({application:selected.id}),
 ]);
 const record=learning.find(r=>r.application_id===selected.id);
 const present:number[]=record?JSON.parse(record.attendance):[];
 const mode=paymentMode();
 const isDay=!!cDayNumber(selected.slug);
 const enrolled=hasClassAccess(selected);
 const idEntry=idMap.get(selected.slug);
 const courseId=idEntry?.courseId??"";
 const batchId=courseId?formatBatchCode(courseId,selected.batch):selected.batch;
 const wrongMode=!isDay&&selected.payment_state==="unpaid"&&!!selected.order_id&&(!selected.payment_id||!selected.payment_id.startsWith("offline:"))&&selected.payment_order_mode!==mode;
 const awaitingCapture=!isDay&&selected.payment_state==="unpaid"&&selected.review_state!=="declined"&&!!selected.order_id&&(!selected.payment_id||!selected.payment_id.startsWith("offline:"))&&selected.payment_order_mode===mode;
 const refundDue=!isDay&&selected.review_state==="declined"&&(selected.payment_state==="paid"||selected.payment_state==="test_paid");
 const testMismatch=selected.payment_state==="test_paid"&&mode!=="test";
 const learningExceptions=extras.attempts.filter(a=>a.violations>0||a.status==="terminated"||a.status==="expired");
 const openSupport=extras.support.filter(s=>s.status==="open");
 const canToggleAccess=selected.review_state==="accepted"&&(selected.payment_state!=="test_paid"||isPaidState("test_paid"))&&(selected.slug!==CRASH_SLUG||isPaidState(selected.payment_state)||selected.payment_state==="waived");
 const offlineEligible=!isDay&&selected.payment_state==="unpaid"&&selected.review_state!=="declined"&&!selected.payment_id&&paymentAmount(selected)>=100;
 const canIssueCert=enrolled&&record?.result==="passed"&&!record?.certificate_id;

 const accessDisabledReason=selected.review_state!=="accepted"
  ?`Review status is currently ${reviewLabels[selected.review_state]??selected.review_state}. Accept the application in Review status above first.`
  :selected.payment_state==="test_paid"&&!isPaidState("test_paid")
   ?`This application only has a test-mode payment while checkout is in ${mode??"non-test"} mode. Complete a live payment or record a verified offline payment in Finance.`
   :`The full C Programming course requires a verified payment or GL Bajaj fee waiver (current payment status: ${paymentLabel(selected.payment_state)}). Record a verified offline payment below or wait for online checkout.`;

 const offlineDisabledReason=isDay
  ?"Individual C day plans do not collect separate fees. Manage payment on the student's full C Programming application."
  :selected.payment_state!=="unpaid"
   ?`Payment status is already ${paymentLabel(selected.payment_state)}${selected.payment_id?" ("+selected.payment_id+")":""}.`
   :selected.review_state==="declined"
    ?"This application is declined. Update Review status above from Declined before recording an offline payment."
    :selected.payment_id
     ?`A payment reference (${selected.payment_id}) is already recorded.`
     :"Recorded fee is under ₹1. Update the batch fee under Courses & batches → Fees, deadlines & batches.";

 const history=normalizeAppFilters({batch:p.historyBatch,payment:p.historyPayment,review:p.historyReview});
 const studentCourses=[...new Set(profile.rows.map(row=>row.slug))];
 const historyCourse=studentCourses.find(slug=>slug===p.historyCourse)??"";
 const historyFields={historyCourse,historyBatch:history.batch,historyReview:history.review,historyPayment:history.payment};
 const detail={...list,application:selected.id};
 const formState={section:"students",view:"applications",...detail};
 const returnFields={
  filter:list.filter,page:list.page,returnQ:list.q,returnReference:list.reference,returnApplicant:list.applicant,
  returnCollege:list.college,returnBatch:list.batch,returnReview:list.review,returnPayment:list.payment,
  returnApplication:selected.id,returnHistoryCourse:historyCourse,returnHistoryBatch:history.batch,
  returnHistoryReview:history.review,returnHistoryPayment:history.payment,
 };
 const matching=profile.rows.filter(row=>
  (!historyCourse||row.slug===historyCourse)&&(!history.batch||row.batch.toLowerCase()===history.batch)&&
  (!history.payment||row.payment_state===history.payment)&&(!history.review||
   (history.review==="pending"?row.review_state==="submitted"||row.review_state==="under_review":row.review_state===history.review)));
 const hasException=wrongMode||awaitingCapture||refundDue||testMismatch||learningExceptions.length>0||openSupport.length>0||record?.result==="not_passed"||canIssueCert||!!revokedCert;

 return <>
  {back}
  <div className="s3a-section-head">
   <div>
    <span className="s3a-badge s3a-badge--mono">{selected.id}</span>
    <h2>{selected.name}</h2>
    <p>{selected.email} · {selected.college}</p>
   </div>
   <div className="actions">
    <a className="textlink" href={adminUrl("students",{view:"roster",student:selected.id})}>Open student profile</a>
    <a className="textlink" href={adminUrl("finance",{view:"finance-ledger",financeQ:selected.id},"finance-workspace")}>Open in Finance ledger</a>
    {deletionTarget&&deletionTarget.protectedRecords===0
     ?<a className="textlink" href={"/admin/students/delete?application="+encodeURIComponent(selected.id)}>Delete student…</a>
     :<span className="admin-field-hint">Student delete blocked ({deletionTarget?.reasons.join(" · ")||"protected records"})</span>}
   </div>
  </div>

  <section className="panel formpanel s3a-card" aria-labelledby="selected-application-heading">
   <div className="s3a-card-head">
    <h3 id="selected-application-heading">Application {selected.id}</h3>
    <div className="s3a-app-card-chips">
     <span className={selected.review_state==="accepted"?"s3a-badge":selected.review_state==="declined"?"s3a-badge s3a-badge--danger":"s3a-badge s3a-badge--warn"}>{reviewLabels[selected.review_state]??selected.review_state}</span>
     <span className={enrolled?"s3a-badge":"s3a-badge s3a-badge--muted"}>{enrolled?"Enrolled":"Access not granted"}</span>
    </div>
   </div>
   <p>{titles.get(selected.slug)??selected.slug}{courseId&&<> · Course ID: <code>{courseId}</code></>} · Batch ID: <code>{batchId}</code> ({selected.batch}) · Applied {appliedOn(selected.created_at)}</p>

   <dl className="student-profile-facts" aria-label="Unified application status">
    <div><dt>Review status</dt><dd>{reviewLabels[selected.review_state]??selected.review_state}</dd></div>
    <div><dt>Payment status</dt><dd>{paymentLabel(selected.payment_state)} · {priceText(paymentAmount(selected))}{selected.payment_order_mode&&selected.order_id?` (${selected.payment_order_mode} order)`:""}</dd></div>
    <div><dt>Class access</dt><dd>{enrolled?"Granted (Enrolled)":selected.class_access?"Granted in record, blocked by rules":"Not granted"}</dd></div>
    <div><dt>Attendance &amp; result</dt><dd>{present.length}/{daysFromDetails(courses.find(x=>x.slug===selected.slug)?.teachingDetails)} days · Score: {record?.score??"—"} · Result: {record?.result??"pending"}</dd></div>
    <div><dt>Certificate</dt><dd>{record?.certificate_id?<a className="textlink" href={"/certificate?id="+record.certificate_id}>{record.certificate_id}</a>:revokedCert?`Revoked (${revokedCert.certificate_id})`:"Not issued"}</dd></div>
    <div><dt>Support requests</dt><dd>{openSupport.length} open · {extras.support.length} total</dd></div>
    {selected.order_id&&<div><dt>Payment order</dt><dd>{selected.order_id}</dd></div>}
    {selected.payment_id&&<div><dt>Payment reference</dt><dd>{selected.payment_id}</dd></div>}
   </dl>

   {hasException&&<section className="panel formpanel s3a-card s3a-card--danger" aria-labelledby="app-exceptions-heading">
    <div className="s3a-card-head"><h4 id="app-exceptions-heading">Exceptions &amp; resolution</h4><span className="s3a-badge s3a-badge--danger">Action needed</span></div>
    {wrongMode&&<div className="formpanel">
     <p className="error"><strong>Wrong-mode payment order:</strong> Order <code>{selected.order_id}</code> was created in <strong>{selected.payment_order_mode??"unknown"}</strong> mode while checkout is <strong>{mode??"disabled"}</strong>. The student cannot pay until this order is reset.</p>
     <form className="formpanel" method="post" action="/admin/payments/reset">
      <input type="hidden" name="id" value={selected.id}/><input type="hidden" name="financeQ" value={selected.id}/>
      <label>Reset reason (optional)<input name="reason" maxLength={120} placeholder="Wrong payment mode"/></label>
      <small>What this changes: clears <code>order_id</code> and <code>payment_order_mode</code> on this application and logs an audit entry so the student can start a fresh checkout.</small>
      <button className="btn secondary">Reset wrong-mode order</button>
     </form>
    </div>}
    {awaitingCapture&&<div className="formpanel">
     <p><strong>Awaiting online capture:</strong> Checkout order <code>{selected.order_id}</code> is unpaid. Verify the order in Razorpay, record an offline payment below if paid offline, or reset a stuck order.</p>
     <form className="formpanel" method="post" action="/admin/payments/reset">
      <input type="hidden" name="id" value={selected.id}/><input type="hidden" name="financeQ" value={selected.id}/>
      <label>Reset reason (optional)<input name="reason" maxLength={120} placeholder="Stuck unpaid order"/></label>
      <button className="btn secondary">Reset unpaid order</button>
     </form>
    </div>}
    {refundDue&&<p className="error"><strong>Refund review required:</strong> This application was declined after payment (<code>{selected.payment_id??"captured"}</code>). Class access is revoked. Issue the full refund in Razorpay Dashboard; the webhook updates payment status to <strong>Refunded</strong> automatically.</p>}
    {testMismatch&&!refundDue&&<p className="error"><strong>Test payment on live checkout:</strong> Test-mode payments never grant live class access. Issue a refund in Razorpay test mode or collect a live payment.</p>}
    {extras.attempts.length>0&&<div className="formpanel">
     <p><strong>Day test attempts ({extras.attempts.length}):</strong> {learningExceptions.length>0?"Includes flagged, terminated, or expired attempts you can reset below.":"No test exceptions recorded."}</p>
     <ul className="portal-checklist">{extras.attempts.map(attempt=><li key={attempt.day}>
      <strong>Day {attempt.day}: {attempt.correct}/{attempt.total} ({attempt.score_percent}%)</strong>
      <span>Status: {attempt.status} · Proctoring violations: {attempt.violations}</span>
      <form className="formpanel" method="post" action="/forms/admin/control/assessment-reset">
       <input type="hidden" name="slug" value={selected.slug}/><input type="hidden" name="id" value={selected.id}/><input type="hidden" name="day" value={attempt.day}/><Hidden values={returnFields}/>
       <small>What this changes: deletes the Day {attempt.day} attempt and active proctoring session so the student can retake the test.</small>
       <button className="btn secondary">Reset Day {attempt.day} test attempt</button>
      </form>
     </li>)}</ul>
    </div>}
    {record?.result==="not_passed"&&<p><strong>Academic result is Not passed:</strong> Update attendance, score, or result under <em>Application details, notes, payments &amp; attendance</em> below if the student completes remediation.</p>}
    {canIssueCert&&<p><strong>Ready for certificate issue:</strong> Result is Passed and class access is active. Use <em>Issue certificate</em> in <em>Application details, notes, payments &amp; attendance</em> below.</p>}
    {revokedCert&&<p><strong>Previous certificate revoked:</strong> Certificate <code>{revokedCert.certificate_id}</code> was revoked on {whenIst(revokedCert.created_at)}.</p>}
   </section>}

   <section className="formpanel" aria-labelledby="permitted-actions-heading">
    <h4 id="permitted-actions-heading">Permitted actions &amp; status controls</h4>
    <form className="filter-form" action="/forms/admin/review" method="post">
     <input type="hidden" name="id" value={selected.id}/><input type="hidden" name="slug" value={selected.slug}/><Hidden values={returnFields}/>
     <label>Update review status<select name="review" defaultValue={selected.review_state}>{REVIEW_STATES.map(state=><option key={state} value={state}>{reviewLabels[state]}</option>)}</select></label>
     <button className="btn secondary">Update status</button>
    </form>
    <small className="admin-field-hint">What this changes: Accepted enables class access (once payment/waiver rules pass) and notifies the student. Declined revokes class access, notifies the student, and flags paid records for refund.</small>

    {canToggleAccess
     ?<form className="formpanel" action="/forms/admin/class-access" method="post">
      <input type="hidden" name="id" value={selected.id}/><input type="hidden" name="slug" value={selected.slug}/><Hidden values={returnFields}/>
      <input type="hidden" name="grant" value={selected.class_access?"no":"yes"}/>
      <p>Class access: <strong>{selected.class_access?"Granted":"Not granted"}</strong></p>
      <small className="admin-field-hint">{selected.class_access?"What this changes: revoking removes access to timeline, live links, recordings, materials, and tests without changing payment status.":"What this changes: granting unlocks the student's course timeline, live links, recordings, materials, and tests."}</small>
      <button className="btn secondary">{selected.class_access?"Revoke class access":"Grant class access"}</button>
     </form>
     :<div className="formpanel">
      <button type="button" className="btn secondary" disabled>Grant class access</button>
      <small className="admin-field-hint">Why disabled &amp; where to fix: {accessDisabledReason}</small>
     </div>}

    {!offlineEligible&&<div className="formpanel">
     <button type="button" className="btn secondary" disabled>Record verified offline payment</button>
     <small className="admin-field-hint">Why disabled &amp; where to fix: {offlineDisabledReason}</small>
    </div>}

    {!enrolled&&<div className="formpanel">
     <div className="actions">
      <button type="button" className="btn secondary" disabled>Save attendance and result</button>
      <button type="button" className="btn secondary" disabled>Issue certificate</button>
     </div>
     <small className="admin-field-hint">Why disabled &amp; where to fix: Attendance, result, and certificate actions require active class access. Accept the application, verify payment (or fee waiver), and grant class access above first.</small>
    </div>}

    {enrolled&&!record?.certificate_id&&record?.result!=="passed"&&<div className="formpanel">
     <button type="button" className="btn secondary" disabled>Issue certificate</button>
     <small className="admin-field-hint">Why disabled &amp; where to fix: Result is currently <strong>{record?.result??"pending"}</strong> (must be <strong>Passed</strong>). Open <em>Application details, notes, payments &amp; attendance</em> below, set Result to Passed, and save.</small>
    </div>}

    {deletionTarget&&deletionTarget.protectedRecords>0&&<div className="formpanel">
     <button type="button" className="btn secondary" disabled>Deletion unavailable (protected records)</button>
     <small className="admin-field-hint">Why disabled &amp; where to fix: {deletionTarget.reasons.join(" · ")}. Review details on <a className="textlink" href={"/admin/students/delete?application="+encodeURIComponent(selected.id)}>Delete student status</a>.</small>
    </div>}
   </section>

   <ApplicantTools dayCount={daysFromDetails(courses.find(x=>x.slug===selected.slug)?.teachingDetails)} returnFields={returnFields} id={selected.id} slug={selected.slug} notes={notes} record={record} amount={paymentAmount(selected)}
    offline={offlineEligible} answers={selected.form_answers} eligible={enrolled}/>
  </section>

  <section className="panel formpanel" id="application-support-requests" aria-labelledby="app-support-heading">
   <h3 id="app-support-heading">Support requests for {selected.id}</h3>
   {extras.support.length?<ul className="portal-checklist">{extras.support.map(s=><li key={s.id}>
    <strong>{supportTypes[s.type as keyof typeof supportTypes]??s.type} · {s.status}</strong>
    <span>Opened {whenIst(s.created_at)} · Updated {whenIst(s.updated_at)}</span>
    <p>{s.message}</p>
    <form className="formpanel" method="post" action="/forms/admin/control/support">
     <input type="hidden" name="id" value={s.id}/>
     <label>Reply in Student Portal<textarea name="response" minLength={3} maxLength={1000} required defaultValue={s.response}/></label>
     <label>Status<select name="status" defaultValue={s.status}><option value="open">Open</option><option value="resolved">Resolved</option></select></label>
     <small>What this changes: saves the response in the student&apos;s Support tab and updates the request status.</small>
     <button className="btn secondary">Save response</button>
    </form>
   </li>)}</ul>:<p className="mutedbox">No support requests for this application.</p>}
  </section>

  <section className="panel formpanel" id="application-audit-history" aria-labelledby="app-audit-heading">
   <h3 id="app-audit-heading">Application change history</h3>
   {extras.audit.length?<ul className="portal-checklist">{extras.audit.map(entry=><li key={entry.id}>
    <strong>{entry.action}</strong>
    <span>{whenIst(entry.created_at)} · {entry.actor}</span>
    {(entry.previous||entry.next)&&<small>{entry.previous?"From: "+entry.previous+" ":""}{entry.next?"To: "+entry.next:""}</small>}
   </li>)}</ul>:<p className="mutedbox">No admin changes recorded for this application yet.</p>}
  </section>

  <section className="formpanel" id="student-application-history" aria-labelledby="student-application-history-heading">
   <h3 id="student-application-history-heading">Student application history</h3>
   <p>{matching.length} of {profile.rows.length} applications under this email</p>
   <form className="filter-form admin-filters" aria-label="Filter this student's application history" action="/admin#student-application-history" method="get">
    <Hidden values={formState}/>
    <label>Course<select name="historyCourse" defaultValue={historyCourse}><option value="">All courses</option>{studentCourses.map(slug=><option key={slug} value={slug}>{titles.get(slug)??slug}</option>)}</select></label>
    <label>Batch ID<input name="historyBatch" maxLength={30} defaultValue={history.batch}/></label>
    <StatusFilters review={history.review} payment={history.payment} history/>
    <div className="actions"><button className="btn secondary">Filter history</button><a className="textlink" href={adminUrl("students",formState,"student-application-history")}>Clear history filters</a></div>
   </form>
   {matching.length?<div className="student-table-wrap" role="region" aria-label="Application history" tabIndex={0}><table className="student-table student-history-table">
    <thead><tr><th scope="col">Application number</th><th scope="col">Course and batch</th><th scope="col">Review status</th><th scope="col">Payment</th><th scope="col">Access</th><th scope="col">Applied on</th></tr></thead>
    <tbody>{matching.map(row=><tr key={row.id}>
     <th scope="row">{row.id===selected.id?<span aria-current="true">{row.id} · Open</span>:<a className="textlink" href={adminTarget("applications",{...detail,...historyFields,application:row.id})}>{row.id}</a>}</th>
     <td>{titles.get(row.slug)??row.slug}<small>{row.batch}</small></td><td>{reviewLabels[row.review_state]??row.review_state}</td>
     <td>{paymentLabel(row.payment_state)}</td><td>{hasClassAccess(row)?"Enrolled":"Not granted"}</td><td>{appliedOn(row.created_at)}</td>
    </tr>)}</tbody>
   </table></div>:<p className="mutedbox">No applications match these history filters.</p>}
  </section>
 </>;
}

function Hidden({values}:{values:Record<string,string>}) {
 return Object.entries(values).map(([name,value])=><input key={name} type="hidden" name={name} value={value}/>);
}
