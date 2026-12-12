import "@/app/s3-faculty-staff.css";
import {ReportsView} from "@/app/admin/reports/reports-view";

export const dynamic="force-dynamic";
export const metadata={title:"Reports",robots:{index:false,follow:false},referrer:"same-origin" as const};
// Read-only reports for reports and finance staff. Staff portal sessions only reach paths under /staff.
export default function StaffReports({searchParams}:{searchParams:Parameters<typeof ReportsView>[0]["searchParams"]}){
 return <ReportsView searchParams={searchParams} base="/staff/reports"/>;
}
