import "@/app/s3-faculty-staff.css";
import BatchOps,{metadata as batchOpsMetadata} from "@/app/admin/batch-ops/page";
export const dynamic="force-dynamic";
export const metadata=batchOpsMetadata;
export default function StaffBatchOps(props:Parameters<typeof BatchOps>[0]){
 return <BatchOps {...props}/>;
}
