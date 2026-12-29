import "@/app/public-restyle.css";
import {JsonLd} from "@/app/json-ld";
import {headers} from "next/headers";
import {StudentReviews,SubjectTracks} from "./home-sections";
import {CourseRail} from "./course-rail";
import {CourseCardArtwork} from "./course-card-artwork";
import {CourseDescription} from "./course-description";
import {courseCardArtwork} from "@/lib/course-card-artwork";
import {ArrowRight,BadgeCheck,CalendarDays,ClipboardCheck,GraduationCap,Megaphone,MonitorPlay,Trophy,UserPlus} from "lucide-react";
import {toolLogoFor,type ToolLogo} from "@/lib/tool-logos";
import {HowItWorks} from "./how-it-works";
import {getSiteContent,istToday,priceText} from "@/lib/admin-controls";
import {TipsSlideshow} from "./tips-slideshow";
import {pickDailyTips,toSlides,SLIDE_SECONDS} from "@/lib/daily-tips";
import {TIPS,TIP_CHAPTERS} from "@/lib/tips-data";
import {HomeCourseDiscovery} from "./home-course-discovery";
import {discoveryList} from "./catalogue";
import {Hero3D} from "./hero-3d";
import {RevealOnScroll} from "./reveal";
import {HomeIntro} from "./effects";
import {Badge,Frame} from "./ui";
import {HomepageSignOutReturn} from "./homepage-signout-return";
import {getCourses,getSiteControls,intakeStatus,publicCatalogue} from "@/lib/enrollment";
import {TRACK_DETAILS,cDayNumber} from "@/lib/courses";
import {courseHref} from "@/lib/wishlist";
import {SITE_NAME,publicCourseTitle} from "@/lib/programme";
import {publicPageMetadata} from "@/lib/seo";
import {durationText} from "@/lib/duration";

export const dynamic="force-dynamic";
export const metadata=publicPageMetadata({
 absoluteTitle:SITE_NAME,
 description:"Practical short courses with live online classes, daily tests, a CodeChef final assessment and a verifiable certificate.",
 path:"/",
});

const JOURNEY=[
 {icon:UserPlus,title:"Apply",text:"Pick a course and apply when its batch opens. Track your application any time."},
 {icon:MonitorPlay,title:"Attend live",text:"Daily online classes on Cisco Webex with slides and recordings in your dashboard."},
 {icon:ClipboardCheck,title:"Practise and test",text:"A proctored test after each class is graded automatically and tracked as your performance."},
 {icon:Trophy,title:"Final assessment",text:"Show what you built in the final assessment on CodeChef."},
 {icon:BadgeCheck,title:"Get certified",text:"Pass to receive a certificate with a number anyone can verify online."},
];
const dateText=(d:string)=>new Date(d+"T00:00:00+05:30").toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Kolkata"});

