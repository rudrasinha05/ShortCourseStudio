import type {Track} from "./courses";

// Local illustrations only. Course titles/status/prices always come from the
// existing catalogue. Do not infer popularity or ratings from artwork.
const AWS_CLOUD = "faculty-3d7f55c0-8cca-4909-bd92-0406d276a7d7";
const trackArt: Partial<Record<Track,string>> = {
 "Database Management Systems":"sql",
 "Data Analytics":"sql",
 "Data Science":"sql",
 "Business Analytics":"sql",
 "Computer Networks":"networks",
 "C Programming":"programming",
 "Computer Science and Engineering":"programming",
 "Computer Science and Information Technology":"programming",
 "Computer Applications":"programming",
 "Computer Organisation & Architecture":"programming",
 "Theory of Computation":"programming",
 "Artificial Intelligence":"programming",
 "Artificial Intelligence and Machine Learning":"programming",
};

export function courseCardArtwork(slug:string,track:Track):string|undefined {
 const key=slug===AWS_CLOUD?"aws":trackArt[track];
 return key?`/course-art/${key}.webp`:undefined;
}
