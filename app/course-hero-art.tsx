import {Code2} from "lucide-react";
const subjects:Record<string,{asset:string;label:string}>={
 DA:{asset:"data",label:"DATA / ANALYTICS"},
 DB:{asset:"database",label:"SQL / DATABASES"},
 CN:{asset:"network",label:"NETWORK SYSTEMS"},
 CA:{asset:"processor",label:"COMPUTER ARCHITECTURE"},
 TC:{asset:"computation",label:"LOGIC / AUTOMATA"},
 C:{asset:"coding",label:"C / PROGRAMMING"},
};

/** Decorative artwork: course names and descriptions remain accessible HTML. */
export function CourseHeroArt({tag,priority=false}:{tag:string;priority?:boolean}){
 const subject=subjects[tag]??subjects.C;
 const base="/course-art/"+subject.asset;
 return <div className="course-hero-art" data-art={subject.asset} aria-hidden="true">
  <img className="course-hero-image" src={base+"-800.webp"}
   srcSet={`${base}-480.webp 480w, ${base}-800.webp 800w, ${base}-1200.webp 1200w`}
   sizes="(max-width: 760px) 100vw, (max-width: 1080px) 46vw, 560px"
   width={1200} height={1200} alt="" loading={priority?"eager":"lazy"}
   fetchPriority={priority?"high":"low"} decoding="async"/>
  <span className="course-hero-label"><span>{subject.label}</span><span className="course-hero-edition">{tag}</span></span>
  <span className="course-hero-caption"><Code2 aria-hidden="true"/><span>Learn through practice<small>Guided labs · Real projects</small></span></span>
 </div>;
}
