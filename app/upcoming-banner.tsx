import {CRASH_TITLE} from "@/lib/courses";
import {courseCardArtwork} from "@/lib/course-card-artwork";
import {BatchCountdown} from "./batch-countdown";
import {canApply,intakeStatus,applicationsStatus} from "@/lib/enrollment";
import {Badge} from "./ui";
import {ArrowRight,Award,CalendarDays,Clock3,Code2,Terminal} from "lucide-react";
import {publicCourseTitle} from "@/lib/programme";
import {bannerStart,getUpcomingBanners} from "@/lib/course-banners";

type Item=Awaited<ReturnType<typeof getUpcomingBanners>>[number];
const cSnippet=[
 '#include <stdio.h>',
 '',
 'int main(void) {',
 '    for (;;) {',
 '        puts("Once in a Lifetime Opportunity");',
 '    }',
 '}',
].join("\n");
function BatchTime({item}:{item:Item}){
 return <div className="upcoming-time"><CalendarDays size={20} aria-hidden="true"/><div>
   <strong>{item.start?<>{item.started&&"Started "}<time dateTime={item.start+"+05:30"}>{bannerStart(item.start)}</time></>:"Date and time to be announced"}</strong>
   {item.started&&<span>Applications are still open</span>}
   {item.timing&&<span>{item.timing}</span>}
   {item.mode&&<span>{item.mode}</span>}
 </div></div>;
}

function CoursePoster({item,featured,now}:{item:Item;featured:boolean;now:number}){
 return <article className={(featured?"upcoming-banner featured":"upcoming-banner secondary-banner")+" crash-banner"}>
  <div className="upcoming-copy">
   <pre className="c-code-motif" aria-hidden="true">{cSnippet}</pre>
   <div className="upcoming-content">
    <span className="poster-kicker"><Terminal size={15} aria-hidden="true"/> Exclusive Short-Term Course</span><div className="poster-status"><Badge status={intakeStatus(item)}/></div>
    <h2 className="poster-title">{item.title===CRASH_TITLE?<><span className="poster-letter">C</span>{" "}<span className="poster-name">{CRASH_TITLE.slice(2)}</span></>:<span className="poster-name">{publicCourseTitle(item)}</span>}</h2>
    <p className="poster-deck">Go from your first compile to <strong>pointers, memory and data structures.</strong></p>
    <BatchTime item={item}/>
    {canApply(item)&&item.start&&!item.started&&<BatchCountdown target={item.when} initialNow={now}/>}
    <ul className="poster-benefits" aria-label="Course highlights">
     <li><Clock3 size={18} aria-hidden="true"/><span><strong>Live classes</strong><small>Hands-on labs</small></span></li>
     <li><Award size={18} aria-hidden="true"/><strong>Certificate included</strong></li>
    </ul>
    {canApply(item)?<div className="actions poster-enrollment"><a className="btn poster-cta" href={"/apply?course="+item.slug}>Apply now <ArrowRight size={17} aria-hidden="true"/></a><a className="poster-plan" href="/courses#c-programming">View the course plan</a></div>:<><p className="poster-intake-status">{applicationsStatus(intakeStatus(item))}</p><div className="actions"><a className="btn poster-cta" href="/courses#c-programming">View the course plan <ArrowRight size={17} aria-hidden="true"/></a></div></>}
   </div>
  </div>
  <div className="upcoming-faculty">
   <div className="poster-portrait"><div className="faculty-mark" aria-hidden="true"><Code2 size={56}/></div><span className="poster-c-mark" aria-hidden="true">[ C ]</span></div>
   <div className="poster-faculty-info">
    <div className="poster-impact"><Code2 size={20} aria-hidden="true"/><div className="poster-impact-copy"><strong>Hands-on learning</strong><p>Practical coding exercises and guided projects</p></div></div>

   </div>
  </div>
 </article>;
}

const motifs:Record<string,string[]>={
 DA:["import pandas as pd","data = pd.read_csv('dataset.csv')","insights = data.describe()"],
 DB:["SELECT topic, COUNT(*)","FROM course_projects","GROUP BY topic;"],
 CN:["workstation → switch","switch → router","router → destination"],
 CA:["01  FETCH","02  DECODE","03  EXECUTE"],
 TC:["Q = { q₀, q₁, q₂ }","Σ = { 0, 1 }","q₀ → q₁ → q₂"],
 C:["#include <stdio.h>","int main(void) {","  return 0;","}"],
};
function Banner({item,featured=false,now}:{item:Item;featured?:boolean;now:number}){
 if(item.crash)return <CoursePoster item={item} featured={featured} now={now}/>;
 const status=intakeStatus(item);
 return <article className={(featured?"upcoming-banner featured":"upcoming-banner secondary-banner")+" subject-poster"} data-track={item.tag}>
  <div className="upcoming-copy">
   <div className="upcoming-content">
    <span className="poster-kicker"><Terminal size={15} aria-hidden="true"/> {item.exclusive?"Exclusive Short-Term Course":item.trackLabel}</span><div className="poster-status"><Badge status={intakeStatus(item)}/></div>
    <h2>{publicCourseTitle(item)}</h2><p>{item.blurb}</p>
    <div className="subject-poster-facts"><span><Clock3 size={16} aria-hidden="true"/> Instructor-led</span><span><Code2 size={16} aria-hidden="true"/> Guided labs</span></div>
    {item.start||item.timing||item.mode?<BatchTime item={item}/>:<p className="poster-intake-status">{applicationsStatus(status)}</p>}
    {canApply(item)&&item.start&&<BatchCountdown target={item.when} initialNow={now}/>}
    <div className="actions">
     {canApply(item)&&<a className="btn primary" href={"/apply?course="+item.slug}>Apply now <ArrowRight size={17}/></a>}
     <a className={canApply(item)?"btn subject-poster-secondary":"btn primary"} href={"/courses/"+item.slug}>View course plan <ArrowRight size={17}/></a>
    </div>
   </div>
  </div>
  <div className="upcoming-faculty">
   {(()=>{const photo=courseCardArtwork(item.slug,item.track);
     // Every featured course shows its own square picture at the height of the card. Courses without one keep the code poster.
     return photo?<div className="subject-art has-photo" aria-hidden="true">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={photo} alt="" width={1200} height={1200} decoding="async"/></div>
      :<div className="subject-art" aria-hidden="true"><div className="subject-art-code"><strong>{item.tag}</strong><pre>{(motifs[item.tag]??motifs.C).join("\n")}</pre></div></div>;})()}
    <div className="faculty-caption"><span>Course highlights</span><strong>Guided labs and projects</strong></div>
  </div>
 </article>;
}
export function FeaturedBanner({item,now}:{item:Item;now:number}){return <Banner item={item} featured now={now}/>}
