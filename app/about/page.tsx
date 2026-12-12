import "@/app/public-restyle.css";
import "@/app/s3-public-apply.css";
import {Frame} from "@/app/ui";
import {getSiteContent} from "@/lib/admin-controls";
import {CAREER_DEPARTMENT,CAREER_DEPARTMENT_ABOUT,CAREER_DEPARTMENT_URL,DEPARTMENT,DEPARTMENT_ABOUT,DEPARTMENT_URL,INSTITUTE} from "@/lib/programme";
import {publicPageMetadata} from "@/lib/seo";

export const dynamic="force-dynamic";
export const metadata=publicPageMetadata({
 title:"About Short Course Studio",
 description:"Learn how Short Course Studio at GL Bajaj pairs five-day classroom concepts with guided labs, assessments and a practical project.",
 path:"/about",
});
export default async function About(){
 const content=await getSiteContent();
 return <Frame><section className="wrap s3-page-wrap prose info-page">
  <div className="s3-page-head"><div><span className="eyebrow">ABOUT US</span><h1>Short Course Studio</h1><p>Five-day short courses that pair live classroom concepts with guided labs, proctored assessments and a practical project.</p></div></div>
  <div className="panel formpanel s3-card">
   <h2>Two ways to learn</h2>
   <div className="s3-compare-grid">
    <div className="s3-subcard"><span className="k-pill">5 sessions · 15 hours</span><h3>Regular courses</h3><p><strong>Regular courses</strong> focus on one subject module in five three-hour sessions.</p></div>
    <div className="s3-subcard"><span className="k-pill warn">Intensive · 15 hours</span><h3>Exclusive courses</h3><p><strong>Exclusive courses</strong> cover five modules in one 15-hour intensive with one instructor.</p></div>
   </div>
   <p>Course pages list the prerequisites, tools, project outcome and batch status. You can explore a syllabus before applications open.</p>
  </div>
  <div className="panel formpanel s3-card">
   <h2>Organising departments</h2>
   <p><span className="k-pill muted">{INSTITUTE} · Greater Noida</span></p>
   <div className="s3-compare-grid">
    <div className="s3-subcard"><h3>{DEPARTMENT}</h3><p>{DEPARTMENT_ABOUT}</p><p><a className="textlink" href={DEPARTMENT_URL} target="_blank" rel="noopener noreferrer">Department website</a></p></div>
    <div className="s3-subcard"><h3>{CAREER_DEPARTMENT}</h3><p>{CAREER_DEPARTMENT_ABOUT}</p><p><a className="textlink" href={CAREER_DEPARTMENT_URL} target="_blank" rel="noopener noreferrer">CDC overview</a></p></div>
   </div>
  </div>
  <div className="portal-links"><a className="btn primary" href="/courses">Browse course catalogue</a><a className="btn secondary" href={content.brochure||"/brochure.pdf"}>Programme brochure</a><a className="btn secondary" href="/contact">Contact us</a></div>
 </section></Frame>;
}
