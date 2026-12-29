import {readFormBody,moved,plain} from "@/lib/academic-actions";
import {facultyIdentity} from "@/lib/faculty-auth";
import {facultyFor} from "@/lib/portals";
import {checkRateLimit} from "@/lib/rate-limit";
import {resubmitExpert,reviseExpertProposal,submitExpertProposal,type ProposalInput} from "@/lib/expert";

export const dynamic="force-dynamic";
const proposalInput=(f:URLSearchParams):ProposalInput=>({title:f.get("title")??"",track:f.get("track")??"",description:f.get("description")??"",objectives:f.get("objectives")??"",curriculum:f.get("curriculum")??"",duration:f.get("duration")??"",delivery:f.get("delivery")??"",prerequisites:f.get("prerequisites")??"",assessment:f.get("assessment")??"",proposedDates:f.get("proposedDates")??"",price:f.get("price")??"",links:f.get("links")??"",tools:f.get("tools")??""});

// Signed-in expert: answer a review request, submit a course proposal, or revise one. Faculty only, enforced here.
export async function POST(req:Request){
 const body=await readFormBody(req);if(body.error)return body.error;
 const user=await facultyIdentity(req.headers);
 const faculty=user?await facultyFor(user):null;
 if(!faculty)return plain("Not allowed.",403);
 if(!await checkRateLimit(req.headers,{action:"expert-portal",subject:faculty.id,limit:20,ipLimit:60,unknownIpLimit:120}))return plain("Too many requests. Wait a few minutes before trying again.",429);
 const f=body.form,op=f.get("op")??"";
 const back=(notice:string)=>moved("/faculty/expert?notice="+encodeURIComponent(notice));
 if(op==="resubmit"){
  const r=await resubmitExpert(faculty.id,{name:f.get("name")??"",phone:f.get("phone")??"",email:faculty.email,organisation:f.get("organisation")??"",designation:f.get("designation")??"",qualification:f.get("qualification")??"",experience:f.get("experience")??"",expertise:f.get("expertise")??"",category:f.get("category")??"",availability:f.get("availability")??"",portfolioUrl:f.get("portfolio")??"",declaration:f.get("declaration")??""},f.get("reply")??"");
  return back(r==="saved"?"resubmitted":r);
 }
 if(op==="proposal"){const r=await submitExpertProposal(faculty,proposalInput(f));return back(r.ok?"proposal-sent":r.error==="not-approved"?"proposal-not-approved":"proposal-invalid");}
 if(op==="revise"){const r=await reviseExpertProposal(faculty,f.get("id")??"",proposalInput(f),f.get("reply")??"");return back(r==="saved"?"proposal-revised":"proposal-"+r);}
 return back("invalid");
}
