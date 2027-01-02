import "./admin-money-restyle.css";
import "./s3-admin.css";
import {ArrowRight, Plus, Search} from "lucide-react";
import {adminTarget} from "@/lib/admin-navigation";
import {listPortalPermissions, type PortalPermission} from "@/lib/admin-permissions";
import {staffRoles} from "@/lib/staff";
import {roleInfo} from "./staff-panel";

export type PermissionParams = {permissionQ?:string;permissionPortal?:string;permissionStatus?:string;permissionRole?:string;permissionAssign?:string;permissionEmail?:string};
const states={enabled:"Enabled",disabled:"Disabled",pending:"Setup required"} as const;
type AccessState=keyof typeof states|"none";
const scope=(active:number|null,verified:boolean):AccessState=>active===null?"none":!active?"disabled":verified?"enabled":"pending";

export async function PermissionsDashboard({params}:{params:PermissionParams}) {
 const people=await listPortalPermissions();
 const q=typeof params.permissionQ==="string"?params.permissionQ.trim().slice(0,160):"";
 const term=q.toLowerCase();
 const portal=params.permissionPortal==="faculty"||params.permissionPortal==="staff"?params.permissionPortal:"";
 const status=(Object.keys(states) as Array<keyof typeof states>).find(value=>value===params.permissionStatus)??"";
 const role=staffRoles.find(value=>value===params.permissionRole)??"";
 const filters={permissionQ:q,permissionPortal:portal,permissionStatus:status,permissionRole:role};
 const returnFields={returnPermissionQ:q,returnPermissionPortal:portal,returnPermissionStatus:status,returnPermissionRole:role};
 const assignment=params.permissionAssign==="faculty"||params.permissionAssign==="staff"?params.permissionAssign:null;
 const email=typeof params.permissionEmail==="string"?params.permissionEmail.trim().toLowerCase().slice(0,160):"";
 const candidate=people.find(person=>person.email===email);
 const rows=people.map(person=>{
  const verified=person.verifiedAt!==null;
  const faculty=person.facultyId?scope(person.facultyActive,verified):person.accountId&&!person.staffRole?"pending":"none";
  return {person,faculty,staff:scope(person.staffActive,verified)};
 });
 const matching=rows.filter(({person,faculty,staff})=>{
  const access=portal==="faculty"?[faculty]:portal==="staff"?[staff]:[faculty,staff];
  return (!term||[person.name,person.email,person.department??""].some(value=>value.toLowerCase().includes(term)))&&
   (!role||person.staffRole===role)&&access.some(value=>value!=="none"&&(!status||value===status));
 });
 return <section id="permissions-dashboard" className="portal-section am-section" aria-label="Staff and Instructor permissions">
  <div className="s3a-section-head">
   <div>
    <h2>Roles &amp; portal access</h2>
    <p>Assign instructor teaching profiles, manage staff roles, and verify sign-in accounts.</p>
   </div>
   <div className="actions am-actions">
    <a className="btn primary" href={adminTarget("permissions-dashboard",{...filters,permissionAssign:"faculty"})}><Plus size={16} aria-hidden="true"/> Add instructor access</a>
    <a className="btn secondary" href={adminTarget("permissions-dashboard",{...filters,permissionAssign:"staff"})}><Plus size={16} aria-hidden="true"/> Assign staff role</a>
   </div>
  </div>
  {assignment&&<AssignmentForm key={assignment+email+role} initialRole={role} portal={assignment} email={email} candidate={candidate} returnFields={returnFields} cancel={adminTarget("permissions-dashboard",filters)}/>}
  <dl className="student-profile-metrics permission-metrics am-metrics">
   <div><dt>People</dt><dd>{rows.length}</dd></div>
   <div><dt>Instructor access enabled</dt><dd>{rows.filter(row=>row.faculty==="enabled").length}</dd></div>
   <div><dt>Staff access enabled</dt><dd>{rows.filter(row=>row.staff==="enabled").length}</dd></div>
   <div><dt>Setup required</dt><dd>{rows.filter(row=>row.faculty==="pending"||row.staff==="pending").length}</dd></div>
  </dl>
  <section className="panel formpanel am-card s3a-card" aria-labelledby="permissions-heading">
   <div className="s3a-card-head"><h2 id="permissions-heading">Portal permissions</h2><span className="s3a-badge s3a-badge--muted">{matching.length} of {rows.length} people</span></div><div id="faculty-accounts"/>
   <form className="filter-form admin-filters s3a-toolbar" aria-label="Filter portal permissions" action="/admin#permissions-dashboard" method="get">
    <input type="hidden" name="section" value="permissions"/>
    <label>Find a person<input name="permissionQ" maxLength={160} defaultValue={q} placeholder="Name, email or department"/></label>
    <label>Portal<select name="permissionPortal" defaultValue={portal}><option value="">Both portals</option><option value="faculty">Instructor</option><option value="staff">Staff</option></select></label>
    <label>Access status<select name="permissionStatus" defaultValue={status}><option value="">All statuses</option>{Object.entries(states).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
    <label>Staff role<select name="permissionRole" defaultValue={role}><option value="">All roles</option>{staffRoles.map(value=><option key={value} value={value}>{roleInfo[value].label}</option>)}</select></label>
    <div className="actions am-actions"><button className="btn primary"><Search size={15} aria-hidden="true"/> Apply filters</button>{Object.values(filters).some(Boolean)&&<a className="textlink" href={adminTarget("permissions-dashboard")}>Clear filters</a>}</div>
   </form>
   {matching.length?<><p>Showing {matching.length} of {rows.length} people</p>
    <div className="student-table-wrap am-table-wrap" role="region" aria-label="Portal permissions table" tabIndex={0}>
     <table className="student-table permission-table am-table">
     <thead><tr><th scope="col">Person</th><th scope="col">Instructor Portal</th><th scope="col">Staff Portal</th></tr></thead>
     <tbody>{matching.map(({person,faculty,staff:staffAccess})=><tr key={person.email}>
      <th scope="row"><strong>{person.name}</strong>{person.name!==person.email&&<small>{person.email}</small>}
       {person.department&&<small>{person.department}{person.designation?" · "+person.designation:""}</small>}
       <small>{person.accountId?person.verifiedAt!==null?"Email verified":"Email verification pending":"No sign-in account"}</small>
       {person.accountId&&person.verifiedAt===null&&<details className="portal-details am-detail"><summary>Verify sign-in email</summary>
        <form className="formpanel" method="post" action="/forms/admin/faculty-account">
         <PermissionReturn fields={returnFields}/><input type="hidden" name="id" value={person.accountId}/><input type="hidden" name="decision" value="verify"/>
         <label className="check"><input type="checkbox" name="identityConfirmed" value="yes" required/><span>I have independently confirmed that this person controls this email address.</span></label>
         <button className="btn secondary">Verify email</button>
        </form>
        {!person.facultyId&&!person.staffRole&&<form className="formpanel" method="post" action="/forms/admin/faculty-account">
         <PermissionReturn fields={returnFields}/><input type="hidden" name="id" value={person.accountId}/><input type="hidden" name="decision" value="remove"/>
         <label className="check"><input type="checkbox" name="removeConfirmed" value="yes" required/><span>Confirm removal of this unverified sign-up.</span></label>
         <button className="btn secondary">Remove sign-up</button>
        </form>}
       </details>}
      </th>
      <td>
       <AccessBadge value={faculty}/>
       {person.facultyId?<><small>Teaching, assigned batches and course proposals</small>
        {faculty==="pending"&&<small>{person.accountId?"Verify sign-in email to use instructor access.":"A verified sign-in account is required."}</small>}
        <PermissionToggle person={person} portal="faculty" returnFields={returnFields}/>
       </>:<><small>Instructor teaching profile required</small><a className="textlink" href={adminTarget("permissions-dashboard",{...filters,permissionAssign:"faculty",permissionEmail:person.email})}>Add instructor profile</a></>}
      </td>
      <td>
       <AccessBadge value={staffAccess}/>
       {person.staffRole&&<><strong>{roleInfo[person.staffRole]?.label??person.staffRole}</strong>
        {roleInfo[person.staffRole]&&<small>{roleInfo[person.staffRole].description}</small>}
        {staffAccess==="pending"&&<small>A verified sign-in account is required.</small>}
        <div className="actions">
         <PermissionToggle person={person} portal="staff" returnFields={returnFields}/>
         <a className="textlink" href={adminTarget("permissions-dashboard",{...filters,permissionAssign:"staff",permissionEmail:person.email})}>Edit role</a>
        </div>
       </>}
       {!person.staffRole&&<div className="actions"><a className="textlink" href={adminTarget("permissions-dashboard",{...filters,permissionAssign:"staff",permissionEmail:person.email})}>Assign staff role</a></div>}
      </td>
     </tr>)}</tbody>
     </table>
    </div></>:<p className="mutedbox">{rows.length?"No people match these filters.":"No staff or instructor records yet."}</p>}
  </section>
  <div className="actions am-actions"><a className="textlink" href={adminTarget("staff-access")}>Manage staff roles <ArrowRight size={15} aria-hidden="true"/></a><a className="textlink" href={adminTarget("faculty-directory")}>Instructor directory <ArrowRight size={15} aria-hidden="true"/></a></div>
 </section>;
}

function AccessBadge({value}:{value:AccessState}) {
 return <span className="student-enrollment am-access-badge" data-state={value} data-enrolled={value==="enabled"||undefined}>{value==="none"?"Not assigned":states[value]}</span>;
}

function PermissionToggle({person,portal,returnFields}:{person:PortalPermission;portal:"faculty"|"staff";returnFields:Record<string,string>}) {
 const faculty=portal==="faculty",active=faculty?person.facultyActive:person.staffActive;
 const action=active?"Disable":"Enable",label=faculty?"instructor":"staff";
 return <form method="post" action={faculty?"/forms/admin/faculty-active":"/forms/admin/control/staff"}>
  <PermissionReturn fields={returnFields}/>
  {faculty?<input type="hidden" name="id" value={person.facultyId??""}/>:<><input type="hidden" name="email" value={person.email}/><input type="hidden" name="operation" value="access"/></>}
  <button className="btn secondary" name="active" value={active?"no":"yes"} aria-label={action+" "+label+" access for "+person.name}>{action} {label} access</button>
 </form>;
}


function PermissionReturn({fields}:{fields:Record<string,string>}) {
 return <><input type="hidden" name="returnPermissions" value="yes"/>
  {Object.entries(fields).map(([name,value])=><input key={name} type="hidden" name={name} value={value}/>)}</>;
}

function AssignmentForm({portal,email,candidate,returnFields,cancel,initialRole}:{
 portal:"faculty"|"staff";email:string;candidate?:PortalPermission;initialRole:string;returnFields:Record<string,string>;cancel:string;
}) {
 const faculty=portal==="faculty";
 return <form className="panel formpanel am-card" method="post" action={faculty?"/forms/admin/faculty":"/forms/admin/control/staff"} aria-label={faculty?"Add instructor access":"Assign staff role"}>
  <h2>{faculty?"Add instructor access":"Assign staff role"}</h2>
  <p>{candidate?.name&&candidate.name!==email?candidate.name+" · ":""}Access is assigned when you save. The person signs in with the same verified email.</p>
  <PermissionReturn fields={returnFields}/>
  <label>Sign-in email<input name="email" required type="email" maxLength={160} defaultValue={email} readOnly={Boolean(candidate)}/></label>
  {faculty?<div className="portal-fields">
   <label>Full name<input name="name" required minLength={2} maxLength={100} defaultValue={candidate?.name!==email?candidate?.name:""}/></label>
   <label>Department<input name="department" required minLength={2} maxLength={100} defaultValue={candidate?.department??candidate?.suggestedDepartment??""}/></label>
   <label>Designation<input name="designation" required minLength={2} maxLength={100} defaultValue={candidate?.designation??candidate?.suggestedDesignation??""}/></label>
  </div>:<>
   <label>Staff role<select name="role" required defaultValue={candidate?.staffRole??initialRole}>
    <option value="" disabled>Select a role</option>{staffRoles.map(role=><option key={role} value={role}>{roleInfo[role].label}</option>)}
   </select></label>
   {candidate?.staffRole?<label>Staff access<select name="active" defaultValue={candidate.staffActive?"yes":"no"}><option value="yes">Enabled</option><option value="no">Disabled</option></select></label>:
    <input type="hidden" name="active" value="yes"/>}
  </>}
  {candidate?.accountId&&candidate.verifiedAt===null&&<>
   <input type="hidden" name="confirmAccountId" value={candidate.accountId}/>
   <label className="check"><input type="checkbox" name="identityConfirmed" value="yes"/><span>Verify the email with this assignment. Select this only if you have independently confirmed that this person controls the sign-in email.</span></label>
  </>}
  <div className="actions am-actions"><button className="btn primary">{faculty?"Assign instructor access":candidate?.staffRole?"Save staff role":"Assign and enable staff access"}</button><a className="btn secondary" href={cancel}>Cancel</a></div>
 </form>;
}
