import {actorFor} from "@/lib/admin-controls";
import {db} from "@/lib/enrollment";
import {canViewReports,canWriteReports,flagOn,noStore,reply} from "@/lib/reports-access";
import {reconciliation,reconciliationCsv,saveReconciliation,todayIst,validDay} from "@/lib/reports-insights";

export const dynamic="force-dynamic";

// CSV download for one IST day. Administrators and reports or finance staff only.
export async function GET(req:Request){
 if(!await flagOn("reports_insights"))return reply(404);
 if(!await canViewReports(req))return reply(403,"Access denied.");
 const day=new URL(req.url).searchParams.get("date")||todayIst();
 if(!validDay(day))return reply(400,"Use a date like 2026-01-31.");
 const {totals,lines}=await reconciliation(db(),day);
 return new Response(reconciliationCsv(totals,lines),{status:200,headers:{...noStore,"content-type":"text/csv; charset=utf-8","content-disposition":"attachment; filename=\"reconciliation-"+day+".csv\""}});
}

// Saves a snapshot of the day. Repeating it for the same day updates the same row.
export async function POST(req:Request){
 if(!await flagOn("reports_insights"))return reply(404);
 if(!await canWriteReports(req))return reply(403,"Administrator access is required.");
 const form=new URLSearchParams(await req.text());
 const day=form.get("date")??"";
 if(!validDay(day))return new Response(null,{status:303,headers:{...noStore,location:"/admin/reports?status=bad-date"}});
 await saveReconciliation(db(),actorFor(req),day);
 return new Response(null,{status:303,headers:{...noStore,location:"/admin/reports?status=recon-saved&date="+day}});
}
