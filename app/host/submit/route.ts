import {approvedFormOrigin} from "@/lib/same-origin-form";
import {saveEnquiry} from "@/lib/institution-enquiries";

export const dynamic="force-dynamic";
const go=(path:string)=>new Response(null,{status:303,headers:{location:path,"cache-control":"private, no-store"}});

// Public enquiry from an institution that wants to host a program.
export async function POST(req:Request){
 if(!approvedFormOrigin(req))return new Response("This form must be submitted from Short Course Studio.",{status:403});
 if(Number(req.headers.get("content-length")??0)>262144)return new Response("This form is too large.",{status:413});
 let f:FormData;
 try{f=await req.formData();}catch{return go("/host?status=invalid#enquiry");}
 const val=(k:string)=>{const v=f.get(k);return typeof v==="string"?v:"";};
 // Hidden field that real visitors leave empty. Pretend success to bots.
 if(val("website"))return go("/host?status=sent#enquiry");
 const r=await saveEnquiry({institution:val("institution"),kind:val("kind"),person:val("person"),role:val("role"),email:val("email"),phone:val("phone"),city:val("city"),audience:val("audience"),expectedStudents:val("expectedStudents"),message:val("message")});
 return go("/host?status="+(r==="ok"?"sent":r)+"#enquiry");
}
