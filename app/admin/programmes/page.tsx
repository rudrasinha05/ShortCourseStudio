import "../batch-ops/batch-ops.css";
import "../s3-admin.css";
import "../batches/batches.css";
import "./programmes.css";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {isPortalAdmin} from "@/lib/enrollment";
import {portalRoleHeader} from "@/lib/portal-session";
import {coordinatedProgrammes,isProgrammeOwner} from "@/lib/programme-access";
import {programmeDetail,programmeSummaries,type ProgrammeDetail} from "@/lib/programme-admin";
import {deliveryModeList,facultyCategories,programmeKinds} from "@/lib/programme-core";
import {Group} from "../admin-ui";
export const dynamic="force-dynamic";
export const metadata={title:"Manage programmes",robots:{index:false,follow:false},referrer:"same-origin" as const};
type Q={[k:string]:string|undefined};
const label=(s:string)=>s.replace(/[-_]/g," ").replace(/^./,c=>c.toUpperCase());
const tone=(s:string)=>s==="active"?"":s==="inactive"?"warn":"muted";
const when=(iso:string)=>iso?new Date(iso).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"})+" IST":"";

const Check=({name,value,checked,children}:{name:string;value:string;checked:boolean;children:React.ReactNode})=><label><input type="checkbox" name={name} value={value} defaultChecked={checked}/>{children}</label>;
const Num=({name,label:l,value,max}:{name:string;label:string;value:number;max:number})=><label>{l}<input name={name} type="number" min={0} max={max} step={1} defaultValue={value} inputMode="numeric"/></label>;

