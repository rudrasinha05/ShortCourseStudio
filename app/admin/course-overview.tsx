import {Badge} from "@/app/ui";
import {CourseBulkTools} from "./course-bulk-tools";
import {adminUrl} from "@/lib/admin-navigation";
import {cDayNumber} from "@/lib/courses";
import {getCourses,intakeStatus} from "@/lib/enrollment";

type Course=Awaited<ReturnType<typeof getCourses>>[number];
const visibilityText:Record<string,string>={published:"Published · listed",draft:"Draft · hidden",archived:"Archived · hidden"};
const go=(view:string,slug:string)=>adminUrl("courses",{view,course:slug});

/** Quick facts about the selected course, shown at the top of every Courses & batches tab. */
export function CourseStrip({c}:{c:Course}){
 const dayPlan=!!cDayNumber(c.slug);
 return <section className="panel admin-course-strip" aria-label={"Summary of "+c.title}>
  <div className="admin-course-strip-head"><div><p className="admin-kicker">Selected course</p><h3>{c.title}</h3></div>{!dayPlan&&<Badge status={intakeStatus(c)}/>}</div>
  <dl className="admin-course-facts">
   <div><dt>Catalogue</dt><dd><span className={"admin-pill "+c.visibility}>{visibilityText[c.visibility]??c.visibility}</span></dd></div>
   <div><dt>Active batch</dt><dd>{c.batch}</dd></div>
   <div><dt>Batch starts</dt><dd>{c.schedule||"Not set"}</dd></div>
   <div><dt>Delivery</dt><dd>{c.mode||"Not set"}</dd></div>
  </dl>
  {!dayPlan&&<p className="admin-course-links"><a className="textlink" href={"/courses/"+c.slug}>View public page</a><a className="textlink" href={adminUrl("students",{view:"applications",course:c.slug,filter:c.slug})}>Review applicants</a></p>}
 </section>;
}

/** Every real course in one table, with its state and a shortcut into each tab. */
export function CourseOverview({courses,deleted=[],title="All courses at a glance"}:{courses:Course[];deleted?:Course[];title?:string}){
 const list=courses.filter(c=>!cDayNumber(c.slug));
 const count=(v:string)=>list.filter(c=>c.visibility===v).length;
 const open=list.filter(c=>c.visibility==="published"&&intakeStatus(c)==="open").length;
 return <section className="panel admin-course-overview" aria-labelledby="course-overview-title">
  <div className="admin-panel-line"><h3 id="course-overview-title">{title}</h3><span>{list.length} courses</span></div>
  <ul className="admin-course-counts" aria-label="Course counts">
   <li><strong>{count("published")}</strong><span>Published</span></li>
   <li><strong>{open}</strong><span>Taking applications</span></li>
   <li><strong>{count("draft")}</strong><span>Drafts</span></li>
   <li><strong>{count("archived")}</strong><span>Archived</span></li>
  </ul>
  {list.length?<><CourseBulkTools/><div className="student-table-wrap" role="region" aria-label="All courses" tabIndex={0}><table className="student-table"><thead><tr><th scope="col" className="bulk-cell"><input type="checkbox" data-bulk-all="courses" aria-label="Select all courses"/></th><th scope="col">Course</th><th scope="col">Catalogue</th><th scope="col">Applications</th><th scope="col">Batch</th><th scope="col">Starts</th><th scope="col">Edit</th></tr></thead><tbody>
   {list.map(c=><tr key={c.slug}><td className="bulk-cell"><input type="checkbox" data-bulk-row="courses" data-slug={c.slug} data-fields={JSON.stringify([c.title,c.slug,visibilityText[c.visibility]??c.visibility,intakeStatus(c),c.batch,c.schedule||""])} aria-label={"Select "+c.title}/></td><th scope="row">{c.title}</th><td><span className={"admin-pill "+c.visibility}>{visibilityText[c.visibility]??c.visibility}</span></td><td><Badge status={intakeStatus(c)}/></td><td>{c.batch}</td><td>{c.schedule||"—"}</td>
    <td className="admin-row-links"><a className="textlink" href={go("catalogue",c.slug)}>Visibility</a><a className="textlink" href={go("admissions",c.slug)}>Applications</a><a className="textlink" href={go("batch",c.slug)}>Fees</a><a className="textlink" href={go("syllabus",c.slug)}>Syllabus</a></td></tr>)}
  </tbody></table></div></>:<p className="mutedbox">No courses yet. Create a draft below.</p>}
  {deleted.length>0&&<details className="admin-deleted-courses"><summary>Deleted courses ({deleted.length})</summary>
   <p className="admin-field-hint">Deleted courses are hidden everywhere and cannot take applications. Restore one to bring it back as a draft.</p>
   <ul>{deleted.filter(c=>!cDayNumber(c.slug)).map(c=><li key={c.slug}><span><strong>{c.title}</strong> <small>{c.slug}</small></span><form method="post" action="/admin/courses/bulk"><input type="hidden" name="action" value="restore"/><input type="hidden" name="slug" value={c.slug}/><button className="btn secondary">Restore as draft</button></form></li>)}</ul>
  </details>}
 </section>;
}
