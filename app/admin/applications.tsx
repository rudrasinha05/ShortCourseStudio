import {ApplicantTools} from "./control-center";
import {learningFor, notesFor, priceText} from "@/lib/admin-controls";
import {adminTarget, adminUrl} from "@/lib/admin-navigation";
import {getStudentHistory} from "@/lib/admin-students";
import {hasClassAccess} from "@/lib/class-sessions";
import {cDayNumber, CRASH_SLUG} from "@/lib/courses";
import {getCourses, isPaidState, paymentAmount} from "@/lib/enrollment";
import {listApplications, normalizeAppFilters, paymentLabels, REVIEW_STATES, reviewLabels, type AppFilters} from "@/lib/form-workflows";

type Course = Awaited<ReturnType<typeof getCourses>>[number];
export type ApplicationParams = AppFilters & {
 filter?: string; page?: string; application?: string;
 historyCourse?: string; historyBatch?: string; historyReview?: string; historyPayment?: string;
};
const paymentLabel = (state:string) => Object.hasOwn(paymentLabels,state) ? paymentLabels[state as keyof typeof paymentLabels] : state;
const date = new Intl.DateTimeFormat("en-IN", {day:"numeric", month:"short", year:"numeric", timeZone:"Asia/Kolkata"});
const appliedOn = (value:string) => Number.isFinite(Date.parse(value)) ? date.format(new Date(value)) : "Not recorded";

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
 const list={filter,page:page>1?String(page):"",...filters};
 const titles=new Map(courses.map(course=>[course.slug,course.title]));
 return <section id="applications" className="panel formpanel records">
  {p.application ? <ApplicationDetail reference={p.application} p={p} list={list} titles={titles}/> :
   <><h2>Student applications</h2>
   <form className="filter-form admin-filters" aria-label="Filter student applications" action="/admin#applications" method="get">
    <input type="hidden" name="section" value="students"/><input type="hidden" name="view" value="applications"/>
    <label>Application number<input name="reference" maxLength={30} defaultValue={filters.reference} placeholder="SCS-…"/></label>
    <label>Student name or email<input name="applicant" maxLength={160} defaultValue={filters.applicant}/></label>
    <label>Course<select name="filter" defaultValue={filter}><option value="">All courses</option>{courses.map(course=><option key={course.slug} value={course.slug}>{cDayNumber(course.slug)?"C · Day "+cDayNumber(course.slug)+" · ":""}{course.title}</option>)}</select></label>
    <label>Batch ID<input name="batch" maxLength={30} defaultValue={filters.batch}/></label>
    <label>College name<input name="college" maxLength={140} defaultValue={filters.college}/></label>
    <StatusFilters review={filters.review} payment={filters.payment}/>
    {filters.q&&<label>General search<input name="q" maxLength={120} defaultValue={filters.q}/></label>}
    <div className="actions"><button className="btn primary">Apply filters</button><a className="textlink" href={adminTarget("applications")}>Clear filters</a></div>
   </form>
   <ApplicationResults filter={filter} page={page} filters={filters} list={list} titles={titles}/></>}
 </section>;
}

async function ApplicationResults({filter,page,filters,list,titles}:{
 filter:string;page:number;filters:AppFilters;list:Record<string,string>;titles:Map<string,string>;
}) {
 const {rows,next}=await listApplications(filter,page,filters);
 const link=(target:number)=>adminTarget("applications",{...list,page:target>1?String(target):""});
 return <>
  <p>{rows.length?rows.length+" records on page "+page:"No applications match these filters."}</p>
  {rows.length>0&&<div className="actions"><a className="btn secondary" href={"/forms/admin/export?"+new URLSearchParams(list)}>Download page as CSV</a></div>}
  <div className="application-list">{rows.map(row=><article className="app-record" key={row.id}>
   <a className="textlink" href={adminTarget("applications",{...list,application:row.id})}>{row.id} · {row.name}</a>
   <p>{row.email} · {row.college}</p><p>{titles.get(row.slug)??row.slug} · {row.batch}</p>
   <small>{reviewLabels[row.review_state]??row.review_state}{!cDayNumber(row.slug)&&" · "+paymentLabel(row.payment_state)}</small>
  </article>)}</div>
  <nav className="actions" aria-label="Application result pages">{page>1&&<a className="btn secondary" href={link(page-1)}>Previous page</a>}{next&&<a className="btn secondary" href={link(page+1)}>Next page</a>}</nav>
 </>;
}

