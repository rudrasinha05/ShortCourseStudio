import "@/app/academic-extras.css";
import "@/app/s3-faculty-staff.css";
import "@/app/swarm4-ops.css";
import {Frame} from "@/app/ui";
import type {ReactNode} from "react";
import {db} from "@/lib/enrollment";
import {readFlags,type FlagName} from "@/lib/feature-flags";

// Each of these pages answers 404 until its feature flag is on, so the link is only shown when it will open.
const links:readonly (readonly [string,string,FlagName|null])[]=[["/faculty/invite","Invites","faculty_invites"],["/faculty/agreement","Agreement","faculty_agreement"],["/faculty/live","Live classes",null],["/faculty/flags","Proctoring flags","proctoring_review"],["/faculty/disputes","Marks questions","marks_dispute"],["/faculty/feedback","Feedback","student_feedback"]];

const extraLinks:readonly (readonly [FlagName,string,string])[]=[["conduct_reports","/faculty/concerns","Concerns"],["backup_class_link","/faculty/backup-links","Backup links"],["test_preview","/faculty/test-preview","Test preview"],["office_hours","/faculty/office-hours","Office hours"],["final_result_link","/faculty/final-results","Final results"]];

export const noticeMessages:Record<string,string>={
 saved:"Saved.",already:"Nothing changed. This was already done.",invalid:"Please check the form and try again.",
 unavailable:"This batch is already assigned to someone else.","name-mismatch":"Type your name exactly as it appears on your faculty profile.",
};
export const noticeText=(code?:string)=>{
 if(!code)return "";
 const key=code.slice(code.lastIndexOf("-")+1);
 return Object.hasOwn(noticeMessages,key)?noticeMessages[key]:"";
};

export async function FacultyShell({title,subtitle,badge,active,notice,children}:{title:string;subtitle?:string;badge?:string;active?:string;notice?:string;children:ReactNode}){
 const message=noticeText(notice);
 const flags=await readFlags(db()).catch(()=>null);
 const nav:readonly (readonly [string,string])[]=[...links.filter(([,,f])=>f===null||flags?.[f]===true).map(([h,l])=>[h,l] as const),...extraLinks.filter(([f])=>flags?.[f]===true).map(([,h,l])=>[h,l] as const)];
 const isError=!!notice&&(notice.endsWith("invalid")||notice.endsWith("unavailable")||notice.endsWith("name-mismatch"));
 return <Frame portalHeader={{role:"Faculty",path:active??"/faculty",signedIn:true}}><div className="wrap portal admin-shell k-fs-academic-scope ax-stack">
  <div className="k-fs-back-row">
   <a className="textlink" href="/faculty">← Back to Faculty</a>
  </div>
  <nav aria-label="Faculty tools" className="admin-tabs">{nav.map(([h,l])=><a key={h} href={h} aria-current={active===h?"page":undefined}>{l}</a>)}</nav>
  <header className="k-fs-page-head">
   <div>
    <span className="eyebrow">Faculty workspace</span>
    <h1>{title}</h1>
    {subtitle&&<p className="k-fs-sub">{subtitle}</p>}
   </div>
   {badge&&<span className="k-fs-chip">{badge}</span>}
  </header>
  {message&&<p role="status" className={isError?"error":"ax-note"}>{message}</p>}
  {children}
 </div></Frame>;
}
