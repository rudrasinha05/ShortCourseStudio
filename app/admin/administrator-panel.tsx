import "./admin-money-restyle.css";
import {PortalNotice} from "@/app/portal-ui";
import {listAdminMembers} from "@/lib/admin-membership";
import {ownerEmail,adminGoogleConfigured} from "@/lib/admin-login";

const notices:Record<string,string>={
 added:"Administrator added. They can now sign in with their registered Google account.",
 removed:"Admin access removed. Their existing admin sessions have been revoked.",
 existing:"That email already has administrator access.",
 invalid:"Enter a valid email address and try again.",
 missing:"This administrator is no longer on the list.",
 retry:"Could not save the change. Try again.",
};

export async function AdministratorPanel({owner,status}:{owner:boolean;status?:string}){
 const members=await listAdminMembers();
 const message=status&&Object.hasOwn(notices,status)?notices[status]:undefined;
 return <section className="portal-section am-section" id="administrator-access" aria-labelledby="administrator-access-title">
  <h2 id="administrator-access-title">Administrators</h2>
  <p>Administrators can manage the portal and add other administrators. Only the Admin Owner can remove admin access.</p>
  <PortalNotice message={message} ok={status==="added"||status==="removed"}/>
  <form className="panel formpanel am-card" method="post" action="/admin/auth/members/add" target="_top">
   <h3>Add administrator</h3>
   <p>Enter the exact Gmail or Google Workspace email they’ll use to sign in. Share the <a className="textlink" href="/admin/login">Admin sign-in link</a> with them after adding it.</p>
   {!adminGoogleConfigured()&&<p className="mutedbox">Google sign-in is not configured. New administrators cannot sign in until it is enabled.</p>}
   <label>Google email<input name="email" type="email" required maxLength={254} inputMode="email" autoComplete="off" autoCapitalize="none"/></label>
   <button className="btn primary">Add admin</button>
  </form>
  <section className="panel formpanel am-card" aria-labelledby="admin-members-title">
   <h3 id="admin-members-title">Admin access list</h3>
   <ul className="portal-checklist am-checklist">
    <li><strong>Admin Owner</strong><span>{ownerEmail()}</span><span>Owner access cannot be removed here.</span></li>
    {members.map(member=><li key={member.id}>
     <strong>{member.email}</strong>
     <span>{member.signed_in?"Active":"Awaiting first Google sign-in"} · Added by {member.added_by}</span>
     {owner&&<details className="portal-details am-detail"><summary>Remove admin access</summary>
      <form className="formpanel" method="post" action="/admin/auth/members/remove" target="_top">
       <p>This ends {member.email}’s admin access and signs them out of the Admin Portal.</p>
       <input type="hidden" name="id" value={member.id}/>
       <button className="btn secondary">Remove admin</button>
      </form>
     </details>}
    </li>)}
   </ul>
  </section>
 </section>;
}
