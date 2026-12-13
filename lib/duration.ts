// Course length is set per course by the faculty submission form (total hours / number of days) and approved by admin.
// Until a course has an approved duration, never promise a fixed length: show this neutral label instead.
export const DURATION_PENDING="Duration set by instructor";
export function durationText(course?:object|null):string{
 const d=(course as {duration?:unknown}|null|undefined)?.duration;
 return typeof d==="string"&&d.trim()?d.trim():DURATION_PENDING;
}
