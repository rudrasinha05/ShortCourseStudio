import {formatClassTime} from "@/lib/class-sessions";
import {courseProgress,type Timeline} from "@/lib/class-slides";
import type {Material} from "@/lib/admin-controls";
import type {Assessment,Attempt} from "@/lib/assessments";

type Slot={day:number;starts_at:string;ends_at:string;live_url:string;replay_url:string};
const labels={upcoming:"Upcoming",live:"Live now",completed:"Completed"} as const;

export function CourseTimeline({title,slots,timeline,materials,tests=[],attempts=[],courseId=""}:{title?:string[];slots:Slot[];timeline:Timeline[];materials:Material[];tests?:Assessment[];attempts?:Attempt[];courseId?:string}){
 const progress=courseProgress(timeline);
 return <section aria-label="Course timeline" className="course-timeline">
  <p className="sd-progress-line"><strong>{progress.percent}% complete</strong> · {progress.finished}/{timeline.length} classes finished · attended {progress.attended}/{timeline.length}{progress.next?" · Next: Day "+progress.next:" · All classes finished"}</p>
  <div className="sd-bar" role="progressbar" aria-label="Course progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent}><i style={{width:progress.percent+"%"}}/></div>
  <ol className="sd-days">{slots.map((s,i)=>{
   const t=timeline[i],m=materials.find(x=>x.day===s.day);
   // Slides stay hidden until the day's class has ended.
   const slides=t.state==="completed"&&m?.slides_url?{title:m.slides_title||"Lecture slides",url:m.slides_url}:null;
   const test=tests.find(x=>x.day===s.day),attempt=attempts.find(x=>x.day===s.day);
   return <li key={s.day} data-state={t.state} className="sd-day">
    <strong>Day {s.day}{title?.[i]?" · "+title[i]:""} — {labels[t.state]}{t.attended?" ✓ attended":""}</strong>
    <span>{s.starts_at?formatClassTime(s.starts_at)+" IST":"Time to be announced"}</span>
    <div className="actions">
     {s.live_url&&t.state!=="completed"&&<a className="textlink" href={s.live_url} target="_blank" rel="noopener noreferrer">Join live class</a>}
     {s.replay_url&&<a className="textlink" href={s.replay_url} target="_blank" rel="noopener noreferrer">Watch recording</a>}
     {slides&&<a className="textlink" href={slides.url} target="_blank" rel="noopener noreferrer">Slides: {slides.title}</a>}
     {m?.resource_url&&<a className="textlink" href={m.resource_url} target="_blank" rel="noopener noreferrer">{m.resource_title||"Resource"}</a>}
     {t.state==="completed"&&m?.assignment_url&&<a className="textlink" href={m.assignment_url} target="_blank" rel="noopener noreferrer">Assessment: {m.assignment_title||"Open"}</a>}
    </div>
    {t.state==="completed"&&!m?.assignment_url&&<small>Assessment to be announced.</small>}
    {t.state!=="completed"&&<small>Daily assessment unlocks after class completion.</small>}
    {test&&<p className="test-line">{t.state!=="completed"&&!attempt?<small>Day {s.day} test: {test.title} · {test.questions.length} question{test.questions.length===1?"":"s"} · {test.duration_minutes} min · pass mark {test.pass_percent}% — opens after this class ends.</small>
     :<><strong>Test:</strong> {test.title} · {test.questions.length} question{test.questions.length===1?"":"s"} · pass mark {test.pass_percent}% · {attempt?<>{attempt.correct}/{attempt.total} ({attempt.score_percent}%) {attempt.score_percent>=test.pass_percent?"✓ passed":"below pass mark"} · <a className="textlink" href={"/student/assessment?course="+courseId+"&day="+s.day}>View result</a></>:<a className="btn secondary" href={"/student/assessment?course="+courseId+"&day="+s.day} target="_blank" rel="noopener noreferrer">Start test ({test.duration_minutes} min, proctored)</a>}</>}</p>}
    {!m?.slides_url?(t.state==="completed"?<small>Slides will appear here when your faculty adds them.</small>:null):t.state!=="completed"?<small>Slides unlock after this class ends.</small>:null}
   </li>;})}</ol>
 </section>;
}
