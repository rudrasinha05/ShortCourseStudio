import {deskEnabled} from "@/app/academic-desk";

const where={admin:"/admin/academic",staff:"/staff/academic",faculty:"/faculty/academic"} as const;
// Entry point to the academic desk. Renders nothing while every academic flag is OFF.
export async function AcademicLink({kind}:{kind:keyof typeof where}){
 if(!await deskEnabled())return null;
 return <p><a className="btn secondary" href={where[kind]}>Academic desk</a></p>;
}
