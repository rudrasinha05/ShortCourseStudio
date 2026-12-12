import "./s3-admin.css";
import {Badge} from "@/app/ui";
import {CourseBulkTools} from "./course-bulk-tools";
import {adminUrl} from "@/lib/admin-navigation";
import {cDayNumber} from "@/lib/courses";
import {getCourses,intakeStatus} from "@/lib/enrollment";
import {courseAndBatchIds} from "@/lib/ids";

type Course=Awaited<ReturnType<typeof getCourses>>[number];
type IdMap=Map<string,{courseId:string;batchId:string}>;
const visibilityText:Record<string,string>={published:"Published · listed",draft:"Draft · hidden",archived:"Archived · hidden"};
const go=(view:string,slug:string)=>adminUrl("courses",{view,course:slug});

/** Quick facts about the selected course, shown at the top of every Courses & batches tab. */
export async function CourseStrip({c,ids}:{c:Course;ids?:IdMap}){
 const dayPlan=!!cDayNumber(c.slug);
 const id=ids?.get(c.slug)??(await courseAndBatchIds([c])).get(c.slug)!;
 return <section className="panel admin-course-strip" aria-label={"Summary of "+c.title}>
  <div className="admin-course-strip-head"><div><p className="admin-kicker">Selected course</p><h3>{c.title}</h3></div>{!dayPlan&&<Badge status={intakeStatus(c)}/>}</div>
  <dl className="admin-course-facts">
   <div><dt>Course ID</dt><dd><code>{id.courseId}</code></dd></div>
   <div><dt>Batch ID</dt><dd><code>{id.batchId}</code>{c.batch!==id.batchId.toLowerCase()&&<small> ({c.batch})</small>}</dd></div>
   <div><dt>Catalogue</dt><dd><span className={"admin-pill "+c.visibility}>{visibilityText[c.visibility]??c.visibility}</span></dd></div>
   <div><dt>Batch starts &amp; delivery</dt><dd>{c.schedule||"Not set"}{c.mode?" · "+c.mode:""}</dd></div>
  </dl>
  {!dayPlan&&<p className="admin-course-links"><a className="textlink" href={"/courses/"+c.slug}>View public page</a><a className="textlink" href={adminUrl("students",{view:"applications",course:c.slug,filter:c.slug})}>Review applicants</a></p>}
 </section>;
}

/** Every real course in one table, with its state and a shortcut into each tab. */
export async function CourseOverview({courses,deleted=[],title="All courses at a glance",ids}:{courses:Course[];deleted?:Course[];title?:string;ids?:IdMap}){
 const list=courses.filter(c=>!cDayNumber(c.slug));
 const resolved=ids??await courseAndBatchIds([...list,...deleted.filter(c=>!cDayNumber(c.slug))]);
 const count=(v:string)=>list.filter(c=>c.visibility===v).length;
 const open=list.filter(c=>c.visibility==="published"&&intakeStatus(c)==="open").length;
 return <section className="panel admin-course-overview s3a-card" aria-labelledby="course-overview-title">
  <div className="admin-panel-line s3a-card-head"><h3 id="course-overview-title">{title}</h3><span className="s3a-badge s3a-badge--muted">{list.length} courses</span></div>
  <ul className="admin-course-counts" aria-label="Course counts">
   <li><strong>{count("published")}</strong><span>Published</span></li>
   <li><strong>{open}</strong><span>Taking applications</span></li>
   <li><strong>{count("draft")}</strong><span>Drafts</span></li>
   <li><strong>{count("archived")}</strong><span>Archived</span></li>
  </ul>
  {list.length?<><CourseBulkTools/><div className="student-table-wrap" role="region" aria-label="All courses" tabIndex={0}><table className="student-table"><thead><tr><th scope="col" className="bulk-cell"><input type="checkbox" data-bulk-all="courses" aria-label="Select all courses"/></th><th scope="col">Course</th><th scope="col">Catalogue</th><th scope="col">Applications</th><th scope="col">Batch ID</th><th scope="col">Starts</th><th scope="col">Edit</th></tr></thead><tbody>
   {list.map(c=>{const id=resolved.get(c.slug)??{courseId:"",batchId:c.batch};return <tr key={c.slug}><td className="bulk-cell"><input type="checkbox" data-bulk-row="courses" data-slug={c.slug} data-title={c.title} data-course-id={id.courseId} data-fields={JSON.stringify([c.title,id.courseId,c.slug,visibilityText[c.visibility]??c.visibility,intakeStatus(c),id.batchId,c.batch,c.schedule||""])} aria-label={"Select "+c.title}/></td><th scope="row">{c.title}<small>Course ID: <code>{id.courseId}</code></small></th><td><span className={"admin-pill "+c.visibility}>{visibilityText[c.visibility]??c.visibility}</span></td><td><Badge status={intakeStatus(c)}/></td><td><code>{id.batchId}</code>{c.batch!==id.batchId.toLowerCase()&&<small>{c.batch}</small>}</td><td>{c.schedule||"—"}</td>
    <td className="admin-row-links"><a className="textlink" href={go("catalogue",c.slug)}>Visibility</a><a className="textlink" href={go("admissions",c.slug)}>Applications</a><a className="textlink" href={go("batch",c.slug)}>Launch / fees</a><a className="textlink" href={go("syllabus",c.slug)}>Syllabus</a></td></tr>;})}
  </tbody></table></div></>:<p className="mutedbox">No courses yet. Create a draft below.</p>}
  {deleted.length>0&&<details className="admin-deleted-courses"><summary>Deleted courses ({deleted.length})</summary>
   <p className="admin-field-hint">Deleted courses are hidden everywhere and cannot take applications. Restore one to bring it back as a draft.</p>
   <ul>{deleted.filter(c=>!cDayNumber(c.slug)).map(c=>{const id=resolved.get(c.slug);return <li key={c.slug}><span><strong>{c.title}</strong> <small>Course ID: <code>{id?.courseId??""}</code> · {c.slug}</small></span><form method="post" action="/admin/courses/bulk"><input type="hidden" name="action" value="restore"/><input type="hidden" name="slug" value={c.slug}/><button className="btn secondary" aria-label={"Restore "+c.title+" as draft"}>Restore as draft</button></form></li>;})}</ul>
  </details>}
 </section>;
}
