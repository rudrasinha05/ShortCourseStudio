import {approvedFormOrigin} from "@/lib/same-origin-form";
import {registerExpert} from "@/lib/expert";
import {checkRateLimit} from "@/lib/rate-limit";

export const dynamic="force-dynamic";
const go=(path:string)=>new Response(null,{status:303,headers:{location:path,"cache-control":"private, no-store"}});

// Public-by-link registration of an external expert. Creates a review record only; nothing is published.
export async function POST(req:Request){
 if(!approvedFormOrigin(req))return new Response("This form must be submitted from Short Course Studio.",{status:403});
 if(Number(req.headers.get("content-length")??0)>262144)return new Response("This form is too large.",{status:413});
 let f:FormData;
 try{f=await req.formData();}catch{return go("/experts/register?status=invalid");}
 const val=(k:string)=>{const v=f.get(k);return typeof v==="string"?v:"";};
 if(val("website"))return go("/experts/register?status=sent");
 if(!await checkRateLimit(req.headers,{action:"expert-register",subject:val("email").trim().toLowerCase().slice(0,254),limit:3,ipLimit:10,unknownIpLimit:30,windowMs:3_600_000}))return go("/experts/register?status=limit");
 const r=await registerExpert({name:val("name"),phone:val("phone"),email:val("email"),organisation:val("organisation"),designation:val("designation"),qualification:val("qualification"),experience:val("experience"),expertise:val("expertise"),category:val("category"),availability:val("availability"),portfolioUrl:val("portfolio"),declaration:val("declaration")});
 return go("/experts/register?status="+(r.ok?"sent":r.error));
}
