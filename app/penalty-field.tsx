import {db} from "@/lib/enrollment";
import {readFlags} from "@/lib/feature-flags";
import {PENALTIES,getPenalty} from "@/lib/assessments";

// Optional "negative marking" choice on a day-test form. Renders nothing while the flag is OFF.
export async function PenaltyField({slug,batch,day}:{slug:string;batch:string;day:number}){
 if(!(await readFlags(db())).negative_marking)return null;
 const current=await getPenalty(slug,batch,day);
 return <label>Negative marking (marks taken off per wrong answer; blank answers cost nothing)
  <select name="penalty" defaultValue={String(current)}>{PENALTIES.map(p=><option key={p} value={p}>{p===0?"None":p+" mark"+(p===1?"":"s")}</option>)}</select>
 </label>;
}
