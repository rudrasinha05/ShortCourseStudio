import {CORE_TRACKS,GL_BAJAJ_TRACKS} from "@/lib/courses";
import {teachingDays} from "@/lib/portals";

export function CourseIdentification(){
 return <div className="portal-fields">
  <label>Course title<input name="title" required minLength={2} maxLength={100}/></label>
  <label>Subject track<select name="track">
   <optgroup label="Existing short-course subjects">{CORE_TRACKS.map(track=><option key={track}>{track}</option>)}</optgroup>
   <optgroup label="GL Bajaj academic subjects">{GL_BAJAJ_TRACKS.map(track=><option key={track}>{track}</option>)}</optgroup>
  </select></label>
  <label>Course category<select name="format"><option value="regular">Regular</option><option value="exclusive">Exclusive</option></select></label>
 </div>;
}

export function CurriculumFields({hours=false}:{hours?:boolean}){
 return <div className="faculty-session-plan">{teachingDays.map(day=><fieldset key={day}>
  <legend>Unit {["I","II","III","IV","V"][day-1]}</legend>
  <label>Topics and subtopics<input name={"topic"+day} required minLength={2} maxLength={140}/></label>
  <label>Practical or class activity<textarea name={"practical"+day} required minLength={2} maxLength={320} rows={2}/></label>
  {hours&&<div className="portal-fields">
   <label>Theory hours<input name={"theory"+day} type="number" min="0" max="500" step="0.25" required/></label>
   <label>Practical hours<input name={"lab"+day} type="number" min="0" max="500" step="0.25" required/></label>
  </div>}
 </fieldset>)}</div>;
}

export function CatalogueReviewFields(){
 return <fieldset className="faculty-proposal-part">
  <legend>Catalogue details from the submitted PDFs</legend>
  <p>Enter the course information from the documents before approving.</p>
  <label>Course overview<textarea name="summary" required minLength={2} maxLength={800} rows={3}/></label>
  <label>Prerequisites<input name="level" required minLength={2} maxLength={80}/></label>
  <label>Expected final student deliverable<textarea name="outcome" required minLength={2} maxLength={300}/></label>
  <label>Software / tools<input name="tools" required minLength={2} maxLength={250}/></label>
  <CurriculumFields/>
 </fieldset>;
}
