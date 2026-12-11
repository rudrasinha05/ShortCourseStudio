import {actorFor} from "@/lib/admin-controls";
import {db} from "@/lib/enrollment";
import {canWriteReports,flagOn,noStore,reply} from "@/lib/reports-access";
import {approveStatement,issueStatement,parseBps} from "@/lib/reports-insights";

export const dynamic="force-dynamic";
const back=(status:string)=>new Response(null,{status:303,headers:{...noStore,location:"/admin/reports?status="+status+"#statements"}});
const safe=/^[a-z0-9_.-]{1,100}$/i;

// Administrators issue (draft) and approve payout statements. Faculty only read approved ones.
export async function POST(req:Request){
 if(!await flagOn("payout_tds_statements"))return reply(404);
 if(!await canWriteReports(req))return reply(403,"Administrator access is required.");
 const text=await req.text();
 if(text.length>4096)return reply(413);
 const form=new URLSearchParams(text),actor=actorFor(req),intent=form.get("intent");
 if(intent==="approve")return back(await approveStatement(db(),actor,form.get("id")??"")?"statement-approved":"statement-invalid");
 if(intent!=="issue")return reply(400);
 const [facultyId="",slug="",batch=""]=(form.get("assignment")??"").split("|"),bps=parseBps(form.get("tds_percent"));
 if(!safe.test(facultyId)||!safe.test(slug)||!safe.test(batch)||bps===null)return back("statement-invalid");
 const r=await issueStatement(db(),actor,{facultyId,slug,batch,bps});
 return back(r.ok?(r.created?"statement-issued":"statement-exists"):r.error==="nothing"?"statement-nothing":"statement-invalid");
}
