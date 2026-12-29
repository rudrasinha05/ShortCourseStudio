import "@/app/s3-faculty-staff.css";
import Programmes,{metadata as programmesMetadata} from "@/app/admin/programmes/page";
export const dynamic="force-dynamic";
export const metadata=programmesMetadata;
export default function StaffProgrammes(props:Parameters<typeof Programmes>[0]){
 return <Programmes {...props}/>;
}
