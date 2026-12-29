import type {FlowStage} from "@/lib/batch-phase";

// One-direction flow of a batch: applications open, close, students enrolled, classes start, completed.
export function BatchFlow({stages}:{stages:FlowStage[]}){
 return <ol className="batch-flow" aria-label="Batch flow">
  {stages.map((s,i)=><li key={s.id} className={s.state} aria-current={s.state==="now"?"step":undefined}>
   <span className="bf-dot" aria-hidden="true">{s.state==="done"?"\u2713":i+1}</span>
   <strong>{s.label}</strong>
   <small>{s.detail}</small>
  </li>)}
 </ol>;
}
