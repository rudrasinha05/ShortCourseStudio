import {BookOpen,Compass,LayoutDashboard,LifeBuoy,ClipboardList,Heart} from "lucide-react";

export const studentSections=[
 {id:"overview",label:"Overview",description:"Your learning progress and next steps.",icon:LayoutDashboard},
 {id:"courses",label:"My courses",description:"Class links, materials and certificates for your enrolled courses.",icon:BookOpen},
 {id:"applications",label:"Applications",description:"Manage applications and check payment status.",icon:ClipboardList},
 {id:"explore",label:"Explore courses",description:"Find related courses and recommended next steps.",icon:Compass},
 {id:"wishlist",label:"Wishlist",description:"Find the courses you saved for later.",icon:Heart},
 {id:"support",label:"Help & support",description:"Send a question about your application to the organiser.",icon:LifeBuoy},
] as const;
export type StudentView=typeof studentSections[number]["id"];
export const studentUrl=(view:StudentView)=>view==="overview"?"/student":"/student?view="+view;
