import {authorizedAdmin,db,isAdminIdentity} from "./enrollment";
import {staffRole,type StaffRole} from "./staff";
import {studentContactHeader} from "./portal-session";

/** The site owner (SITE_ADMIN_EMAIL). Owner-only actions, such as programme staff management, use this. */
export const isProgrammeOwner=(req:Pick<Request,"headers">)=>isAdminIdentity(req.headers);

const emailOf=(h:Pick<Headers,"get">)=>{
 if(h.get(studentContactHeader)||!h.get("oai-authenticated-user-id"))return "";
 return h.get("oai-authenticated-user-email")?.trim().toLowerCase()??"";
};

/** Programmes this signed-in person coordinates (role "coordinator" only, active rows only). */
export async function coordinatedProgrammes(h:Pick<Headers,"get">):Promise<string[]>{
 const email=emailOf(h);
 if(!email)return [];
 try{return (await db().prepare("SELECT programme FROM programme_staff WHERE email=? AND role='coordinator' AND active=1 ORDER BY programme").bind(email).all<{programme:string}>()).results.map(r=>r.programme);}catch{return [];}
}

/**
 * Can this request administer this programme?
 * - the owner and any full administrator: yes, for every programme;
 * - an admin_staff role listed in `opts.staffRoles` (existing isAllowed rules): yes, only when the caller asks for it;
 * - a programme coordinator: yes, only for the programme they coordinate.
 * Everyone else, including finance / expert-reviewer programme staff and students: no.
 */
export async function canAdminProgramme(req:Request,programme:string,opts:{staffRoles?:StaffRole[]}={}):Promise<boolean>{
 if(!programme)return false;
 if(isProgrammeOwner(req)||await authorizedAdmin(req))return true;
 if(opts.staffRoles?.length){const r=await staffRole(req.headers);if(r&&opts.staffRoles.includes(r))return true;}
 return (await coordinatedProgrammes(req.headers)).includes(programme);
}
