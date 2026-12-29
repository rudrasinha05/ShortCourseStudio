import {env} from "cloudflare:workers";
import {canOpenApplications,getApproval,programmeLockReasons,stageIndex,stageLabels,stages} from "@/lib/course-approval";
import {DEFAULT_PROGRAM,type Program} from "@/lib/programs";

async function activeFaculty(){
 try{return (await (env as Cloudflare.Env).DB!.prepare("SELECT id,name FROM faculty_profiles WHERE active=1 ORDER BY name").all<{id:string;name:string}>()).results;}catch{return [];}
}
/** Programme + approval workflow for one course. Hidden controls are not security: every action is re-checked on the server. */
export async function CourseApprovalPanel({slug,title,program,programs,owner}:{slug:string;title:string;program:string;programs:Program[];owner:boolean}){
 const independent=program!==DEFAULT_PROGRAM;
 const [approval,gate,lock,faculty]=await Promise.all([independent?getApproval(slug):null,independent?canOpenApplications(slug):null,programmeLockReasons(slug),independent?activeFaculty():[]]);
 const name=programs.find(p=>p.slug===program)?.name??program;
 const current=approval?approval.stage:"created";
 const next=approval?stages[stageIndex(approval.stage)+1]:undefined;
 return <>
  <form action="/forms/admin/control/course-program" method="post" className="panel formpanel">
   <input type="hidden" name="slug" value={slug}/>
   <p><strong>Programme:</strong> {name} <code>{program}</code></p>
   <label>Change programme for {title}<select name="program" defaultValue={program} disabled={!owner||lock.length>0}>{programs.map(p=><option key={p.slug} value={p.slug}>{p.name}</option>)}</select></label>
   <p>{!owner?"Only the owner can change a course's programme.":lock.length?"The programme is locked because the course has "+lock.join(", ")+".":"The programme decides which rules, approval steps and fees apply. It cannot be changed once the course has applications, payments, certificates or a running batch."}</p>
   {owner&&!lock.length&&<button className="btn primary">Save programme</button>}
  </form>
  {independent&&<section className="panel formpanel" id="course-approval">
   <h3>Approval</h3>
   {!approval?<>
    <p>No approval record yet. Applications stay closed until the course is approved.</p>
    {owner&&<form action="/admin/course-approval" method="post"><input type="hidden" name="slug" value={slug}/><input type="hidden" name="op" value="start"/><button className="btn primary">Start approval</button></form>}
   </>:<>
    <p><strong>Stage:</strong> {stageLabels[current]} · <strong>Origin:</strong> {approval.origin==="expert"?"Instructor-initiated":"Created by Short Course Studio"}</p>
    <p><strong>Instructor:</strong> {faculty.find(f=>f.id===approval.facultyId)?.name??(approval.facultyId?"(inactive or unknown)":"Not set")} · <strong>Approved fee:</strong> {approval.approvedFee?"₹"+approval.approvedFee:"Not set"}</p>
    {approval.note&&<p><strong>Note:</strong> {approval.note}</p>}
    <p role="status">{gate?.ok?"Applications can open for this course.":"Applications cannot open yet: "+gate?.reason}</p>
    <form action="/admin/course-approval" method="post" className="formpanel">
     <input type="hidden" name="slug" value={slug}/>
     {next==="instructor_identified"&&<label>Instructor<select name="faculty" defaultValue={approval.facultyId} required><option value="">Choose instructor</option>{faculty.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>}
     {next==="terms_approved"&&<label>Approved fee (₹, whole rupees)<input name="fee" type="number" min="1" max="1000000" step="1" defaultValue={approval.approvedFee??""} required/></label>}
     <label>Note or reason<input name="note" maxLength={500}/></label>
     {next&&<button className="btn primary" name="op" value="advance">Advance to: {stageLabels[next]}</button>}
     {stageIndex(approval.stage)>1&&<button className="btn" name="op" value="back">Go back one step (reason required)</button>}
    </form>
   </>}
  </section>}
 </>;
}
