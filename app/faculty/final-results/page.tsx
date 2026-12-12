import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {facultyDesk} from "@/lib/faculty-missing";
import {finalRows} from "@/lib/scenarios-staff";
import {FacultyShell} from "../faculty-missing-shell";
export const dynamic="force-dynamic";
export const metadata={title:"Final results",robots:{index:false,follow:false}};

export default async function Page({searchParams}:{searchParams:Promise<{notice?:string}>}){
 const [h,p]=await Promise.all([headers(),searchParams]),desk=await facultyDesk(h);
 if(!desk)redirect("/faculty/login");
 if(!await flagEnabled(db(),"final_result_link"))notFound();
 const rows=await finalRows(desk);
 return <FacultyShell title="Final assessment results" subtitle="The final assessment runs on an outside platform such as CodeChef. Enter each student's score and result link here. This does not change pass or fail, which staff record separately." badge={`${rows.filter(r=>r.score_percent!==null||r.result_url).length} of ${rows.length} entered`} active="/faculty/final-results" notice={typeof p.notice==="string"?p.notice:undefined}>
  {!rows.length&&<div className="k-fs-card"><p style={{margin:0}}>No enrolled students in your batches yet.</p></div>}
  {rows.map(r=><section key={r.application_id} className="k-fs-card ax-stack" aria-label={r.name}>
   <div className="k-fs-record-top"><div className="k-fs-record-title"><strong>{r.name}</strong><span className="k-fs-record-meta">{r.slug} · {r.batch} · {r.application_id}</span></div><span className={r.score_percent!==null||r.result_url?"k-fs-chip":"k-fs-chip neutral"}>{r.score_percent!==null?r.score_percent+"%":r.result_url?"Link saved":"Not entered"}</span></div>
   <form method="post" action="/faculty/final-results/act" className="ax-form">
    <input type="hidden" name="application" value={r.application_id}/>
    <label>Score (0 to 100)<input name="score" inputMode="numeric" pattern="\d{1,3}" maxLength={3} defaultValue={r.score_percent??""}/></label>
    <label>Result link (https)<input name="url" type="url" maxLength={1500} defaultValue={r.result_url} placeholder="https://"/></label>
    <label>Note<input name="note" maxLength={300} defaultValue={r.note}/></label>
    <button className="btn secondary" type="submit">Save result</button>
   </form>
  </section>)}
 </FacultyShell>;
}
