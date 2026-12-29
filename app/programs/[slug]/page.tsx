import "@/app/public-restyle.css";
import {notFound} from "next/navigation";
import {ArrowRight} from "lucide-react";
import {Frame} from "@/app/ui";
import {getProgram} from "@/lib/programs";
import {getCourses,publicCatalogue} from "@/lib/enrollment";
import {courseHref} from "@/lib/wishlist";
import {publicCourseTitle} from "@/lib/programme";
import {publicPageMetadata,NOINDEX_ROBOTS} from "@/lib/seo";

export const dynamic="force-dynamic";
export async function generateMetadata({params}:{params:Promise<{slug:string}>}){
 const p=await getProgram((await params).slug);
 if(!p||!p.visible)return {title:"Program not found",robots:NOINDEX_ROBOTS};
 return publicPageMetadata({title:p.name+(p.tagline?" – "+p.tagline:""),description:p.description||p.tagline||p.name,path:"/programs/"+p.slug});
}
// STEP has its own richer page at /programs/step; every other programme uses this template.
export default async function ProgramPage({params}:{params:Promise<{slug:string}>}){
 const p=await getProgram((await params).slug);
 if(!p||!p.visible)notFound();
 const courses=publicCatalogue(await getCourses()).filter(c=>(c.program||"step")===p.slug);
 return <Frame hideInstitution>
  <section className="wrap home-section"><span className="eyebrow">{p.audience||"PROGRAM"}</span><h1>{p.name}</h1>
   {p.tagline&&<p><strong>{p.tagline}</strong></p>}{p.description&&<p>{p.description}</p>}
   <div className="actions"><a className="btn primary" href={"/courses?program="+p.slug}>Browse {p.name} courses <ArrowRight size={18} aria-hidden="true"/></a></div>
  </section>
  <section className="wrap home-section"><h2>Courses in {p.name}</h2>
   {courses.length?<div className="program-card-grid">{courses.map(c=><a key={c.slug} className="program-card" href={courseHref(c.slug)} style={{"--program-colour":p.colour} as React.CSSProperties}><h3>{publicCourseTitle(c)}</h3><p>{c.outcome}</p></a>)}</div>:<p>Courses for this program are coming soon.</p>}
  </section>
 </Frame>;
}
