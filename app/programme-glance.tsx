import {ArrowDownToLine,ArrowRight,CalendarDays,Clock3,GraduationCap,ClipboardCheck} from "lucide-react";

const facts=[
 {icon:GraduationCap,kicker:"WHO CAN JOIN",title:"Open to all disciplines",body:"For students and professionals looking to build practical skills."},
 {icon:Clock3,kicker:"COURSE DURATION",title:"5 days · 15 hours",body:"3 hours daily of teaching, guided practice and review."},
 {icon:CalendarDays,kicker:"LEARNING SCHEDULE",title:"Batch-wise dates & venue",body:"Check the course plan for dates and delivery mode."},
 {icon:ClipboardCheck,kicker:"REGISTRATION",title:"Apply when batches open",body:"Choose your course and apply once its batch is announced and open."},
];
export function ProgrammeGlance({brochure}:{brochure:string}){
 return <aside className="programme-glance" aria-labelledby="programme-glance-title" style={{gap:20,borderTop:"3px solid #235a94",background:"linear-gradient(145deg,#fff 60%,#edf4fb)"}}>
   <div className="glance-header"><div><span className="eyebrow">YOUR LEARNING JOURNEY</span><h2 id="programme-glance-title">Programme at a glance</h2><p style={{margin:"6px 0 0",color:"#475569",fontSize:14}}>Focused short courses. Guided practice. A clear path from registration to learning.</p></div><a className="btn secondary" href={brochure} target="_blank" rel="noopener noreferrer">Programme brochure <ArrowDownToLine size={16} aria-hidden="true"/></a></div>
   <dl className="glance-facts" style={{gap:12}}>{facts.map(({icon:Icon,kicker,title,body})=><div key={title} style={{background:"#fff",padding:15,boxShadow:"0 2px 8px rgba(23,59,96,.04)"}}><span className="glance-icon" aria-hidden="true" style={{width:40,height:40,marginBottom:12}}><Icon size={21}/></span><span style={{display:"block",fontSize:10,fontWeight:800,letterSpacing:".08em",color:"#42648a",marginBottom:5}}>{kicker}</span><dt style={{fontSize:16,lineHeight:1.35}}>{title}</dt><dd style={{marginTop:6}}>{body}</dd></div>)}</dl>
   <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:12,borderTop:"1px solid #d7e3ef",paddingTop:14}}><span style={{fontSize:13,color:"#475569"}}>Find a course that matches your interests and learning goals.</span><a className="btn primary" href="#courses">Explore courses <ArrowRight size={16} aria-hidden="true"/></a></div>
 </aside>;
}
