import "@/app/s3-faculty-staff.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {AcademicDesk,deskEnabled} from "@/app/academic-desk";
import {deskFor} from "@/lib/academic-extensions";
export const dynamic="force-dynamic";
export const metadata={title:"Academic desk",robots:{index:false,follow:false}};

export default async function Page({searchParams}:{searchParams:Promise<{notice?:string}>}){
 const [h,p]=await Promise.all([headers(),searchParams]),desk=await deskFor(h,"staff");
 if(!desk)redirect("/staff");
 if(!await deskEnabled())notFound();
 return <div className="k-fs-academic-scope" data-desk-role="staff"><AcademicDesk desk={desk} kind="staff" notice={typeof p.notice==="string"?p.notice:undefined}/></div>;
}
