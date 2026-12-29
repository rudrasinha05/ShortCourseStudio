import {visiblePrograms} from "@/lib/programs";
import {CORE_TRACKS,GL_BAJAJ_TRACKS} from "@/lib/courses";
import {CurriculumFields} from "./curriculum-fields";

export async function CourseIdentification(){
 const programs=await visiblePrograms();
 return <div className="portal-fields">
  <label>Course title<input name="title" required minLength={2} maxLength={100}/></label>
  {programs.length>1&&<label>Program<select name="program" defaultValue="step">{programs.map(p=><option key={p.slug} value={p.slug}>{p.name}{p.audience?" · "+p.audience:""}</option>)}</select></label>}
  <label>Subject track<select name="track">
   <optgroup label="Existing short-course subjects">{CORE_TRACKS.map(track=><option key={track}>{track}</option>)}</optgroup>
   <optgroup label="GL Bajaj academic subjects">{GL_BAJAJ_TRACKS.map(track=><option key={track}>{track}</option>)}</optgroup>
  </select></label>
  <label>Course category<select name="format"><option value="regular">Regular</option><option value="exclusive">Exclusive</option></select></label>
 </div>;
}

export {CurriculumFields};

export function CatalogueReviewFields(){
 return <fieldset className="faculty-proposal-part">
  <legend>Catalogue details from the submitted PDFs</legend>
  <p>Enter the course information from the documents before approving.</p>
  <label>Course overview<textarea name="summary" required minLength={2} maxLength={800} rows={3}/></label>
  <label>Prerequisites<input name="level" required minLength={2} maxLength={80}/></label>
  <label>Expected final student deliverable<textarea name="outcome" required minLength={2} maxLength={300}/></label>
  <label>Software / tools<input name="tools" required minLength={2} maxLength={250}/></label>
  <CurriculumFields followName="lectureCount"/>
 </fieldset>;
}
