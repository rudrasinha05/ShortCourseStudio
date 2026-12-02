import {db} from "./enrollment";
import type {StaffRole} from "./staff";

export type PortalPermission = {
 email:string;
 name:string;
 accountId:string|null;
 verifiedAt:number|null;
 facultyId:string|null;
 facultyActive:number|null;
 department:string|null;
 designation:string|null;
 suggestedDepartment:string|null;
 suggestedDesignation:string|null;
 staffRole:StaffRole|null;
 staffActive:number|null;
};

export async function listPortalPermissions() {
 const result=await db().prepare(`WITH identities AS (
  SELECT email FROM faculty_accounts
  UNION SELECT email FROM faculty_profiles
  UNION SELECT email FROM admin_staff
 )
 SELECT i.email,COALESCE(f.name,trim(a.first_name||' '||a.last_name),i.email) AS name,
  a.id AS accountId,a.verified_at AS verifiedAt,
  f.id AS facultyId,f.active AS facultyActive,f.department,f.designation,
  o.department AS suggestedDepartment,o.designation AS suggestedDesignation,
  s.role AS staffRole,s.active AS staffActive
 FROM identities i
 LEFT JOIN faculty_accounts a ON a.email=i.email
 LEFT JOIN faculty_onboarding o ON o.account_id=a.id
 LEFT JOIN faculty_profiles f ON f.email=i.email
 LEFT JOIN admin_staff s ON s.email=i.email
 ORDER BY lower(name),i.email`).all<PortalPermission>();
 return result.results;
}
