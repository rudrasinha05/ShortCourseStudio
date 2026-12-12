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
 const now=liveNow();
 const liveCount=rows.filter(r=>sessionState({day:r.day,starts_at:r.starts_at,ends_at:r.ends_at},r.marked_done,now)==="live").length;
 const completedCount=rows.filter(r=>sessionState({day:r.day,starts_at:r.starts_at,ends_at:r.ends_at},r.marked_done,now)==="completed").length;
 const missingLinks=rows.filter(r=>sessionState({day:r.day,starts_at:r.starts_at,ends_at:r.ends_at},r.marked_done,now)!=="completed"&&r.starts_at&&!r.has_link).length;
 return <FacultyShell title="Live classes" subtitle="Status comes from your saved schedule and class records. Short Course Studio does not host the video, so there are no video quality figures here." badge={liveCount>0?`${liveCount} live now`:`${rows.length} sessions`} active="/faculty/live">
  <ul className="k-fs-stat-grid" aria-label="Live class summary">
   <li className="k-fs-stat-card"><span className="k-fs-stat-label">Scheduled days</span><strong className="k-fs-stat-value">{rows.length}</strong></li>
   <li className="k-fs-stat-card"><span className="k-fs-stat-label">Live now</span><strong className="k-fs-stat-value">{liveCount}</strong></li>
   <li className="k-fs-stat-card"><span className="k-fs-stat-label">Completed</span><strong className="k-fs-stat-value">{completedCount}</strong></li>
   <li className="k-fs-stat-card"><span className="k-fs-stat-label">Missing meeting links</span><strong className="k-fs-stat-value">{missingLinks}</strong>{missingLinks>0&&<span className="k-fs-stat-hint warn">Add links in Assigned batches</span>}</li>
  </ul>
  {!rows.length&&<div className="k-fs-card"><p style={{margin:0}}>No class days are scheduled for your batches yet. Set times and links from Assigned batches.</p></div>}
  {rows.map(r=>{
   const state=sessionState({day:r.day,starts_at:r.starts_at,ends_at:r.ends_at},r.marked_done,now);
   const label=state==="live"?"Live now":state==="completed"?"Completed":r.starts_at?"Upcoming":"Not scheduled";
   const ended=state==="completed";
   const chipCls=state==="live"?"k-fs-chip warn":ended?"k-fs-chip":"k-fs-chip neutral";
   return <section key={r.slug+r.batch+r.day} className="k-fs-card ax-stack" aria-label={r.slug+" "+r.batch+" day "+r.day}>
    <div className="k-fs-record-top">
     <div className="k-fs-record-title">
      <h2 style={{margin:0}}>{r.slug} · {r.batch} · Day {r.day}</h2>
      <span className="k-fs-record-meta">{r.starts_at?formatClassTime(r.starts_at)+(r.ends_at?" to "+formatClassTime(r.ends_at):""):"Time not scheduled yet"}</span>
     </div>
     <span className={chipCls}>{label}</span>
    </div>
    <dl className="s4-dl">
     <dt>Class status</dt><dd>{label}{r.starts_at?" · "+formatClassTime(r.starts_at)+(r.ends_at?" to "+formatClassTime(r.ends_at):""):""}</dd>
     <dt>Links</dt><dd>{r.has_link?"Meeting link saved.":"No meeting link saved yet."}{ended?(r.has_replay?" Replay link saved.":" No replay link saved."):""}</dd>
     <dt>Attendance</dt><dd>{ended||state==="live"?"Attendance recorded: "+r.attended+" of "+r.enrolled+" enrolled students.":"Attendance opens when the class starts."}</dd>
    </dl>
    {state!=="completed"&&r.starts_at&&!r.has_link&&<p className="ax-note">Students cannot join until you add a meeting link.</p>}
   </section>;
  })}
 </FacultyShell>;
}
