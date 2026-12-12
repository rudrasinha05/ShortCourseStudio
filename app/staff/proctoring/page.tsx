import "@/app/swarm4-ops.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {portalLoginPath} from "@/app/site-auth";
import {Frame} from "@/app/ui";
import {PortalAccessDenied,PortalAccount,PortalNotice} from "@/app/portal-ui";
import {deskFor,flaggedAttempts,listFlagReviews} from "@/lib/academic-extensions";
import {db,getCourses,isAdminIdentity} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {portalRoleHeader} from "@/lib/portal-session";
import {requestIdentity} from "@/lib/portals";

export const dynamic="force-dynamic";
export const metadata={title:"Proctoring queue",robots:{index:false,follow:false},referrer:"same-origin" as const};

const notices:Record<string,string>={
 saved:"Proctoring action saved.",
 already:"Nothing changed. That review was already updated.",
 invalid:"Check the note (at least 3 characters) and try again.",
 denied:"You do not have permission to act on that test.",
};

export default async function StaffProctoringPage({searchParams}:{searchParams:Promise<{notice?:string}>}){
 if(!await flagEnabled(db(),"proctoring_review"))notFound();
 const h=await headers(),user=requestIdentity(h);
 if(!user)redirect(portalLoginPath("/staff/proctoring"));
 const desk=(await deskFor(h,"admin"))??(await deskFor(h,"staff"))??(h.get(portalRoleHeader)==="staff"&&isAdminIdentity(h)?{kind:"admin" as const,actor:h.get("oai-authenticated-user-email")?.toLowerCase()||"admin",wide:true}:null);
 if(!desk){
  return <PortalAccessDenied role="Staff" path="/staff/proctoring" email={user.email}>
   <p>The proctoring queue is restricted to academic staff and administrators.</p>
  </PortalAccessDenied>;
 }
 const [p,reviews,flagged,courses]=await Promise.all([searchParams,listFlagReviews(desk),flaggedAttempts(desk),getCourses()]);
 const courseMap=new Map(courses.map(c=>[c.slug,c.title]));
 const waiting=reviews.length+flagged.length;
 const msg=p.notice&&Object.hasOwn(notices,p.notice)?notices[p.notice]:undefined;

 return <Frame portalHeader={{role:desk.kind==="admin"?"Admin":"Staff",path:"/staff/proctoring",signedIn:true}}>
  <section className="wrap portal s4-wrap">
   <a className="textlink" href={desk.kind==="admin"?"/admin":"/staff"}>{desk.kind==="admin"?"Back to Admin":"Back to Staff"}</a>
   <header className="s4-head">
    <div>
     <h1>Proctoring flags</h1>
     <p className="s4-sub">{waiting} waiting</p>
    </div>
    <PortalAccount email={user.email} path="/staff/proctoring"/>
   </header>
   <PortalNotice message={msg} ok={p.notice==="saved"}/>

   <section className="panel formpanel" aria-labelledby="proc-open-h">
    <h2 id="proc-open-h">Active reviews</h2>
    {reviews.length?<div className="student-table-wrap" role="region" aria-label="Active proctoring reviews" tabIndex={0}>
     <table className="student-table">
      <thead><tr><th scope="col">Student</th><th scope="col">Test</th><th scope="col">Flag</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead>
      <tbody>{reviews.map(r=><tr key={r.id}>
       <td><strong>{r.name??r.application_id}</strong><br/><small>{courseMap.get(r.slug)??r.slug} · {r.batch}</small></td>
       <td>Day {r.day}</td>
       <td>{r.flag_summary}{r.student_reply&&<><br/><small>Student reply: {r.student_reply}</small></>}</td>
       <td><span className={r.status==="replied"?"s4-chip s4-chip-warn":"s4-chip s4-chip-muted"}>{r.status==="replied"?"Student replied":"Waiting for reply"}</span></td>
       <td>
        <form method="post" action="/staff/proctoring/act" className="formpanel">
         <input type="hidden" name="intent" value="flag-decide"/>
         <input type="hidden" name="id" value={r.id}/>
         <label>Reviewer note<input name="note" required minLength={3} maxLength={500} placeholder="Evidence / decision note"/></label>
         <div className="s4-inline-actions">
          <button type="submit" name="decision" value="cleared" className="btn secondary">Clear flag</button>
          <button type="submit" name="decision" value="upheld" className="btn primary">Uphold flag</button>
         </div>
        </form>
       </td>
      </tr>)}</tbody>
     </table>
    </div>:<p className="mutedbox">No active proctoring reviews waiting.</p>}
   </section>

   <section className="panel formpanel" aria-labelledby="proc-flagged-h">
    <h2 id="proc-flagged-h">Flagged tests awaiting review</h2>
    {flagged.length?<div className="student-table-wrap" role="region" aria-label="Flagged tests without review" tabIndex={0}>
     <table className="student-table">
      <thead><tr><th scope="col">Student</th><th scope="col">Test</th><th scope="col">Flag</th><th scope="col">Action</th></tr></thead>
      <tbody>{flagged.map(t=><tr key={t.application_id+":"+t.day}>
       <td><strong>{t.name}</strong><br/><small>{courseMap.get(t.slug)??t.slug} · {t.batch}</small></td>
       <td>Day {t.day}</td>
       <td>{t.violations} {t.violations===1?"warning":"warnings"}{t.status!=="submitted"?` · ${t.status}`:""}</td>
       <td>
        <form method="post" action="/staff/proctoring/act">
         <input type="hidden" name="intent" value="flag-open"/>
         <input type="hidden" name="application" value={t.application_id}/>
         <input type="hidden" name="day" value={String(t.day)}/>
         <button type="submit" className="btn secondary">Open review</button>
        </form>
       </td>
      </tr>)}</tbody>
     </table>
    </div>:<p className="mutedbox">No newly flagged test attempts.</p>}
   </section>

   <div className="panel">
    <p className="s4-sub" style={{margin:0}}>Faculty or an admin makes the final call. Staff collect the evidence.</p>
   </div>
  </section>
 </Frame>;
}
