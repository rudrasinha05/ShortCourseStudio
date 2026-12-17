import {db} from "./enrollment";
import {existingTeachingDetails,readTeachingDetails,teachingDetailsPrefix} from "./course-teaching-details";

// A course runs for as many class days as its approved "number of lectures" (set when the proposal is approved).
// Courses without that detail keep the original 5 days. Day numbers 1..MAX_COURSE_DAYS are valid everywhere.
export const DEFAULT_COURSE_DAYS=5;
export const MAX_COURSE_DAYS=60;
// The CodeChef final assessment is stored under this day number so it never collides with a class day.
export const FINAL_DAY=99;
export const LEGACY_FINAL_DAY=6;

export const validDay=(n:number)=>Number.isInteger(n)&&n>=1&&n<=MAX_COURSE_DAYS;
export const dayList=(count:number)=>Array.from({length:Math.max(1,Math.min(MAX_COURSE_DAYS,count))},(_,i)=>i+1);
export const daysFromDetails=(details?:{lectures:number}|null)=>Math.max(1,Math.min(MAX_COURSE_DAYS,details?.lectures??DEFAULT_COURSE_DAYS));

export async function courseDayCount(slug:string){
 try{
  const row=await db().prepare("SELECT value FROM admin_settings WHERE key=?").bind(teachingDetailsPrefix+slug).first<{value:string}>();
  return daysFromDetails(readTeachingDetails(row?.value)??existingTeachingDetails[slug]);
 }catch{return DEFAULT_COURSE_DAYS;}
}
// The final-assessment row of a course (older data kept it under day 6, which is only a class day for 6+ day courses).
export function finalMaterial<T extends {day:number}>(materials:T[],dayCount:number){
 return materials.find(m=>m.day===FINAL_DAY)??(dayCount<LEGACY_FINAL_DAY?materials.find(m=>m.day===LEGACY_FINAL_DAY):undefined);
}
