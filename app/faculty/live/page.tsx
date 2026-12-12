import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {facultyDesk,liveClassRows,liveNow} from "@/lib/faculty-missing";
import {sessionState} from "@/lib/class-slides";
import {formatClassTime} from "@/lib/class-sessions";
import {FacultyShell} from "../faculty-missing-shell";
export const dynamic="force-dynamic";
export const metadata={title:"Live classes",robots:{index:false,follow:false}};

export default async function Page(){
 const desk=await facultyDesk(await headers());
 if(!desk)redirect("/faculty/login");
 const rows=await liveClassRows(desk);
 return <FacultyShell title="Live classes">
  <p className="ax-meta">Status comes from your saved schedule and class records. Short Course Studio does not host the video, so there are no video quality figures here.</p>
  {!rows.length&&<p className="ax-card">No class days are scheduled for your batches yet. Set times and links from Assigned batches.</p>}
  {rows.map(r=>{
   const state=sessionState({day:r.day,starts_at:r.starts_at,ends_at:r.ends_at},r.marked_done,liveNow());
   const label=state==="live"?"Live now":state==="completed"?"Completed":r.starts_at?"Upcoming":"Not scheduled";
   const ended=state==="completed";
   return <section key={r.slug+r.batch+r.day} className="ax-card" aria-label={r.slug+" "+r.batch+" day "+r.day}>
    <h2>{r.slug} · {r.batch} · Day {r.day}</h2>
    <p>{label}{r.starts_at?" · "+formatClassTime(r.starts_at)+(r.ends_at?" to "+formatClassTime(r.ends_at):""):""}</p>
    <p>{r.has_link?"Meeting link saved.":"No meeting link saved yet."}{ended?(r.has_replay?" Replay link saved.":" No replay link saved."):""}</p>
    <p>{ended||state==="live"?"Attendance recorded: "+r.attended+" of "+r.enrolled+" enrolled students.":"Attendance opens when the class starts."}</p>
    {state!=="completed"&&r.starts_at&&!r.has_link&&<p className="ax-note">Students cannot join until you add a meeting link.</p>}
   </section>;
  })}
 </FacultyShell>;
}