export default async function Home({searchParams}:{searchParams:Promise<{signed_out?:string|string[]}>}){
 const [all,controls,content,params,requestHeaders]=await Promise.all([getCourses(),getSiteControls(),getSiteContent(),searchParams,headers()]);
 void requestHeaders;
 const signedOut=params?.signed_out==="1";
 const courses=publicCatalogue(all);
 const listed=courses.filter(c=>!cDayNumber(c.slug));
 const picked=(content.recommendations??[]).map(s=>listed.find(c=>c.slug===s)).filter((c):c is typeof listed[number]=>!!c);
 const spread=[...new Map(listed.filter(c=>!c.exclusive).map(c=>[c.track,c])).values()];
 const spotlight=[...picked,...spread,...listed].filter((c,i,a)=>a.indexOf(c)===i).slice(0,9);
 const todayIst=istToday();
 const tipSlides=toSlides(pickDailyTips(TIPS.length,todayIst).map(i=>({n:i+1,text:TIPS[i][1],chapter:TIP_CHAPTERS[TIPS[i][0]]})));
 const notices=[...(content.notices??[])].filter(n=>n.date<=todayIst).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,6);
 const toolCount=new Map<string,{tool:ToolLogo;n:number}>();
 for(const c of courses)for(const raw of (c.tools||"").split(/[,;\n]/)){const tool=toolLogoFor(raw.trim());if(!tool)continue;const e=toolCount.get(tool.name);if(e)e.n++;else toolCount.set(tool.name,{tool,n:1});}
 const tools=[...toolCount.values()].sort((x,y)=>y.n-x.n||x.tool.name.localeCompare(y.tool.name)).slice(0,12).map(x=>x.tool);

 return <Frame homeNavigation hideInstitution headerSearch={<HomeCourseDiscovery courses={discoveryList(courses)}/>}>
  <JsonLd data={{"@context":"https://schema.org","@graph":[
   {"@type":"EducationalOrganization","@id":"https://www.shortcoursestudio.in/#org",name:"Short Course Studio",url:"https://www.shortcoursestudio.in/",logo:"https://www.shortcoursestudio.in/logo-shield.svg",description:"Practical short courses with live online classes, daily tests and a verifiable certificate, built by GL Bajaj for students who learn by doing.",parentOrganization:{"@type":"CollegeOrUniversity",name:"GL Bajaj Institute of Technology & Management"}},
   {"@type":"WebSite","@id":"https://www.shortcoursestudio.in/#site",url:"https://www.shortcoursestudio.in/",name:"Short Course Studio",inLanguage:"en-IN",publisher:{"@id":"https://www.shortcoursestudio.in/#org"}},
  ]}}/>
  <RevealOnScroll/><HomeIntro/>
  {signedOut&&<HomepageSignOutReturn/>}
  {controls.announcement&&<p className="site-announcement"><span className="wrap">{controls.announcement}</span></p>}
  <section className="home-hero"><div className="wrap home-hero-grid">
   <div className="home-hero-copy">
    <span className="eyebrow">Short Course Studio · Programs for every stage</span>
    <h1>{content.headline||"Learn today. Build the career you want."}</h1>
    <p>{content.intro||"Programs for every stage of a student's journey, built around one goal: getting you career-ready. Live classes, practice tests and certificates anyone can verify."}</p>
    <ul className="home-hero-points"><li><CalendarDays size={16} aria-hidden="true"/> Instructor-led format</li><li><MonitorPlay size={16} aria-hidden="true"/> Live on Cisco Webex</li><li><GraduationCap size={16} aria-hidden="true"/> Verifiable certificate</li></ul>
   </div>
   <Hero3D chips={["Instructor-led courses","Live on Cisco Webex","Final assessment on CodeChef"]}/>
  </div></section>


  <section className="wrap home-section home-split" data-reveal>
   <div className="home-notices" id="notices"><div className="section-head"><div><span className="eyebrow">NOTICES</span><h2>Latest updates</h2></div></div>
    {notices.length?<ul className="notice-board">{notices.map(n=><li key={n.title+n.date}><span className="notice-date">{dateText(n.date)}</span><div><strong>{n.link?<a href={n.link}>{n.title}</a>:n.title}</strong></div></li>)}</ul>:<p className="mutedbox"><Megaphone size={16} aria-hidden="true"/> No new notices right now. New batches and announcements will appear here.</p>}
    <TipsSlideshow slides={tipSlides} seconds={SLIDE_SECONDS}/>
   </div>
   <div className="home-notices"><div className="section-head"><div><span className="eyebrow">HOW IT WORKS</span><h2>Your learning journey</h2></div></div>
    <ol className="journey">{JOURNEY.map(({icon:Icon,title,text},i)=><li key={title}><span className="journey-icon"><Icon size={18} aria-hidden="true"/></span><div><strong>{i+1}. {title}</strong><p>{text}</p></div></li>)}</ol>
   </div>
  </section>

  <section className="wrap home-section home-glance" data-reveal id="how-it-works"><HowItWorks/></section>

  <SubjectTracks courses={listed}/>

  <section className="wrap home-section" data-reveal id="popular">
   <div className="section-head"><div><span className="eyebrow">COURSES</span><h2>Popular courses</h2></div><a className="textlink" href="/courses">View all courses <ArrowRight size={15} aria-hidden="true"/></a></div>
   <CourseRail label="Popular courses">{spotlight.map(c=>{
    const artwork=courseCardArtwork(c.slug,c.track);
    const status=<Badge status={intakeStatus(c)}/>;
    return <a className="card home-course-card" data-scs-course-card={artwork?"true":undefined} href={courseHref(c.slug)} key={c.slug}>
     {artwork&&<CourseCardArtwork src={artwork} status={status}/>}
     <div className="cardtop"><span className="course-code">{c.exclusive?"EXCLUSIVE":TRACK_DETAILS[c.track].tag}</span>{!artwork&&status}</div>
     <h3>{publicCourseTitle(c)}</h3><div className="home-card-overview"><CourseDescription text={c.blurb} always cue moreLabel="...more"/></div>
     <ul className="course-meta" aria-label="Popular course summary"><li>{c.level}</li><li>{priceText(c.feePaise)}</li><li>{durationText(c)}</li></ul>
     <span className="textlink">View syllabus <ArrowRight size={15} aria-hidden="true"/></span>
    </a>;
   })}</CourseRail>
  </section>



  <StudentReviews reviews={content.reviews??[]}/>



  {tools.length>0&&<section className="wrap home-section home-tools" data-reveal aria-labelledby="home-tools-title">
   <div className="section-head"><div><span className="eyebrow">TOOLS IN OUR COURSES</span><h2 id="home-tools-title">Learn on tools the industry uses</h2></div></div>
   <ul className="home-tools-grid">{tools.map(t=><li key={t.name}><span className="home-tool-logo"><img src={t.logo} alt="" aria-hidden="true" width={34} height={34} loading="lazy"/></span><strong>{t.name}</strong></li>)}</ul>
  </section>}

  <section className="wrap home-section home-step" data-reveal id="step"><div className="programme-glance">
   <div className="glance-header"><div><span className="eyebrow">PROGRAMME</span><h2>STEP: Skill Training and Enhancement Program</h2><p className="glance-subtitle">Faculty-led, industry-aligned certification courses with hands-on training and CodeChef-verified assessments, so what you study turns into skills you can show.</p></div><a className="btn primary" href="/programs/step">Know about STEP <ArrowRight size={16} aria-hidden="true"/></a></div>
  </div></section>

  <section className="home-cta" data-reveal><div className="wrap"><h2>Ready to pick your first course?</h2><p>Browse the syllabus, check the prerequisites and apply when your batch opens.</p>
   <div className="actions"><a className="btn primary" href="/courses">Browse courses <ArrowRight size={18}/></a><a className="btn secondary" href="/faq">Read the FAQ</a></div></div></section>
 </Frame>;
}
