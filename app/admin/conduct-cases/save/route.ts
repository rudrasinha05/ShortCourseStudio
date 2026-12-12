import {db,isPortalAdmin} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {checkRateLimit} from "@/lib/rate-limit";
import {approvedFormOrigin} from "@/lib/same-origin-form";
import {openConductCase} from "@/lib/conduct-cases";

export const dynamic="force-dynamic";
const common={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const go=(s:string)=>new Response(null,{status:303,headers:{...common,Location:"/admin/conduct-cases?status="+s}});

export async function POST(req:Request){
 if(!await flagEnabled(db(),"conduct_cases"))return new Response("Not found.",{status:404,headers:common});
 if(!approvedFormOrigin(req))return new Response("Invalid request origin.",{status:403,headers:common});
 if(!isPortalAdmin(req.headers))return new Response("Administrator access is required.",{status:403,headers:common});
 if(!(req.headers.get("content-type")?.toLowerCase().startsWith("application/x-www-form-urlencoded")))return new Response("Unsupported content type.",{status:415,headers:common});
 const actor=req.headers.get("oai-authenticated-user-email")?.trim().toLowerCase()||"admin";
 if(!await checkRateLimit(req.headers,{action:"conduct-cases",subject:actor,limit:30,ipLimit:60,unknownIpLimit:120}))return go("rate");
 const raw=await req.text();
 if(raw.length>8192)return new Response("Request too large.",{status:413,headers:common});
 const f=new URLSearchParams(raw);
 const r=await openConductCase(actor,{kind:f.get("kind")??"",subject:f.get("subject")??"",summary:f.get("summary")??""});
 return go(r.ok?"opened":"invalid");
}
