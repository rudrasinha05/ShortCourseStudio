import "./s3-admin.css";
import {ArrowRight, Plus, Search} from "lucide-react";
import {adminTarget} from "@/lib/admin-navigation";
import {adminSupport, listStaff, staffRoles, supportTypes} from "@/lib/staff";

export type StaffParams = {staffQ?:string;staffRole?:string;staffStatus?:string;staffEdit?:string;staffAdd?:string;staffEmail?:string};

export const roleInfo = {
 admissions:{label:"Admissions",description:"Review student applications and reply to support requests."},
 academic:{label:"Academic",description:"Record attendance, scores and results for students with class access."},
 finance:{label:"Finance",description:"Review unpaid applications and record independently verified offline payments."},
 reports:{label:"Reports",description:"View batch totals for applications, enrollments and verified fees."},
} as const;
const dateFormat = new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeZone:"Asia/Kolkata"});
const dateLabel = (value:string) => Number.isFinite(Date.parse(value)) ? dateFormat.format(new Date(value)) : "Not recorded";
const textValue = (value:unknown, limit:number) => typeof value==="string" ? value.trim().slice(0,limit) : "";

export async function StaffPanel({params}:{params:StaffParams}) {
 const staff=await listStaff();
 const q=textValue(params.staffQ,160),term=q.toLowerCase();
 const role=staffRoles.find(item=>item===params.staffRole)??"";
 const status=params.staffStatus==="enabled"||params.staffStatus==="disabled"?params.staffStatus:"";
 const filters={staffQ:q,staffRole:role,staffStatus:status};
 const enabled=staff.filter(item=>item.active).length;
 const rows=staff.filter(item=>(!term||item.email.toLowerCase().includes(term))&&(!role||item.role===role)&&(!status||Boolean(item.active)===(status==="enabled")));
 return <section className="portal-section" id="staff-access" aria-label="Staff management">
  <div className="s3a-section-head">
   <div><h2>Staff roles &amp; access</h2><p>Manage team members across Admissions, Academic, Finance, and Reports portals.</p></div>
   <div className="actions staff-management-actions">
    <a className="btn primary" href={adminTarget("permissions-dashboard",{permissionAssign:"staff"})}><Plus size={16} aria-hidden="true"/> Add staff access</a>
    <a className="textlink" href="/staff">Open Staff Portal <ArrowRight size={15} aria-hidden="true"/></a>
   </div>
  </div>
  <dl className="student-profile-metrics">
   <div><dt>Total staff</dt><dd>{staff.length}</dd></div><div><dt>Enabled</dt><dd>{enabled}</dd></div><div><dt>Disabled</dt><dd>{staff.length-enabled}</dd></div>
  </dl>
  <section className="panel formpanel s3a-card" aria-labelledby="staff-directory-heading">
   <div className="s3a-card-head"><h2 id="staff-directory-heading">Staff directory</h2><span className="s3a-badge s3a-badge--muted">{rows.length} of {staff.length}</span></div>
   <form className="filter-form admin-filters s3a-toolbar" aria-label="Filter staff directory" action="/admin#staff-access" method="get">
    <input type="hidden" name="section" value="staff"/>
    <label>Search by email<input name="staffQ" defaultValue={q} maxLength={160}/></label>
    <label>Role<select name="staffRole" defaultValue={role}><option value="">All roles</option>{staffRoles.map(item=><option value={item} key={item}>{roleInfo[item].label}</option>)}</select></label>
    <label>Access<select name="staffStatus" defaultValue={status}><option value="">All statuses</option><option value="enabled">Enabled</option><option value="disabled">Disabled</option></select></label>
    <div className="actions"><button className="btn secondary"><Search size={15} aria-hidden="true"/> Filter staff</button>{(q||role||status)&&<a className="textlink" href={adminTarget("staff-access")}>Clear filters</a>}</div>
   </form>
   {rows.length>0?<><p>{rows.length} of {staff.length} staff entries</p>
    <div className="student-table-wrap" role="region" aria-label="Staff directory table" tabIndex={0}>
     <table className="student-table staff-management-table">
      <thead><tr><th scope="col">Sign-in email</th><th scope="col">Role</th><th scope="col">Access</th><th scope="col">Last updated</th><th scope="col">Actions</th></tr></thead>
      <tbody>{rows.map(item=><tr key={item.email}>
       <th scope="row">{item.email}</th><td>{roleInfo[item.role]?.label??item.role}</td>
       <td><span className="student-enrollment" data-enrolled={Boolean(item.active)||undefined}>{item.active?"Enabled":"Disabled"}</span></td>
       <td>{dateLabel(item.updated_at)}</td>
       <td><a className="textlink" aria-label={"Manage permissions for "+item.email} href={adminTarget("permissions-dashboard",{permissionQ:item.email,permissionPortal:"staff"})}>Manage permissions</a></td>
      </tr>)}</tbody>
     </table>
    </div></>:<p className="mutedbox">{staff.length?"No staff match these filters.":"No staff access has been assigned yet."}</p>}
  </section>
  <details className="panel admin-detail"><summary>What each role can do</summary>
   <dl className="portal-checklist">{staffRoles.map(item=><div key={item}><dt><strong>{roleInfo[item].label}</strong></dt><dd>{roleInfo[item].description}</dd></div>)}</dl>
  </details>
 </section>;
}

export async function SupportPanel({staff=false}:{staff?:boolean}){
 const requests=await adminSupport();
 const openCount=requests.filter(s=>s.status!=="resolved").length;
 return <section className="portal-section" id="support-requests">
  <div className="s3a-section-head">
   <div><h2>Student support requests</h2><p>Reply directly to enrolled and applying students in their portal.</p></div>
   <span className={openCount>0?"s3a-badge s3a-badge--warn":"s3a-badge s3a-badge--muted"}>{openCount} open · {requests.length} total</span>
  </div>
  {requests.length?<ul className="panel portal-checklist s3a-record-list">{requests.map(s=><li key={s.id} className="s3a-app-card">
   <div className="s3a-app-card-top">
    <strong>{supportTypes[s.type]??s.type} · {s.status==="resolved"?"Resolved":"Open"}</strong>
    <div className="s3a-app-card-chips"><span className="s3a-badge s3a-badge--mono">{s.application_id}</span><span className={s.status==="resolved"?"s3a-badge":"s3a-badge s3a-badge--warn"}>{s.status==="resolved"?"Resolved":"Open"}</span></div>
   </div>
   <span>{s.application_id} · {s.created_at.slice(0,10)}</span><p>{s.message}</p>
   <form className="formpanel" method="post" action="/forms/admin/control/support">
    <input type="hidden" name="id" value={s.id}/>{staff&&<input type="hidden" name="staff" value="yes"/>}
    <label>Reply in Student Portal<textarea name="response" minLength={3} maxLength={1000} required defaultValue={s.response}/></label>
    <label>Status<select name="status" defaultValue={s.status}><option value="open">Open</option><option value="resolved">Resolved</option></select></label>
    <button className="btn secondary">Save response</button>
   </form>
  </li>)}</ul>:<p className="mutedbox">No student requests yet.</p>}
 </section>;
}
