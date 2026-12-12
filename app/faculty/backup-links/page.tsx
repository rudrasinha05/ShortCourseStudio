import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {facultyDesk} from "@/lib/faculty-missing";
import {formatClassTime} from "@/lib/class-sessions";
import {backupRows} from "@/lib/scenarios-staff";
import {FacultyShell} from "../faculty-missing-shell";
export const dynamic="force-dynamic";
export const metadata={title:"Backup links",robots:{index:false,follow:false}};

export default async function Page({searchParams}:{searchParams:Promise<{notice?:string}>}){
 const [h,p]=await Promise.all([headers(),searchParams]),desk=await facultyDesk(h);
 if(!desk)redirect("/faculty/login");
 if(!await flagEnabled(db(),"backup_class_link"))notFound();
 const rows=await backupRows(desk);
 return <FacultyShell title="Backup class links" subtitle="A second link or dial-in number for each class day, in case the main link fails." badge={`${rows.filter(r=>r.backup_url||r.dial_in).length} of ${rows.length} set`} active="/faculty/backup-links" notice={typeof p.notice==="string"?p.notice:undefined}>
  {!rows.length&&<div className="k-fs-card"><p style={{margin:0}}>No class days are scheduled for your batches yet. Set the schedule first from Assigned batches.</p></div>}
  {rows.map(r=><section key={r.slug+r.batch+r.day} className="k-fs-card ax-stack" aria-label={r.slug+" "+r.batch+" day "+r.day}>
   <div className="k-fs-record-top">
    <div className="k-fs-record-title"><h2 style={{margin:0}}>{r.slug} · {r.batch} · Day {r.day}</h2><span className="k-fs-record-meta">{r.starts_at?formatClassTime(r.starts_at):"Time not scheduled"}</span></div>
    <span className={r.backup_url||r.dial_in?"k-fs-chip":"k-fs-chip warn"}>{r.backup_url||r.dial_in?"Backup ready":"No backup yet"}</span>
   </div>
   <form method="post" action="/faculty/backup-links/act" className="ax-form">
    <input type="hidden" name="slug" value={r.slug}/><input type="hidden" name="batch" value={r.batch}/><input type="hidden" name="day" value={r.day}/>
    <label>Backup link (https)<input name="url" type="url" maxLength={1500} defaultValue={r.backup_url} placeholder="https://"/></label>
    <label>Dial-in number<input name="dial" maxLength={40} defaultValue={r.dial_in} inputMode="tel"/></label>
    <label>Note<input name="note" maxLength={200} defaultValue={r.note}/></label>
    <label className="ax-inline"><input type="checkbox" name="notify" value="yes"/> Tell enrolled students now</label>
    <button className="btn secondary" type="submit">Save backup</button>
   </form>
  </section>)}
 </FacultyShell>;
}
