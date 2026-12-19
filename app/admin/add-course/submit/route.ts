import {actorFor,audit} from "@/lib/admin-controls";
import {authorizedAdmin,db} from "@/lib/enrollment";
import {approvedFormOrigin} from "@/lib/same-origin-form";
import {proposalSlug,reviewProposal,submitProposal,type Faculty} from "@/lib/portals";

export const dynamic="force-dynamic";
const go=(path:string)=>new Response(null,{status:303,headers:{location:path,"cache-control":"private, no-store"}});

// Admin only. Saves a completed Faculty Course Submission Form and approves it in one step.
export async function POST(req:Request){
 if(!approvedFormOrigin(req)||!await authorizedAdmin(req))return new Response("Administrator access is required.",{status:403});
 let f:FormData;
 try{f=await req.formData();}catch{return go("/admin/add-course?status=invalid");}
 const val=(k:string)=>{const v=f.get(k==="lectureCount"?"daysCount":k);return typeof v==="string"?v:"";};
 const file=(k:string)=>{const v=f.get(k);return v instanceof File&&v.size>0?v:undefined;};
 const email=val("email").trim().toLowerCase(),name=val("facultyName").trim();
 if(!/^[^@\s]+@[^@\s]+$/.test(email)||!name)return go("/admin/add-course?status=invalid");
 // The faculty only needs a profile row; no faculty login is required for admin-entered courses.
 await db().prepare("INSERT INTO faculty_profiles (id,email,name,department,designation,qualification,created_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(email) DO UPDATE SET active=1").bind(crypto.randomUUID(),email,name.slice(0,100),"Short Course Studio","Faculty",val("qualification").trim().slice(0,150),new Date().toISOString()).run();
 const faculty=await db().prepare("SELECT * FROM faculty_profiles WHERE lower(email)=? AND active=1").bind(email).first<Faculty>();
 if(!faculty)return go("/admin/add-course?status=failed");
 const id=await submitProposal(faculty,val,file("syllabus"),undefined,file("assignmentsPdf"));
 if(!id)return go("/admin/add-course?status=invalid");
 if(!await reviewProposal(id,"approved",val))return go("/admin/add-course?status=failed");
 await audit(actorFor(req),"course added from submission form",proposalSlug(id));
 return go("/admin?course="+proposalSlug(id)+"&view=syllabus");
}
