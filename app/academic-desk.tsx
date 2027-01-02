import "@/app/academic-extras.css";
import {db} from "@/lib/enrollment";
import {readFlags} from "@/lib/feature-flags";
import {Frame} from "@/app/ui";
import {certificateStates,feedbackSummary,flaggedAttempts,listAdjustments,listDisputes,listFlagReviews,listMakeups,type Desk} from "@/lib/academic-extensions";

const base={admin:"/admin/academic",staff:"/staff/academic",faculty:"/faculty/academic"} as const;
const back={admin:["/admin","Back to Admin"],staff:["/staff","Back to Staff"],faculty:["/faculty","Back to Instructor"]} as const;
const roleName={admin:"Admin",staff:"Staff",faculty:"Faculty"} as const;
const notices:Record<string,string>={saved:"Saved.",already:"Nothing changed. This was already done.",invalid:"Please check the form and try again.","no-certificate":"That application has no issued certificate."};
const noticeText=(code?:string)=>{
 if(!code)return "";
 const tail=code.slice(code.lastIndexOf("-")+1),key=code.endsWith("no-certificate")?"no-certificate":tail;
 return Object.hasOwn(notices,key)?notices[key]:"";
};
export async function deskEnabled(){
 const f=await readFlags(db());
 return f.marks_dispute||f.question_void_rescore||f.makeup_extension||f.proctoring_review||f.student_feedback||f.certificate_lifecycle;
}
const Decide=({intent,id,options,action}:{intent:string;id:string;options:[string,string][];action:string})=>
 <form method="post" action={action} className="ax-form"><input type="hidden" name="intent" value={intent}/><input type="hidden" name="id" value={id}/>
  <label>Your note<textarea name="note" required minLength={3} maxLength={1000}/></label>
  <div className="ax-inline">{options.map(([v,l])=><button key={v} name="decision" value={v} className={v===options[0][0]?"btn primary":"btn secondary"}>{l}</button>)}</div></form>;

