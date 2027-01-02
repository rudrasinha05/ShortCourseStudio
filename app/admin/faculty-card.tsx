"use client";
import Image from "next/image";
import {ChevronDown} from "lucide-react";
import {AdminFacultyPhotoEditor} from "./faculty-photo-editor";

// One faculty card of the admin directory. It is a client component on purpose: the same markup is still rendered on the server, but the page
// then carries only these small props once more instead of a second copy of the whole card (form included) in the streamed page data.
// With 60 faculty that second copy was roughly 40% of the page weight. The markup and class names are identical to the former server-rendered card.
export type FacultyCardData={
 id:string;name:string;email:string;department:string;designation:string;qualification:string;bio:string;active:boolean;
 initials:string;hasPhoto:boolean;portraitSrc:string|null;slug:string;manageHref:string;
 batchCount:number;earned:string;paid:string;pending:string|null;batches:{key:string;title:string;earned:string;paid:string}[];
};
export function FacultyCard({f}:{f:FacultyCardData}){
 return <li id={"faculty-"+f.id} data-status={f.active?"active":"inactive"} data-q={[f.name,f.email,f.department,f.designation,f.qualification].join(" ").toLowerCase()} className="admin-faculty-card">
  <div className="admin-faculty-head"><span className="admin-avatar" aria-hidden="true">{f.portraitSrc?<Image src={f.portraitSrc} alt="" width={96} height={96} unoptimized style={{width:"100%",height:"100%",objectFit:"cover",objectPosition:"center 22%",borderRadius:"inherit"}}/>:f.initials}</span><div><strong>{f.name}</strong><span>{f.designation} · {f.department}{f.qualification?" · "+f.qualification:""}</span><a className="textlink" href={"mailto:"+f.email}>{f.email}</a></div><span className={"badge "+(f.active?"open":"closed")}><i/>{f.active?"Active":"Inactive"}</span></div>
  {f.bio&&<p className="admin-bio">{f.bio}</p>}
  <div className="admin-faculty-money"><span>{f.batchCount} assigned batch{f.batchCount===1?"":"es"}</span><span>{f.earned} earned</span><span>{f.paid} paid</span>{f.pending&&<span className="admin-pending">{f.pending} pending</span>}<a className="textlink" href={f.manageHref}>Manage access</a></div>
  {f.batches.length>0&&<details className="portal-details"><summary>Assigned batches ({f.batches.length})<ChevronDown size={16} aria-hidden="true"/></summary><ul className="admin-batch-list">{f.batches.map(a=><li key={a.key}><strong>{a.title}</strong><span>{a.earned} earned · {a.paid} paid</span></li>)}</ul></details>}
  <details className="portal-details"><summary>Edit instructor profile<ChevronDown size={16} aria-hidden="true"/></summary><AdminFacultyPhotoEditor facultyId={f.id} name={f.name} initials={f.initials} hasPhoto={f.hasPhoto}/><form className="formpanel admin-faculty-edit" method="post" action="/forms/admin/control/faculty-profile"><input type="hidden" name="slug" value={f.slug}/><input type="hidden" name="id" value={f.id}/>
   <input type="hidden" name="currentEmail" value={f.email}/>
   <label>Email ID<input name="email" type="email" required maxLength={160} autoComplete="off" defaultValue={f.email}/><small className="admin-field-hint">Instructor access follows this email. The instructor must sign in with a verified account for the new address.</small></label>
   <label className="check"><input name="confirmEmailChange" type="checkbox" value="yes"/> I confirm the new email belongs to this instructor.</label>
   <div className="admin-faculty-fields"><label>Name<input name="name" required maxLength={100} defaultValue={f.name}/></label><label>Department<input name="department" required maxLength={100} defaultValue={f.department}/></label><label>Designation<input name="designation" required maxLength={100} defaultValue={f.designation}/></label><label>Qualification<input name="qualification" maxLength={150} defaultValue={f.qualification}/></label></div><label>Short bio <span className="admin-field-hint">Optional · up to 300 characters.</span><textarea name="bio" rows={3} maxLength={300} defaultValue={f.bio}/></label><button className="btn secondary">Save instructor profile</button></form></details>
 </li>;
}
