import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {flaggedAttempts,listFlagReviews} from "@/lib/academic-extensions";
import {facultyDesk} from "@/lib/faculty-missing";
import {FacultyShell} from "../faculty-missing-shell";
export const dynamic="force-dynamic";
export const metadata={title:"Proctoring flags",robots:{index:false,follow:false}};

export default async function Page({searchParams}:{searchParams:Promise<{notice?:string}>}){
 const [h,p]=await Promise.all([headers(),searchParams]),desk=await facultyDesk(h);
 if(!desk)redirect("/faculty/login");
 if(!await flagEnabled(db(),"proctoring_review"))notFound();
 const [reviews,flagged]=await Promise.all([listFlagReviews(desk),flaggedAttempts(desk)]);
 return <FacultyShell title="Proctoring flags" notice={typeof p.notice==="string"?p.notice:undefined}>
  <section className="ax-card" aria-labelledby="fl-h"><h2 id="fl-h">Reviews waiting</h2>
   {!reviews.length&&<p>No reviews waiting.</p>}
   {reviews.map(r=><div key={r.id} className="ax-item"><p><strong>{r.name}</strong> · {r.slug} · {r.batch} · Day {r.day} · {r.status==="replied"?"Student replied":"Waiting for the student"}</p>
    <p>{r.flag_summary}</p>{r.student_reply&&<p>Student reply: {r.student_reply}</p>}
    <form method="post" action="/faculty/flags/act" className="ax-form"><input type="hidden" name="intent" value="flag-decide"/><input type="hidden" name="id" value={r.id}/>
     <label>Your note<textarea name="note" required minLength={3} maxLength={1000}/></label>
     <div className="ax-inline"><button name="decision" value="cleared" className="btn primary">Clear flag</button><button name="decision" value="upheld" className="btn secondary">Uphold flag</button></div></form></div>)}
  </section>
  <section className="ax-card" aria-labelledby="fa-h"><h2 id="fa-h">Flagged attempts</h2>
   {!flagged.length&&<p>No flagged attempts in your batches.</p>}
   {flagged.map(a=><div key={a.application_id+a.day} className="ax-item"><p><strong>{a.name}</strong> · {a.slug} · {a.batch} · Day {a.day} · {a.violations} warning{a.violations===1?"":"s"}{a.status==="terminated"?" · test ended by the system":""}</p>
    <form method="post" action="/faculty/flags/act" className="ax-form"><input type="hidden" name="intent" value="flag-open"/><input type="hidden" name="application" value={a.application_id}/><input type="hidden" name="day" value={a.day}/>
     <button className="btn secondary">Ask the student to explain</button></form></div>)}
  </section>
 </FacultyShell>;
}
