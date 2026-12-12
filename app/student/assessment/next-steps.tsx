import {db,getCourses,canApply,publicCatalogue} from "@/lib/enrollment";
import {readFlags} from "@/lib/feature-flags";
import {cDayNumber} from "@/lib/courses";
import {publicCourseTitle} from "@/lib/programme";

// "What happens next" for one day test: the attempt rule, what to do after a result, and a few related courses.
// Everything here comes from rules the site already enforces or from the public catalogue. Renders nothing while the flag is OFF.
export async function TestNextSteps({slug,day,state,takenSlugs}:{slug:string;day:number;state:"before"|"passed"|"failed";takenSlugs:string[]}){
 const flags=await readFlags(db());
 if(!flags.test_next_steps)return null;
 const all=await getCourses(),current=all.find(c=>c.slug===slug);
 const taken=new Set(takenSlugs);
 const related=state==="before"||!current?[]:publicCatalogue(all).filter(c=>c.track===current.track&&c.slug!==slug&&!cDayNumber(c.slug)&&!taken.has(c.slug)&&canApply(c)).slice(0,2);
 return <section className="s3-card s3-card-tinted ax-stack" aria-label="Test rules and next steps">
  <h2>{state==="failed"?"What happens next":"About attempts"}</h2>
  <ul className="ax-stack">
   <li>Each day test has <strong>one attempt</strong>. Your first submitted result is kept.</li>
   {state==="failed"&&<>
    <li>Below the pass mark does not end your course. Read the answers below to see what to revise.</li>
    <li>A second attempt is not automatic. Your teacher or the admin team can allow one.{flags.makeup_extension?<> Use <a className="textlink" href="#academic-extras">Make-up or extension</a> on this page to ask, and say why.</>:<> Ask through <a className="textlink" href="/student?view=support">Support</a> and say why.</>}</li>
   </>}
   {state==="passed"&&<li>You passed Day {day}. Your score is saved in your course progress.</li>}
   {state==="before"&&<li>If something goes wrong (power cut, illness), ask for another chance after the test with a short reason.</li>}
  </ul>
  {related.length>0&&<div><h3>Courses you may like next</h3><ul className="ax-stack">{related.map(c=><li key={c.slug}><a className="textlink" href={"/courses/"+c.slug}>{publicCourseTitle(c)}</a></li>)}</ul></div>}
 </section>;
}
