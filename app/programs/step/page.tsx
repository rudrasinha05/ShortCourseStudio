import "@/app/public-restyle.css";
import {ArrowDownToLine,ArrowRight,Award,ClipboardCheck,GraduationCap,Users} from "lucide-react";
import {Frame} from "@/app/ui";
import {PartnersSection} from "@/app/partners-section";
import {ProgrammeGlance} from "@/app/programme-glance";
import {CertificatePreview,GlBajajAtAGlance} from "@/app/home-sections";
import {RevealOnScroll} from "@/app/reveal";
import {getSiteContent} from "@/lib/admin-controls";
import {CAREER_DEPARTMENT,CAREER_DEPARTMENT_ABOUT,CAREER_DEPARTMENT_URL,DEPARTMENT,DEPARTMENT_ABOUT,DEPARTMENT_URL,INSTITUTE} from "@/lib/programme";
import {canApply,getCourses,publicCatalogue} from "@/lib/enrollment";
import {cDayNumber} from "@/lib/courses";
import {publicPageMetadata} from "@/lib/seo";

export const dynamic="force-dynamic";
export const metadata=publicPageMetadata({
 title:"STEP – Skill Training and Enhancement Program",
 description:"STEP by GL Bajaj Institute of Technology & Management: faculty-led, industry-aligned certification courses with hands-on training and CodeChef-verified assessments.",
 path:"/programs/step",
});

const FACTS=[
 {icon:Users,kicker:"FACULTY-LED",title:"Taught by faculty",body:"Certification courses led by faculty, built around what industry expects."},
 {icon:GraduationCap,kicker:"HANDS-ON",title:"Learn by doing",body:"Guided practical training that bridges academic learning and real-world application."},
 {icon:ClipboardCheck,kicker:"ASSESSED",title:"CodeChef-verified",body:"Final assessments on CodeChef that validate your competencies."},
 {icon:Award,kicker:"CERTIFIED",title:"Verifiable certificate",body:"A certificate with its own ID that anyone can verify on this site."},
];

export default async function StepPage(){
 const [content,all]=await Promise.all([getSiteContent(),getCourses()]);
 const listed=publicCatalogue(all).filter(c=>(c.program||"step")==="step"&&!cDayNumber(c.slug));
 const open=listed.filter(c=>canApply(c)).length;
 const stats=[[String(listed.length),"Courses"],["Instructor-led","Short courses"],[String(open),"Open for applications"],["Live","Classes on Cisco Webex"]];
 const brochure=content.brochure||"/brochure.pdf?v=network-builder-final-20261222";
 return <Frame>
  <RevealOnScroll/>
  <section className="step-hero"><div className="wrap">
   <div className="step-hero-copy">
    <img className="step-hero-emblem" src="/gl-bajaj-emblem.png" alt="GL Bajaj emblem" width={72} height={72}/>
    <span className="eyebrow">STEP · GL Bajaj · CSE (AI) · Career Development Cell</span>
    <h1>Skill Training and Enhancement Program (STEP)</h1>
    <p>The Skill Training and Enhancement Program (STEP) by {INSTITUTE} empowers students through faculty-led, industry-aligned certification courses that bridge academic learning and real-world application. Through hands-on training and CodeChef-verified assessments, STEP strengthens technical expertise, validates competencies and enhances career readiness.</p>
    <div className="actions"><a className="btn primary" href="/courses?program=step">Browse courses <ArrowRight size={18} aria-hidden="true"/></a><a className="btn hero-download" href={brochure} target="_blank" rel="noopener">Programme brochure <ArrowDownToLine size={17} aria-hidden="true"/></a></div>
   </div>
  </div></section>

  <section className="home-stats" aria-label="At a glance"><div className="wrap"><ul>{stats.map(([v,l])=><li key={l}><strong>{v}</strong><span>{l}</span></li>)}</ul></div></section>

  <section className="wrap home-section home-glance" data-reveal id="step-facts"><aside className="programme-glance" aria-labelledby="step-facts-title">
   <div className="glance-header"><div><span className="eyebrow">WHAT STEP GIVES YOU</span><h2 id="step-facts-title">STEP at a glance</h2><p className="glance-subtitle">Short courses that connect what you study with what employers look for.</p></div></div>
   <dl className="glance-facts">{FACTS.map(({icon:Icon,kicker,title,body})=><div className="glance-card" key={title}><span className="glance-icon" aria-hidden="true"><Icon size={21}/></span><span className="glance-kicker">{kicker}</span><dt>{title}</dt><dd>{body}</dd></div>)}</dl>
  </aside></section>

  <section className="wrap home-section home-glance" data-reveal id="programme"><ProgrammeGlance brochure={brochure}/></section>

  <CertificatePreview/>

  <PartnersSection partners={content.partners}/>

  <GlBajajAtAGlance program="STEP"/>

  <section className="programme" id="programme-overview" data-reveal><div className="wrap programme-content">
   <section aria-label="Departments">
    <span className="eyebrow">DEPARTMENTS</span>
    <div className="programme-grid">
     <div><h2>{DEPARTMENT}</h2><p>{DEPARTMENT_ABOUT}</p><a className="textlink" href={DEPARTMENT_URL}>About the department <ArrowRight size={15}/></a></div>
     <div><h2>{CAREER_DEPARTMENT}</h2><p>{CAREER_DEPARTMENT_ABOUT}</p><a className="textlink" href={CAREER_DEPARTMENT_URL}>About the CDC <ArrowRight size={15}/></a></div>
    </div>
   </section>
  </div></section>

  <section className="home-cta" data-reveal><div className="wrap"><h2>Ready to pick your first course?</h2><p>Browse the syllabus, check the prerequisites and apply when your batch opens.</p>
   <div className="actions"><a className="btn primary" href="/courses">Browse courses <ArrowRight size={18}/></a><a className="btn secondary" href="/faq">Read the FAQ</a></div></div></section>
 </Frame>;
}
