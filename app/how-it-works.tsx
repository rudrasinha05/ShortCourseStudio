import {ArrowRight,Award,BookOpenCheck,MonitorPlay,UserPlus} from "lucide-react";

const steps=[
 {icon:BookOpenCheck,kicker:"STEP 1",title:"Pick a course",body:"Read the syllabus, level, tools and fee on each course page."},
 {icon:UserPlus,kicker:"STEP 2",title:"Apply when the batch opens",body:"Apply online and pay the fee. You are told as soon as your seat is confirmed."},
 {icon:MonitorPlay,kicker:"STEP 3",title:"Attend live classes",body:"Learn live with your instructor and check your progress with tests along the way."},
 {icon:Award,kicker:"STEP 4",title:"Finish and get certified",body:"Clear the final assessment and get a certificate anyone can verify online."},
];
/** Home page: how a student goes from choosing a course to a verifiable certificate. */
export function HowItWorks(){
 return <aside className="programme-glance" aria-labelledby="how-it-works-title">
  <div className="glance-header"><div><span className="eyebrow">HOW IT WORKS</span><h2 id="how-it-works-title">From first click to certificate</h2><p className="glance-subtitle">Four simple steps, the same for every program.</p></div></div>
  <dl className="glance-facts">{steps.map(({icon:Icon,kicker,title,body})=><div className="glance-card" key={title}><dt><span className="glance-icon" aria-hidden="true"><Icon size={21}/></span><span className="glance-kicker">{kicker}</span><span className="glance-term">{title}</span></dt><dd>{body}</dd></div>)}</dl>
  <div className="glance-footer"><span>Find a course that matches your interests and learning goals.</span><a className="btn primary" href="/courses">Explore courses <ArrowRight size={16} aria-hidden="true"/></a></div>
 </aside>;
}
