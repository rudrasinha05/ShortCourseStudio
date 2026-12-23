import {portalRoleHeader} from "./portal-session";
import {requestIdentity} from "./portals";
import {publicCourseTitle} from "./programme";
import {applicationsStatus,intakeStatus,publicCatalogue,getCourses} from "./enrollment";
export const courseHref=(slug:string)=>"/courses/"+slug;
export const wishlistCourseSummary=(c:Awaited<ReturnType<typeof getCourses>>[number])=>({slug:c.slug,title:publicCourseTitle(c),track:c.track,href:courseHref(c.slug),status:applicationsStatus(intakeStatus(c))});
export async function wishlistCatalogue(){
 return publicCatalogue(await getCourses()).map(wishlistCourseSummary);
}

export const wishlistStudentIdentity=(headers:Pick<Headers,"get">)=>headers.get(portalRoleHeader)==="student"?requestIdentity(headers):null;
