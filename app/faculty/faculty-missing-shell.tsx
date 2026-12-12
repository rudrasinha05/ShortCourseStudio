import "@/app/academic-extras.css";
import {Frame} from "@/app/ui";
import type {ReactNode} from "react";

const links=[["/faculty/invite","Invites"],["/faculty/agreement","Agreement"],["/faculty/live","Live classes"],["/faculty/flags","Proctoring flags"],["/faculty/disputes","Marks questions"],["/faculty/feedback","Feedback"]] as const;

export const noticeMessages:Record<string,string>={
 saved:"Saved.",already:"Nothing changed. This was already done.",invalid:"Please check the form and try again.",
 unavailable:"This batch is already assigned to someone else.","name-mismatch":"Type your name exactly as it appears on your faculty profile.",
};
export const noticeText=(code?:string)=>{
 if(!code)return "";
 const key=code.slice(code.lastIndexOf("-")+1);
 return Object.hasOwn(noticeMessages,key)?noticeMessages[key]:"";
};

export function FacultyShell({title,notice,children}:{title:string;notice?:string;children:ReactNode}){
 const message=noticeText(notice);
 return <Frame portalHeader={{role:"Faculty",path:"/faculty",signedIn:true}}><div className="wrap portal admin-shell ax-stack">
  <a className="textlink" href="/faculty">Back to Faculty</a>
  <nav aria-label="Faculty tools" className="ax-inline">{links.map(([h,l])=><a key={h} className="textlink" href={h}>{l}</a>)}</nav>
  <h1>{title}</h1>
  {message&&<p role="status" className="ax-note">{message}</p>}
  {children}
 </div></Frame>;
}
