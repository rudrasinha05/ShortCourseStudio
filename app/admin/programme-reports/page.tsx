import "../s3-admin.css";
import {ProgrammeReportsView} from "./programme-reports-view";

export const dynamic="force-dynamic";
export const metadata={title:"Programme reports",robots:{index:false,follow:false},referrer:"same-origin" as const};
export default function AdminProgrammeReports({searchParams}:{searchParams:Parameters<typeof ProgrammeReportsView>[0]["searchParams"]}){
 return <div className="s3a-reports-wrap"><ProgrammeReportsView searchParams={searchParams} base="/admin/programme-reports"/></div>;
}
