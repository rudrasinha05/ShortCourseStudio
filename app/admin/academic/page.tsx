import "../s3-admin.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {AcademicDesk,deskEnabled} from "@/app/academic-desk";
import {deskFor} from "@/lib/academic-extensions";
export const dynamic="force-dynamic";
export const metadata={title:"Academic desk",robots:{index:false,follow:false}};

export default async function Page({searchParams}:{searchParams:Promise<{notice?:string}>}){
 const [h,p]=await Promise.all([headers(),searchParams]),desk=await deskFor(h,"admin");
 if(!desk)redirect("/admin/login");
 if(!await deskEnabled())notFound();
 return <div className="s3a-academic-wrap"><AcademicDesk desk={desk} kind="admin" notice={typeof p.notice==="string"?p.notice:undefined}/></div>;
}