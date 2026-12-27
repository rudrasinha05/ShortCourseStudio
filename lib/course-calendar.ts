import {buildCourseIcs,calendarFilename} from "./calendar-ics";
import {publicCourseTitle} from "./programme";
import {getSiteBaseUrl} from "./seo";
import type {lookup} from "./enrollment";
type Course=NonNullable<Awaited<ReturnType<typeof lookup>>>;
// One place that turns a course into its public class-calendar file (route download and payment email share it).
// Only dates and times go in; private live or replay links never do.
export async function courseCalendarFile(course:Course,opts?:{confirmedOnly?:boolean}):Promise<{ics:string;filename:string}|null>{
 const {getClassSessions}=await import("./class-sessions");
 const sessions=await getClassSessions(course.slug,course.batch);
 // Emails use confirmed dates only: every class day needs a saved start and end, and the batch start text is never used.
 if(opts?.confirmedOnly&&(sessions.length===0||sessions.some(s=>!s.starts_at||!s.ends_at)))return null;
 const baseUrl=await getSiteBaseUrl();
 const origin=baseUrl?.origin??"https://www.shortcoursestudio.in";
 const ics=buildCourseIcs({slug:course.slug,title:publicCourseTitle(course),batch:course.batch,schedule:opts?.confirmedOnly?"":course.schedule,mode:course.mode,days:course.days,sessions:sessions.map(({day,starts_at,ends_at})=>({day,starts_at,ends_at})),portalUrl:`${origin}/student?view=courses`});
 return ics?{ics,filename:calendarFilename(course.slug,course.batch)}:null;
}