export async function AcademicDesk({desk,kind,notice}:{desk:Desk;kind:keyof typeof base;notice?:string}){
 const f=await readFlags(db()),action=base[kind]+"/act",message=noticeText(notice);
 const [disputes,reviews,flagged,makeups,fb,adjustments,certs]=await Promise.all([
  f.marks_dispute?listDisputes(desk):[],f.proctoring_review?listFlagReviews(desk):[],f.proctoring_review?flaggedAttempts(desk):[],f.makeup_extension?listMakeups(desk):[],
  f.student_feedback?feedbackSummary(desk):null,f.question_void_rescore?listAdjustments(desk):[],f.certificate_lifecycle?certificateStates(desk):[],
 ]);
 const stats=[
  ...(f.marks_dispute?[{id:"ax-disputes",label:"Marks questions open",n:disputes.length,urgent:true}]:[]),
  ...(f.proctoring_review?[{id:"ax-flags",label:"Proctoring to review",n:reviews.length+flagged.length,urgent:true}]:[]),
  ...(f.makeup_extension?[{id:"ax-makeup",label:"Make-up / extension pending",n:makeups.length,urgent:true}]:[]),
  ...(fb?[{id:"ax-feedback",label:"Feedback replies",n:fb.rows.reduce((a,r)=>a+Number(r.n||0),0),urgent:false}]:[]),
  ...(f.question_void_rescore&&desk.wide?[{id:"ax-adjust",label:"Score changes made",n:adjustments.length,urgent:false}]:[]),
  ...(f.certificate_lifecycle&&desk.wide?[{id:"ax-cert",label:"Certificate changes",n:certs.length,urgent:false}]:[]),
 ];
 return <Frame portalHeader={{role:roleName[kind],path:base[kind],signedIn:true}}><div className="wrap portal admin-shell ax-stack">
  <a className="textlink" href={back[kind][0]}>{back[kind][1]}</a>
  <header className="ax-hero"><div><p className="admin-kicker">Learning quality</p><h1>Academic desk</h1><p className="ax-sub">Handle marks questions, proctoring reviews, make-up requests, feedback and certificate changes in one place. Items that need a decision come first.</p></div></header>
  {message&&<p role="status" className="ax-note">{message}</p>}
  <nav className="ax-stats" aria-label="Academic desk summary">{stats.map(x=><a key={x.id} href={"#"+x.id} className={"ax-stat"+(x.n&&x.urgent?" is-urgent":"")}><strong>{x.n}</strong><span>{x.label}</span></a>)}</nav>
  {f.marks_dispute&&<section className="ax-card" aria-labelledby="ax-disputes"><h2 id="ax-disputes">Marks questions<span className="ax-count">{disputes.length}</span></h2>
   {!disputes.length&&<p className="ax-empty">No open questions.</p>}
   {disputes.map(d=><div key={d.id} className="ax-item"><p><strong>{d.name}</strong> · {d.slug} · {d.batch} · Day {d.day} · {d.question_index===null?"Whole test":"Question "+(d.question_index+1)}</p><p>{d.student_note}</p>
    <Decide intent="dispute-resolve" id={d.id} action={action} options={[["resolved","Mark resolved"],["rejected","Reject"]]}/></div>)}</section>}
  {f.proctoring_review&&<section className="ax-card" aria-labelledby="ax-flags"><h2 id="ax-flags">Proctoring flags<span className="ax-count">{reviews.length}</span></h2>
   {!reviews.length&&<p className="ax-empty">No reviews waiting.</p>}
   {reviews.map(r=><div key={r.id} className="ax-item"><p><strong>{r.name}</strong> · {r.slug} · {r.batch} · Day {r.day}</p><p>{r.flag_summary}</p><p className="ax-meta">Status: {r.status}</p>{r.student_reply&&<p>Student reply: {r.student_reply}</p>}
    <Decide intent="flag-decide" id={r.id} action={action} options={[["cleared","Clear the flag"],["upheld","Uphold the flag"]]}/></div>)}
   <h3>Flagged tests without a review</h3>
   {!flagged.length&&<p className="ax-empty">None.</p>}
   {flagged.map(t=><form key={t.application_id+t.day} method="post" action={action} className="ax-item"><input type="hidden" name="intent" value="flag-open"/><input type="hidden" name="application" value={t.application_id}/><input type="hidden" name="day" value={t.day}/>
    <p><strong>{t.name}</strong> · {t.slug} · {t.batch} · Day {t.day} · {t.violations} warnings · {t.status}</p><button className="btn secondary">Open a review</button></form>)}</section>}
  {f.makeup_extension&&<section className="ax-card" aria-labelledby="ax-makeup"><h2 id="ax-makeup">Make-up and extension requests<span className="ax-count">{makeups.length}</span></h2>
   {!makeups.length&&<p className="ax-empty">No pending requests.</p>}
   {makeups.map(m=><div key={m.id} className="ax-item"><p><strong>{m.name}</strong> · {m.slug} · {m.batch} · {m.kind==="makeup"?"Make-up":"Extension"}{m.day?" · Day "+m.day:""}{m.requested_until?" · until "+m.requested_until:""}</p><p>{m.reason}</p>
    <Decide intent="makeup-decide" id={m.id} action={action} options={[["approved","Approve"],["rejected","Reject"]]}/></div>)}</section>}
  {fb&&<section className="ax-card" aria-labelledby="ax-feedback"><h2 id="ax-feedback">Student feedback<span className="ax-count">{fb.rows.length}</span></h2>
   {!fb.rows.length&&<p className="ax-empty">No feedback yet.</p>}
   {fb.rows.length>0&&<div className="ax-table student-table-wrap"><table><caption>Average by batch</caption><thead><tr><th>Course</th><th>Batch</th><th>Replies</th><th>Rating</th><th>Pace</th></tr></thead><tbody>{fb.rows.map(r=><tr key={r.slug+r.batch}><td>{r.slug}</td><td>{r.batch}</td><td>{r.n}</td><td>{r.rating}</td><td>{r.pace??"-"}</td></tr>)}</tbody></table></div>}
   {fb.comments.map((c,i)=><p key={i} className="ax-item">{c.comment} <span className="ax-meta">{c.slug} · {c.batch}</span></p>)}</section>}
  {f.question_void_rescore&&desk.wide&&<section className="ax-card" aria-labelledby="ax-adjust"><h2 id="ax-adjust">Void or re-score a question</h2>
   <p>Scores of finished tests are recalculated. No attempt is deleted. Every change is saved in the change history.</p>
   <form method="post" action={action} className="ax-form ax-grid"><input type="hidden" name="intent" value="adjust"/>
    <label>Course slug<input name="slug" required maxLength={90}/></label><label>Batch<input name="batch" required maxLength={30}/></label>
    <label>Day (1 to 5)<input name="day" type="number" min={1} max={5} required/></label><label>Question number<input name="question" type="number" min={1} max={30} required/></label>
    <label>Action<select name="action"><option value="rescore">Re-score (change the right answer)</option><option value="void">Void (remove from scores)</option></select></label>
    <label>New right answer number, for re-score (0 is the first option)<input name="answer" type="number" min={0} max={5}/></label>
    <label>Reason<textarea name="reason" required minLength={5} maxLength={500}/></label><button className="btn primary">Apply change</button></form>
   {adjustments.map((a,i)=><p key={i} className="ax-item">{a.slug} · {a.batch} · Day {a.day} · Q{a.question_index+1} · {a.action} · {a.affected_attempts} scores changed · {a.reason} <span className="ax-meta">{a.actor} · {a.created_at.slice(0,10)}</span></p>)}</section>}
  {f.certificate_lifecycle&&desk.wide&&<section className="ax-card" aria-labelledby="ax-cert"><h2 id="ax-cert">Certificate states</h2>
   <p>Hold, correct or reissue an issued certificate. Issue and revoke work as before.</p>
   <form method="post" action={action} className="ax-form ax-grid"><input type="hidden" name="intent" value="cert"/>
    <label>Application ID<input name="application" required maxLength={80} placeholder="Copy it from Admin → Applications"/></label>
    <label>Action<select name="action"><option value="hold">Hold</option><option value="release">Release hold</option><option value="correct">Correct the name</option><option value="reissue">Reissue with a new number</option></select></label>
    <label>Corrected name (for correct only)<input name="name" maxLength={120} placeholder="Only needed when the action is Correct the name"/></label>
    <label>Reason<textarea name="reason" required minLength={5} maxLength={500}/></label><button className="btn primary">Save</button></form>
   {certs.map(c=><p key={c.certificate_id} className="ax-item">{c.certificate_id} · {c.state}{c.replaced_by_certificate_id?" · replaced by "+c.replaced_by_certificate_id:""}{c.replaces_certificate_id?" · replaces "+c.replaces_certificate_id:""} <span className="ax-meta">{c.updated_at.slice(0,10)}</span></p>)}</section>}
 </div></Frame>;
}
