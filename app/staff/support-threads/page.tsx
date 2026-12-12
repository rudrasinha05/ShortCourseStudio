import "@/app/s3-faculty-staff.css";
import SupportThreads from "@/app/admin/support-threads/page";
export const dynamic="force-dynamic";
export const metadata={title:"Support threads",robots:{index:false,follow:false},referrer:"same-origin" as const};
export default function StaffSupportThreads(props:Parameters<typeof SupportThreads>[0]){
 return <SupportThreads {...props}/>;
}
