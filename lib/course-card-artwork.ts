import type {Track} from "./courses";

// Local illustrations only. Course titles/status/prices always come from the
// existing catalogue. Do not infer popularity or ratings from artwork.
// Distinct course-specific pastel artwork for the live SCS catalogue.
const courseArt: Readonly<Record<string,string>> = {
 "faculty-3d7f55c0-8cca-4909-bd92-0406d276a7d7":"aws-pastel",
 "studio-e6927401-243e-4fba-a7db-b077d84d8ee5":"networks-pastel",
 "studio-f377b64f-dd8f-43e9-a4f5-c5b793c933a8":"sql-pastel",
 "faculty-df9102dc-34e4-48b4-adce-5efcf877b220":"programming-pastel",
};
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

export function courseCardArtwork(slug:string,track:Track,uploaded?:string):string|undefined {
 if(uploaded)return uploaded;
 const key=Object.hasOwn(courseArt,slug)?courseArt[slug]:trackArt[track];
 return key?`/course-art/${key}.webp`:undefined;
}

// Every card shows a picture on its left. A course without its own artwork gets the SCS shield, shown plain on a soft background.
export const courseCardImage=(slug:string,track:Track,uploaded?:string)=>courseCardArtwork(slug,track,uploaded)??"/logo-shield.svg";
