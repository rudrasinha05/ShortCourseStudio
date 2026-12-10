import {authorizedAdmin,cfg,db} from "@/lib/enrollment";
export const dynamic="force-dynamic";
const responseHeaders={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
type Context={params:Promise<{student:string}>};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const deny=(status:number)=>new Response(null,{status,headers:responseHeaders});
export async function GET(req:Request,{params}:Context){
 if(!await authorizedAdmin(req))return deny(403);
 const {student}=await params;if(!uuid.test(student))return deny(404);
 const profile=await db().prepare("SELECT college_id_key FROM student_onboarding WHERE student_id=? AND college_type='glbajaj' AND college_id_key<>''").bind(student).first<{college_id_key:string}>();
 if(!profile||!cfg.BUCKET)return deny(404);
 const file=await cfg.BUCKET.get(profile.college_id_key);
 if(!file)return deny(404);
 const type=file.httpMetadata?.contentType;
 if(!type||!["image/jpeg","image/png","image/webp","application/pdf"].includes(type))return deny(415);
 return new Response(file.body,{headers:{...responseHeaders,"Content-Security-Policy":"sandbox","Content-Type":type,"Content-Disposition":'inline; filename="college-id"'}});
}
export async function POST(req:Request,{params}:Context){
 if(!await authorizedAdmin(req))return deny(403);
 const origin=req.headers.get("origin"),site=req.headers.get("sec-fetch-site");
 if(site==="cross-site"||(origin!==new URL(req.url).origin&&((origin!==null&&origin!=="null")||site!=="same-origin")))return deny(403);
 const {student}=await params;if(!uuid.test(student))return deny(404);
 if(req.headers.get("content-type")?.split(";")[0]!=="application/x-www-form-urlencoded")return deny(415);
 if(Number(req.headers.get("content-length")??0)>2048)return deny(413);
 const raw=await req.text();if(raw.length>2048)return deny(413);
 const decision=new URLSearchParams(raw).get("decision");
 if(decision!=="verify"&&decision!=="reject")return deny(400);
 const next=decision==="verify"?"verified":"rejected";
 const current=await db().prepare("SELECT college_id_key,id_status FROM student_onboarding WHERE student_id=? AND college_type='glbajaj'").bind(student).first<{college_id_key:string;id_status:string}>();
 if(!current||!current.college_id_key||current.id_status!=="pending"||!cfg.BUCKET||!await cfg.BUCKET.head(current.college_id_key))return deny(409);
 const updated=await db().prepare("UPDATE student_onboarding SET id_status=?,reviewed_at=? WHERE student_id=? AND college_type='glbajaj' AND id_status='pending' AND college_id_key=?")
 .bind(next,new Date().toISOString(),student,current.college_id_key).run();
 if(updated.meta.changes!==1)return deny(409);
 const actor=req.headers.get("oai-authenticated-user-email")?.trim().toLowerCase()||"Admin portal";
 await db().prepare("INSERT INTO admin_audit(actor,action,target,created_at) VALUES (?,?,?,?)").bind(actor,next==="verified"?"verify college ID":"reject college ID",student,new Date().toISOString()).run();
 return new Response(null,{status:303,headers:{...responseHeaders,location:"/admin/college-ids?status="+next}});
}
