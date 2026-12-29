import "@/app/s3-faculty-staff.css";
import {ProgrammeReportsView} from "@/app/admin/programme-reports/programme-reports-view";

export const dynamic="force-dynamic";
export const metadata={title:"Programme reports",robots:{index:false,follow:false},referrer:"same-origin" as const};
// Finance staff and programme coordinators. The backend limits a coordinator to their own programme.
export default function StaffProgrammeReports({searchParams}:{searchParams:Parameters<typeof ProgrammeReportsView>[0]["searchParams"]}){
 return <ProgrammeReportsView searchParams={searchParams} base="/staff/programme-reports"/>;
}
