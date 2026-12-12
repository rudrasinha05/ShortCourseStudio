import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {facultyDesk} from "@/lib/faculty-missing";
import {dryRun,ownBatches,previewFor} from "@/lib/scenarios-staff";
import {getAssessments} from "@/lib/assessments";
import {FacultyShell} from "../faculty-missing-shell";
export const dynamic="force-dynamic";
export const metadata={title:"Test preview",robots:{index:false,follow:false}};
type P={slug?:string;batch?:string;day?:string;[k:string]:string|undefined};

export default async function Page({searchParams}:{searchParams:Promise<P>}){
 const [h,p]=await Promise.all([headers(),searchParams]),desk=await facultyDesk(h);
 if(!desk)redirect("/faculty/login");
 if(!await flagEnabled(db(),"test_preview"))notFound();
 const test=p.slug&&p.batch&&p.day?await previewFor(desk,p.slug,p.batch,p.day):null;
 if(test){
  const submitted=Object.keys(p).some(k=>/^q\d+$/.test(k));
  const picks=test.questions.map((_,i)=>{const v=p["q"+i];return v!==undefined&&/^\d$/.test(v)?Number(v):null;});
  const result=submitted?dryRun(test.questions,picks):null;
  return <FacultyShell title={"Preview: "+test.title} subtitle="This is how the test looks to a student. Dry run answers are checked here and never saved, and no student attempt is created." badge={test.duration_minutes+" min · pass "+test.pass_percent+"%"} active="/faculty/test-preview">
   <form method="get" action="/faculty/test-preview" className="k-fs-card ax-stack">
    <input type="hidden" name="slug" value={test.slug}/><input type="hidden" name="batch" value={test.batch}/><input type="hidden" name="day" value={test.day}/>
    {result&&<p role="status" className="ax-note">Dry run result: {result.correct} of {result.total} correct ({result.percent}%). {result.percent>=test.pass_percent?"This would pass.":"This would not pass."} Nothing was saved.</p>}
    {test.questions.map((q,i)=><fieldset key={i} className="ax-item" style={{border:0,padding:0}}>
     <legend><strong>{i+1}. {q.q}</strong>{q.void&&<span className="k-fs-chip neutral"> Voided</span>}</legend>
     {q.options.map((o,j)=><label key={j} className="ax-inline"><input type="radio" name={"q"+i} value={j} defaultChecked={picks[i]===j}/> {String.fromCharCode(65+j)}) {o}{j===q.answer&&<span className="k-fs-chip"> Answer key</span>}</label>)}
    </fieldset>)}
    <div className="ax-inline"><button className="btn primary" type="submit">Check my answers</button><a className="btn secondary" href="/faculty/test-preview">All tests</a></div>
   </form>
  </FacultyShell>;
 }
 const batches=await ownBatches(desk);
 const lists=await Promise.all(batches.map(async b=>({...b,tests:await getAssessments(b.slug,b.batch)})));
 return <FacultyShell title="Test preview" subtitle="Open any daily test as a student would see it, and try it once as a dry run." badge={`${lists.reduce((n,b)=>n+b.tests.length,0)} tests`} active="/faculty/test-preview">
  {!lists.some(b=>b.tests.length)&&<div className="k-fs-card"><p style={{margin:0}}>No tests are saved for your batches yet. Create one from Assigned batches.</p></div>}
  {lists.filter(b=>b.tests.length).map(b=><section key={b.slug+b.batch} className="k-fs-card ax-stack" aria-label={b.slug+" "+b.batch}>
   <h2 style={{margin:0}}>{b.slug} · {b.batch}</h2>
   <ul className="portal-checklist">{b.tests.map(t=><li key={t.day}><strong>Day {t.day}: {t.title}</strong> <span>{t.questions.length} questions</span> <a className="textlink" href={"/faculty/test-preview?slug="+encodeURIComponent(b.slug)+"&batch="+encodeURIComponent(b.batch)+"&day="+t.day}>Preview and dry run</a></li>)}</ul>
  </section>)}
 </FacultyShell>;
}
