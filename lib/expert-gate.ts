// One SQL fragment shared by every place that can attach faculty to a course or batch.
// An expert (someone with an expert_profiles row) may only be assigned while approved.
// Faculty without an expert_profiles row (existing STEP faculty) are never affected.
/** `col` is a trusted column expression such as "f.id" or "faculty_profiles.id", never user input. */
export const expertOkSql=(col:string)=>"NOT EXISTS (SELECT 1 FROM expert_profiles ep WHERE ep.faculty_id="+col+" AND ep.review_status<>'approved')";
