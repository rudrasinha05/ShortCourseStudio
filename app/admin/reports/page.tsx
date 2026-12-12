import "../s3-admin.css";
import {ReportsView} from "./reports-view";

export const dynamic="force-dynamic";
export const metadata={title:"Reports and insights",robots:{index:false,follow:false},referrer:"same-origin" as const};
export default function AdminReports({searchParams}:{searchParams:Parameters<typeof ReportsView>[0]["searchParams"]}){
 return <div className="s3a-reports-wrap"><ReportsView searchParams={searchParams} base="/admin/reports"/></div>;
}
