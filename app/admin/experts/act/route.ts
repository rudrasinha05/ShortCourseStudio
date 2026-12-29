import {readFormBody,moved,plain} from "@/lib/academic-actions";
import {checkRateLimit} from "@/lib/rate-limit";
import {decideExpertProposal,expertReviewer,reviewExpert,setDemoRequired} from "@/lib/expert";

export const dynamic="force-dynamic";

// Expert review desk actions. Reviewer = owner/admin, or staff with the expert_reviewer role. Checked here, not only in the page.
export async function POST(req:Request){
 const body=await readFormBody(req);if(body.error)return body.error;
 const actor=await expertReviewer(req);
 if(!actor)return plain("Expert reviewer access is required.",403);
 if(!await checkRateLimit(req.headers,{action:"expert-review",subject:actor,limit:60,ipLimit:120,unknownIpLimit:240}))return plain("Too many requests. Wait a few minutes.",429);
 const f=body.form,op=f.get("op")??"",id=f.get("id")??"";
 const open=(notice:string,faculty?:string)=>moved("/admin/experts?"+(faculty?"expert="+encodeURIComponent(faculty)+"&":"")+"notice="+encodeURIComponent(notice));
 if(op==="review"){const r=await reviewExpert(actor,id,f.get("to")??"",f.get("comment")??"",f.get("demoDone")==="yes");return open(r,id);}
 if(op==="demo"){const r=await setDemoRequired(actor,id,f.get("on")==="yes");return open(r,id);}
 if(op==="proposal"){const r=await decideExpertProposal(actor,f.get("proposal")??"",f.get("decision")??"",f.get("comment")??"");return open("proposal-"+r,id);}
 return open("invalid",id);
}
