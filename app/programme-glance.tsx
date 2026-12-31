import {ArrowDownToLine,ArrowRight,CalendarDays,Clock3,GraduationCap,ClipboardCheck} from "lucide-react";

const facts=[
 {icon:GraduationCap,kicker:"WHO CAN JOIN",title:"Open to all disciplines",body:"For students and professionals looking to build practical skills."},
 {icon:Clock3,kicker:"COURSE DURATION",title:"Set by instructor",body:"Each course page shows its own length and daily schedule."},
 {icon:CalendarDays,kicker:"LEARNING SCHEDULE",title:"Batch-wise dates & venue",body:"Check the course plan for dates and delivery mode."},
 {icon:ClipboardCheck,kicker:"REGISTRATION",title:"Apply when batches open",body:"Choose your course and apply once its batch is announced and open."},
];
export function ProgrammeGlance({brochure}:{brochure:string}){
 return <aside className="programme-glance" aria-labelledby="programme-glance-title">
   <div className="glance-header"><div><span className="eyebrow">YOUR LEARNING JOURNEY</span><h2 id="programme-glance-title">Programme at a glance</h2><p className="glance-subtitle">Focused short courses. Guided practice. A clear path from registration to learning.</p></div><a className="btn secondary" href={brochure} target="_blank" rel="noopener noreferrer">Programme brochure <ArrowDownToLine size={16} aria-hidden="true"/></a></div>
   <dl className="glance-facts">{facts.map(({icon:Icon,kicker,title,body})=><div className="glance-card" key={title}><dt><span className="glance-icon" aria-hidden="true"><Icon size={21}/></span><span className="glance-kicker">{kicker}</span><span className="glance-term">{title}</span></dt><dd>{body}</dd></div>)}</dl>
   <div className="glance-footer"><span>Find a course that matches your interests and learning goals.</span><a className="btn primary" href="/courses">Explore courses <ArrowRight size={16} aria-hidden="true"/></a></div>
 </aside>;
}
