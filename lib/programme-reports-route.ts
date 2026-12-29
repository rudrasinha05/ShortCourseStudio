import {db} from "./enrollment";
import {noStore,reply} from "./reports-access";
import {parseFilters,programmeReport,reportCsv,reportScope} from "./programme-reports";

/** CSV download shared by the admin and staff routes. The same scope rules as the page apply. */
export async function programmeReportCsv(req:Request){
 const scope=await reportScope(req.headers,req);
 if(!scope)return reply(403,"Access denied.");
 const f=parseFilters(Object.fromEntries(new URL(req.url).searchParams));
 const r=await programmeReport(db(),scope,f);
 return new Response("\ufeff"+reportCsv(r,f),{status:200,headers:{...noStore,"content-type":"text/csv; charset=utf-8","content-disposition":"attachment; filename=\"programme-report.csv\""}});
}
