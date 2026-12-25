import {readFile} from "node:fs/promises";
// The site has no built-in courses. Tests that need a catalogue seed these fixture courses the way an
// admin-approved course is stored: one published course_catalogue row carrying its definition.
export async function seedFixtureCourses(db,{cOpen=true}={}){
 const courses=JSON.parse(await readFile(new URL("./fixture-courses.json",import.meta.url),"utf8"));
 for(const c of courses)await db.prepare("INSERT OR REPLACE INTO course_catalogue (slug,visibility,definition) VALUES (?,?,?)").bind(c.slug,"published",JSON.stringify(c)).run();
 // The C course used to be opened by the hosted launch switch; tests that applied to it keep that start state.
 if(cOpen)await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES ('c-by-horesh-sir','batch-1','open','Starts 26 November 2026 at 8:00 PM IST','Online') ON CONFLICT(slug) DO NOTHING").run();
 return courses;
}
