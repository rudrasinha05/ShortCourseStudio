import {authorizedAdmin,isAdminIdentity,isPortalAdmin} from "./enrollment";

/**
 * Owner-only gate for routes whose page is owner-only (audit area S).
 * A signed-in delegated administrator is refused; the site owner and the deployment admin secret still pass.
 * Same rule as /admin/data-reset, so the route no longer depends on the page hiding the button.
 */
export const ownerOnlyAdmin=async(req:Request)=>isPortalAdmin(req.headers)?isAdminIdentity(req.headers):authorizedAdmin(req);
