import "@/app/public-restyle.css";
import {ArrowRight} from "lucide-react";
import {Frame} from "@/app/ui";
import {visiblePrograms} from "@/lib/programs";
import {getCourses,publicCatalogue} from "@/lib/enrollment";
import {publicPageMetadata} from "@/lib/seo";

export const dynamic="force-dynamic";
export const metadata=publicPageMetadata({title:"Programs",description:"Short Course Studio programs for every stage of learning, each with its own courses and certificate.",path:"/programs"});

export default async function ProgramsIndex(){
 const [programs,courses]=await Promise.all([visiblePrograms(),getCourses().then(publicCatalogue)]);
 return <Frame hideInstitution>
  <section className="wrap home-section"><span className="eyebrow">PROGRAMS</span><h1>Programs for every stage</h1>
   <p>Each program is made for one kind of learner and has its own courses and certificate.</p>
   <div className="program-card-grid">{programs.map(p=>{const n=courses.filter(c=>(c.program||"step")===p.slug).length;
    return <a key={p.slug} className="program-card" href={"/programs/"+p.slug} style={{"--program-colour":p.colour} as React.CSSProperties}>
     <h3 aria-level={2}>{p.name}</h3><small>{p.audience}</small><p>{p.tagline||p.description}</p><span>{n} {n===1?"course":"courses"} <ArrowRight size={15} aria-hidden="true"/></span>
    </a>;})}</div>
  </section>
 </Frame>;
}
