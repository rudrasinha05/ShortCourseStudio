import {BarChart3,Braces,Cpu,Database,Network,Terminal} from "lucide-react";

const subjects:Record<string,{icon:typeof Terminal}>={
 "C Programming":{icon:Terminal},
 "Data Analytics":{icon:BarChart3},
 "Database Management Systems":{icon:Database},
 "Computer Networks":{icon:Network},
 "Computer Organisation & Architecture":{icon:Cpu},
 "Theory of Computation":{icon:Braces},
};

export function CourseCardArt({track,compact=false}:{track:string;compact?:boolean}){
 const subject=subjects[track]??{icon:Terminal};
 const Icon=subject.icon;
 return <div className={compact?"course-art course-art-compact":"course-art"} data-subject={track} aria-hidden="true">
  <span className="course-art-orbit"/><span className="course-art-orbit orbit-two"/>
  <span className="course-art-icon"><Icon size={30} strokeWidth={1.5}/></span>
  <span className="course-art-grain"/>
 </div>;
}