async function ApplicationDetail({reference,p,list,titles}:{
 reference:string;p:ApplicationParams;list:Record<string,string>;titles:Map<string,string>;
}) {
 const profile=await getStudentHistory(reference);
 const selected=profile?.rows.find(row=>row.id===reference);
 const back=<a className="textlink" href={adminTarget("applications",list)}>Back to application results</a>;
 if(!profile||!selected)return <>{back}<h2>Application not found</h2></>;
 const [notes,learning]=await Promise.all([notesFor([selected.id]),learningFor([selected.id])]);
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
 return <>
  {back}
  <h2>{selected.name}</h2>
  <p>{selected.email} · {selected.college}</p>
  <div className="actions"><a className="textlink" href={adminUrl("students",{view:"roster",student:selected.id})}>Open student profile</a></div>
  <section className="panel formpanel" aria-labelledby="selected-application-heading">
   <h3 id="selected-application-heading">Application {selected.id}</h3>
   <p>{titles.get(selected.slug)??selected.slug} · Batch {selected.batch} · {appliedOn(selected.created_at)}</p>
   <dl className="student-profile-facts">
    <div><dt>Review status</dt><dd>{reviewLabels[selected.review_state]??selected.review_state}</dd></div>
    <div><dt>Payment status</dt><dd>{paymentLabel(selected.payment_state)}</dd></div>
    <div><dt>Fee</dt><dd>{priceText(paymentAmount(selected))}</dd></div>
    {selected.order_id&&<div><dt>Payment order</dt><dd>{selected.order_id}</dd></div>}
    {selected.payment_id&&<div><dt>Payment reference</dt><dd>{selected.payment_id}</dd></div>}
   </dl>
   <form className="filter-form" action="/forms/admin/review" method="post">
    <input type="hidden" name="id" value={selected.id}/><input type="hidden" name="slug" value={selected.slug}/><Hidden values={returnFields}/>
    <label>Update review status<select name="review" defaultValue={selected.review_state}>{REVIEW_STATES.map(state=><option key={state} value={state}>{reviewLabels[state]}</option>)}</select></label>
    <button className="btn secondary">Update status</button>
   </form>
   {selected.review_state==="accepted"&&(selected.payment_state!=="test_paid"||isPaidState("test_paid"))&&(selected.slug!==CRASH_SLUG||isPaidState(selected.payment_state)||selected.payment_state==="waived")&&<form className="formpanel" action="/forms/admin/class-access" method="post">
    <input type="hidden" name="id" value={selected.id}/><input type="hidden" name="slug" value={selected.slug}/><Hidden values={returnFields}/>
    <input type="hidden" name="grant" value={selected.class_access?"no":"yes"}/><p>Class access: {selected.class_access?"Granted":"Not granted"}</p>
    <button className="btn secondary">{selected.class_access?"Revoke class access":"Grant class access"}</button>
   </form>}
   <ApplicantTools returnFields={returnFields} id={selected.id} slug={selected.slug} notes={notes} record={learning.find(record=>record.application_id===selected.id)} amount={paymentAmount(selected)}
    offline={selected.payment_state==="unpaid"&&selected.review_state!=="declined"&&!cDayNumber(selected.slug)} answers={selected.form_answers}
    eligible={hasClassAccess(selected)}/>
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
    <thead><tr><th scope="col">Application number</th><th scope="col">Course and batch</th><th scope="col">Review status</th><th scope="col">Payment</th><th scope="col">Applied on</th></tr></thead>
    <tbody>{matching.map(row=><tr key={row.id}>
     <th scope="row">{row.id===selected.id?<span aria-current="true">{row.id} · Open</span>:<a className="textlink" href={adminTarget("applications",{...detail,...historyFields,application:row.id})}>{row.id}</a>}</th>
     <td>{titles.get(row.slug)??row.slug}<small>{row.batch}</small></td><td>{reviewLabels[row.review_state]??row.review_state}</td>
     <td>{paymentLabel(row.payment_state)}</td><td>{appliedOn(row.created_at)}</td>
    </tr>)}</tbody>
   </table></div>:<p className="mutedbox">No applications match these history filters.</p>}
  </section>
 </>;
}

function Hidden({values}:{values:Record<string,string>}) {
 return Object.entries(values).map(([name,value])=><input key={name} type="hidden" name={name} value={value}/>);
}
