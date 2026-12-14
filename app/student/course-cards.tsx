import {ArrowRight} from "lucide-react";

export type StageState="done"|"live"|"wait";
export type CardAction={href:string;label:string;primary?:boolean};
type Tone="current"|"upcoming"|"past";
const stageLabels=["Applied","Payment","Access","Learning"];

// One compact course card used on the overview and the My courses list.
export function JourneyCard({tone,title,href,chips,pill,pillState,line,percent,stages,actions}:{tone:Tone;title:string;href?:string;chips:string[];pill:string;pillState:StageState;line?:string;percent?:number|null;stages?:StageState[];actions:CardAction[]}){
 return <article className="sd-card" data-tone={tone}>
  <div className="sd-tl-head"><em className="sd-pill" data-s={pillState}>{pill}</em></div>
  <h4>{href?<a href={href}>{title}</a>:title}</h4>
  {chips.length>0&&<div className="sd-meta">{chips.map(c=><span className="sd-chip" key={c}>{c}</span>)}</div>}
  {line&&<p className="sd-line">{line}</p>}
  {typeof percent==="number"&&<div className="sd-bar" role="progressbar" aria-label={"Progress in "+title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><i style={{width:percent+"%"}}/></div>}
  {stages&&<><div className="sd-mini" aria-hidden="true">{stages.map((s,i)=><i key={i} data-s={s}/>)}</div><div className="sd-mini-labels" aria-hidden="true">{stageLabels.map(l=><span key={l}>{l}</span>)}</div></>}
  <div className="sd-card-actions">{actions.map(a=><a key={a.label} className={a.primary?"btn primary":"btn secondary"} href={a.href}>{a.label}{a.primary&&<ArrowRight size={15} aria-hidden="true"/>}</a>)}</div>
 </article>;
}

export function CourseGroup({title,note,count,empty,children}:{title:string;note?:string;count:number;empty:string;children?:React.ReactNode}){
 return <section aria-label={title}>
  <div className="sd-group-head"><h3>{title}</h3><span className="sd-count">{count}</span></div>
  {note&&<p className="sd-group-note">{note}</p>}
  {count>0?<div className="sd-cards">{children}</div>:<p className="sd-empty">{empty}</p>}
 </section>;
}
