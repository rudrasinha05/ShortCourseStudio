import {db} from "./enrollment";

// External experts (people with an expert_profiles row) stay internal: their name, organisation, qualification and photo
// are never shown on public pages or served from the public photo URL. STEP faculty have no such row and are unaffected.
export async function isExternalExpert(facultyId:string|undefined|null):Promise<boolean>{
 if(!facultyId)return false;
 try{return !!await db().prepare("SELECT 1 AS x FROM expert_profiles WHERE faculty_id=?").bind(facultyId).first();}
 catch{return false;}
}