function ProfileForm({d,action,admin}:{d?:ProgrammeDetail;action:string;admin:boolean}){
 const p=d?.program,r=d?.profile,full=admin;
 return <form className="formpanel" method="post" action={action}>
  <input type="hidden" name="op" value={d?"profile":"create"}/>{d&&<input type="hidden" name="slug" value={d.program.slug}/>}
  <div className="prog-two">
   <label>Programme name<input name="name" required minLength={2} maxLength={60} defaultValue={p?.name} readOnly={!full}/></label>
   {!d&&<label>Slug (cannot be changed later)<input name="slug" required pattern="[a-z][a-z0-9\-]{1,39}" maxLength={40} placeholder="for example scs-corporate"/></label>}
   <label>Code<input name="code" maxLength={12} defaultValue={r?.code} readOnly={!full}/></label>
   <label>Kind<select name="kind" defaultValue={r?.kind??"independent"} disabled={!full}>{programmeKinds.map(k=><option key={k} value={k}>{label(k)}</option>)}</select>{!full&&<input type="hidden" name="kind" value={r?.kind}/>}</label>
   <label>Institution<input name="institution" maxLength={120} defaultValue={r?.institution}/></label>
   <label>Audience<input name="audience" maxLength={120} defaultValue={p?.audience}/></label>
   <label>Tagline<input name="tagline" maxLength={120} defaultValue={p?.tagline}/></label>
   <label>Logo link (https:// or a site path)<input name="logoUrl" maxLength={500} defaultValue={r?.logoUrl}/></label>
   {full&&<><label>Ownership<input name="ownership" maxLength={120} defaultValue={r?.ownership} placeholder="Who owns this programme"/></label>
   <label>Coordinator email (contact only)<input name="coordinatorEmail" type="email" maxLength={160} defaultValue={r?.coordinatorEmail}/></label>
   <label>Certificate authority<input name="certificateAuthority" maxLength={120} defaultValue={r?.certificateAuthority??"Short Course Studio"}/></label>
   <label>Colour<input name="colour" pattern="#[0-9a-fA-F]{6}" defaultValue={p?.colour??"#1d4ed8"}/></label></>}
  </div>
  <label>Description (public wording, up to 600 characters)<textarea name="description" rows={3} maxLength={600} defaultValue={p?.description}/></label>
  <label>Objectives<textarea name="objectives" rows={3} maxLength={1200} defaultValue={r?.objectives}/></label>
  {full&&<label className="prog-checks"><span><input type="checkbox" name="visible" value="yes" defaultChecked={p?.visible??false}/> Show this programme on the public site</span></label>}
  <div className="actions"><button className="btn primary">{d?"Save programme":"Create programme"}</button></div>
 </form>;
}

function PolicyForm({d,action}:{d:ProgrammeDetail;action:string}){
 const p=d.policy,indep=d.profile.kind==="independent";
 return <form className="formpanel" method="post" action={action}>
  <input type="hidden" name="op" value="policy"/><input type="hidden" name="slug" value={d.program.slug}/>
  <Group title="Enrolment" note="Minimum paid enrolments (needed for a batch to run) and maximum capacity are separate. Use 0 for no limit.">
   <div className="prog-two"><Num name="minPaid" label="Minimum paid enrolments" value={p.minPaid} max={100000}/><Num name="maxCapacity" label="Maximum capacity" value={p.maxCapacity} max={100000}/>
   <Num name="minDays" label="Minimum course days" value={p.minDays} max={365}/><Num name="maxDays" label="Maximum course days" value={p.maxDays} max={365}/></div>
  </Group>
  <Group title="Delivery modes"><div className="prog-checks">{deliveryModeList.map(m=><Check key={m} name="deliveryModes" value={m} checked={p.deliveryModes.includes(m)}>{label(m)}</Check>)}</div></Group>
  <Group title="Instructors and experts"><div className="prog-checks">{facultyCategories.map(m=><Check key={m} name="facultyCategories" value={m} checked={p.facultyCategories.includes(m)}>{label(m)}</Check>)}</div>
   <div className="prog-checks"><Check name="externalExperts" value="yes" checked={p.externalExperts}>External experts allowed</Check><Check name="expertApprovalRequired" value="yes" checked={p.expertApprovalRequired}>Expert approval required</Check><Check name="demoRequired" value="yes" checked={p.demoRequired}>Demo session required</Check></div></Group>
  <Group title="Payment and discounts" note={indep?"Independent programmes take full upfront payment. Installments are disabled.":undefined}>
   <div className="prog-two"><label>Payment<select name="payment" defaultValue={p.payment}><option value="full_upfront">Full upfront</option><option value="installments" disabled={indep}>Installments</option></select></label></div>
   <div className="prog-checks"><Check name="installments" value="yes" checked={p.installments}>Installments on</Check><Check name="discounts" value="yes" checked={p.discounts}>Discounts allowed</Check></div></Group>
  <Group title="Attendance, certificate and reschedule"><div className="prog-two"><Num name="attendancePercent" label="Minimum attendance %" value={p.attendancePercent} max={100}/><Num name="certificatePassMark" label="Certificate pass mark %" value={p.certificatePassMark} max={100}/></div>
   <p className="prog-note">Certificate authority: {d.profile.certificateAuthority} (set in the programme details).</p>
   <div className="prog-checks"><Check name="rescheduleAllowed" value="yes" checked={p.rescheduleAllowed}>Reschedule allowed</Check></div></Group>
  <Group title="Notifications"><div className="prog-checks"><Check name="notify" value="yes" checked={p.notify}>Send programme notifications</Check></div></Group>
  <p className="prog-note">Saving creates a new version. It applies to new rounds only; students who already applied keep the terms they applied under. {d.policyMeta&&<>Current version {d.policyMeta.version}, saved by {d.policyMeta.updatedBy} on {when(d.policyMeta.updatedAt)}.</>}</p>
  <div className="actions"><button className="btn primary">Save policy</button></div>
 </form>;
}

export default async function Programmes({searchParams}:{searchParams:Promise<Q>}){
 const h=await headers(),q=await searchParams;
 const admin=h.get(portalRoleHeader)==="admin"&&isPortalAdmin(h);
 const owner=admin&&isProgrammeOwner({headers:h});
 const mine=admin?[]:await coordinatedProgrammes(h);
 if(!admin&&!mine.length)redirect("/admin/login");
 const base=admin?"/admin/programmes":"/staff/programmes",action=base+"/action";
 const rows=await programmeSummaries(admin?undefined:mine);
 const sel=rows.find(r=>r.program.slug===q.p)?.program.slug,d=sel?await programmeDetail(sel):null;
 const step=d?.program.slug==="step";
 return <Frame portalHeader={{role:admin?"Admin":"Staff",path:base,signedIn:true}}><div className="wrap portal batch-ops s3a-page-shell">
  <a className="textlink s3a-back-link" href={admin?"/admin":"/staff"}>{admin?"Back to admin":"Back to staff"}</a>
  <div className="s3a-page-head"><div className="s3a-page-head-copy"><span className="s3a-badge">Programmes</span><h1>Manage programmes</h1>
   <p>Each programme has its own rules. Changing a programme never changes STEP, and nothing is deleted: archive a programme to keep its history.</p></div>
   {admin&&<a className="btn primary" href={base+"#create"}>Create a programme</a>}</div>
  {q.msg&&<p role={q.ok==="1"?"status":"alert"} className={q.ok==="1"?"bo-note":"bo-error"}>{q.msg}</p>}
  <section aria-labelledby="pg-all" className="bo-card"><div className="s3a-card-head"><h2 id="pg-all">All programmes</h2></div>
   <div className="prog-grid">{rows.map(r=><article key={r.program.slug} className={"prog-card"+(sel===r.program.slug?" sel":"")}>
    <h3><a className="textlink" href={base+"?p="+r.program.slug+"#detail"}>{r.program.name}</a></h3>
    <div className="bm-pills"><span className={"bm-pill "+tone(r.profile.status)}>{label(r.profile.status)}</span><span className="bm-pill muted">{label(r.profile.kind)}</span>{!r.program.visible&&<span className="bm-pill muted">Hidden</span>}{r.profile.code&&<span className="bm-pill muted">{r.profile.code}</span>}</div>
    <small>{r.courses} course{r.courses===1?"":"s"}</small></article>)}</div></section>
  {d&&<section id="detail" aria-labelledby="pg-one" className="panel bo-card s3a-card"><div className="s3a-card-head"><h2 id="pg-one">{d.program.name}</h2><span className={"bm-pill "+tone(d.profile.status)}>{label(d.profile.status)}</span></div>
   {step?<p className="prog-note">STEP follows the existing fixed rules and is managed from the catalogue controls, so nothing here can change it.</p>:<>
   <h3>Programme details</h3><ProfileForm d={d} action={action} admin={admin}/>
   {admin&&<><h3>Status</h3><p className="prog-note">Inactive and archived programmes are hidden from the public site and cannot take new courses. Their courses, students and records stay.</p>
    <div className="actions">{(["active","inactive","archived"] as const).filter(s=>s!==d.profile.status).map(s=><form key={s} method="post" action={action}><input type="hidden" name="op" value="status"/><input type="hidden" name="slug" value={d.program.slug}/><input type="hidden" name="status" value={s}/><button className="btn secondary">{s==="active"?"Activate":s==="inactive"?"Deactivate":"Archive"}</button></form>)}</div></>}
   <h3>Policy</h3><PolicyForm d={d} action={action}/></>}
   <h3>Courses</h3>{d.courses.length?<div className="tablewrap" tabIndex={0} role="region" aria-label="Programme courses"><table className="prog-table"><thead><tr><th>Course</th><th>Batch</th><th>Status</th></tr></thead><tbody>{d.courses.map(c=><tr key={c.slug}><td>{c.title}</td><td>{c.batch}</td><td>{label(c.status)}{c.visibility!=="published"?" ("+label(c.visibility)+")":""}</td></tr>)}</tbody></table></div>:<p className="prog-note">No courses yet.</p>}
   <h3>Instructors and experts assigned</h3>{d.faculty.length?<ul>{d.faculty.map(f=><li key={f.id}>{f.name} <small>({f.courses.length} course{f.courses.length===1?"":"s"})</small></li>)}</ul>:<p className="prog-note">Nobody is assigned yet.</p>}
   <p><a className="textlink" href={"/admin/reports?programme="+d.program.slug}>Reports for this programme</a></p>
   {!step&&<><h3>Programme staff</h3>{d.staff.length?<div className="tablewrap" tabIndex={0} role="region" aria-label="Programme staff"><table className="prog-table"><thead><tr><th>Email</th><th>Role</th><th>Access</th></tr></thead><tbody>{d.staff.map(s=><tr key={s.email}><td>{s.email}</td><td>{label(s.role)}</td><td>{s.active?"On":"Off"}</td></tr>)}</tbody></table></div>:<p className="prog-note">No programme staff yet.</p>}
    {owner?<form className="formpanel" method="post" action={action}><input type="hidden" name="op" value="staff"/><input type="hidden" name="slug" value={d.program.slug}/>
     <div className="prog-two"><label>Email<input name="email" type="email" required maxLength={160}/></label><label>Role<select name="role"><option value="coordinator">Coordinator</option><option value="expert_reviewer">Expert reviewer</option><option value="finance">Finance</option></select></label>
     <label>Access<select name="active"><option value="yes">On</option><option value="no">Off</option></select></label></div><div className="actions"><button className="btn secondary">Save programme staff</button></div></form>
    :<p className="prog-note">Only the owner can add or change programme staff.</p>}</>}
  </section>}
  {admin&&<section id="create" aria-labelledby="pg-create" className="panel bo-card s3a-card"><div className="s3a-card-head"><h2 id="pg-create">Create a programme</h2></div>
   <p className="prog-note">New programmes start hidden and active, with full upfront payment. Open the programme afterwards to set its policy.</p><ProfileForm action={action} admin/></section>}
 </div></Frame>;
}
