// Form handlers for the Swarm 2 academic extras. Every handler checks its feature flag first (OFF = 404).
import {db} from "./enrollment";
import {flagEnabled,type FlagName} from "./feature-flags";
import {checkRateLimit} from "./rate-limit";
import * as ax from "./academic-extensions";

const common={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
export const plain=(text:string,status:number)=>new Response(text,{status,headers:{...common,"Content-Type":"text/plain; charset=utf-8"}});
export const moved=(path:string)=>new Response(null,{status:303,headers:{...common,Location:path}});

export async function readFormBody(req:Request){
 if(!ax.sameOrigin(req))return {error:plain("This form must be submitted from Short Course Studio.",403)};
 if(!(req.headers.get("content-type")?.toLowerCase().startsWith("application/x-www-form-urlencoded")))return {error:plain("Unsupported content type.",415)};
 const raw=await req.text();
 if(raw.length>12000)return {error:plain("Request too large.",413)};
 return {form:new URLSearchParams(raw)};
}
const flagFor:Record<string,FlagName>={dispute:"marks_dispute",makeup:"makeup_extension","flag-reply":"proctoring_review",feedback:"student_feedback"};
const day=(v:string|null)=>/^[1-5]$/.test(v??"")?v as string:"";

export async function studentPost(req:Request){
 const body=await readFormBody(req);if(body.error)return body.error;
 const f=body.form,intent=f.get("intent")??"",flag=flagFor[intent];
 if(!flag||!await flagEnabled(db(),flag))return plain("Not found.",404);
 const course=f.get("course")??"",owned=await ax.studentOwns(req,course);
 if(!owned)return plain("Not allowed.",403);
 if(!await checkRateLimit(req.headers,{action:"academic-student",subject:owned.studentId,limit:20,ipLimit:30,unknownIpLimit:120})){
  return new Response("Too many requests. Wait a few minutes before trying again.",{status:429,headers:{...common,"Content-Type":"text/plain; charset=utf-8","Retry-After":"900"}});
 }
 const d=day(f.get("day")),base=d?"/student/assessment?course="+encodeURIComponent(course)+"&day="+d:"/student?view=courses&course="+encodeURIComponent(course);
 const go=(code:string,path=base)=>moved(path+(path.includes("?")?"&":"?")+"notice="+code+"#academic-extras");
 if(intent==="dispute"){
  const r=await ax.raiseDispute(course,Number(d),f.get("question")??"",f.get("note")??"");
  return go("dispute-"+r);
 }
 if(intent==="makeup"){
  const r=await ax.requestMakeup(course,f.get("kind")??"",d,f.get("reason")??"",f.get("until")??"");
  return go("makeup-"+r);
 }
 if(intent==="flag-reply"){
  const r=await ax.replyFlagReview(course,f.get("review")??"",f.get("reply")??"");
  return go("reply-"+r);
 }
 const r=await ax.submitFeedback(course,owned.app.slug,owned.app.batch,f.get("rating")??"",f.get("pace")??"",f.get("comment")??"");
 return moved("/student/feedback?course="+encodeURIComponent(course)+"&notice=feedback-"+r);
}

const deskBase={admin:"/admin/academic",staff:"/staff/academic",faculty:"/faculty/academic"} as const;
const deskFlag:Record<string,FlagName>={"dispute-resolve":"marks_dispute","flag-open":"proctoring_review","flag-decide":"proctoring_review","makeup-decide":"makeup_extension",adjust:"question_void_rescore",cert:"certificate_lifecycle"};

export async function deskPost(req:Request,kind:ax.Desk["kind"]){
 const body=await readFormBody(req);if(body.error)return body.error;
 const f=body.form,intent=f.get("intent")??"",flag=deskFlag[intent];
 if(!flag||!await flagEnabled(db(),flag))return plain("Not found.",404);
 const desk=await ax.deskFor(req.headers,kind);
 if(!desk)return plain("Not allowed.",403);
 const id=f.get("id")??"";
 let result:string;
 if(intent==="dispute-resolve")result=await ax.resolveDispute(desk,id,f.get("decision")??"",f.get("note")??"");
 else if(intent==="flag-open")result=await ax.openFlagReview(desk,f.get("application")??"",Number(f.get("day")));
 else if(intent==="flag-decide")result=await ax.decideFlagReview(desk,id,f.get("decision")??"",f.get("note")??"");
 else if(intent==="makeup-decide")result=await ax.decideMakeup(desk,id,f.get("decision")??"",f.get("note")??"");
 else if(intent==="adjust"){
  const r=await ax.adjustQuestion(desk,f.get("slug")??"",f.get("batch")??"",Number(f.get("day")),f.get("question")??"",f.get("action")??"",f.get("answer")??"",f.get("reason")??"");
  result=typeof r==="string"?r:"saved";
 }else result=await ax.certificateStateAction(desk,f.get("application")??"",f.get("action")??"",f.get("reason")??"",f.get("name")??"");
 if(result==="denied")return plain("Not allowed.",403);
 return moved(deskBase[kind]+"?notice="+encodeURIComponent(intent+"-"+result));
}
