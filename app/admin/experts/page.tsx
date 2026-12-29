import "../s3-admin.css";
import {headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {expertCounts,expertHistory,expertReviewer,expertStatusLabel,expertStatuses,expertTransitions,getExpert,isOwnerSession,listExpertProposals,listExperts,proposalHistory} from "@/lib/expert";

export const dynamic="force-dynamic";
export const metadata={title:"Expert review",robots:{index:false,follow:false},referrer:"same-origin" as const};
const notes:Record<string,[string,boolean]>={
 saved:["Saved.",true],invalid:["Nothing was saved. Check the request.",false],comment:["A comment of at least 3 characters is required.",false],transition:["That change is not allowed from the current status.",false],
 demo:["This expert needs a demo. Tick “Demo completed” before approving.",false],missing:["Expert not found.",false],stale:["Someone else changed this expert just now. Reload and try again.",false],
 "proposal-saved":["Proposal decision saved.",true],"proposal-comment":["A comment of at least 3 characters is required.",false],"proposal-blocked":["That proposal cannot be decided now (already decided, or the expert is not approved).",false],"proposal-invalid":["Proposal decision not saved.",false],"proposal-missing":["Proposal not found.",false],
};
const when=(s:string)=>s.slice(0,16).replace("T"," ");

export default async function Page({searchParams}:{searchParams:Promise<{status?:string;expert?:string;notice?:string}>}){
 const [h,p]=await Promise.all([headers(),searchParams]);
 const actor=await expertReviewer(new Request("https://site.invalid/admin/experts",{headers:h}));
 if(!actor){
  if(!h.get("oai-authenticated-user-id"))redirect("/admin/login");
  notFound();
 }
 const role=isOwnerSession(new Request("https://site.invalid/",{headers:h}))?"Admin":"Staff";
 const status=p.status&&(expertStatuses as readonly string[]).includes(p.status)?p.status:undefined;
 const [counts,rows,open]=await Promise.all([expertCounts(),listExperts(status),p.expert?getExpert(p.expert):Promise.resolve(null)]);
 const [history,proposals]=open?await Promise.all([expertHistory(open.faculty_id),listExpertProposals(open.faculty_id)]):[[],[]];
 const proposalHist=await Promise.all(proposals.map(x=>proposalHistory(x.id)));
 const notice=p.notice&&Object.hasOwn(notes,p.notice)?notes[p.notice]:undefined;
 const tab=(s:string|undefined,label:string,n:number)=><a key={label} className={"s3a-badge"+(s===status?"":" s3a-badge--warn")} href={"/admin/experts"+(s?"?status="+s:"")}>{label} ({n})</a>;
 return <Frame portalHeader={{role:role==="Admin"?"Admin":"Staff",path:"/admin/experts",signedIn:true}}><div className="wrap portal s3a-page-shell">
  {role==="Admin"&&<a className="textlink s3a-back-link" href="/admin">Back to admin</a>}
  <section className="panel formpanel s3a-card" aria-labelledby="ex-h">
   <div className="s3a-page-head"><div className="s3a-page-head-copy"><span className="s3a-badge">Expert reviewers</span><h1 id="ex-h">Expert review</h1><p>External expert registrations and course proposals for the independent programme. Every decision needs a comment, which is kept in the history.</p></div></div>
   {notice&&<p role="status" className={notice[1]?"success":"error"}>{notice[0]}</p>}
   <div className="s3a-app-card-chips">{tab(undefined,"All",Object.values(counts).reduce((a,b)=>a+b,0))}{expertStatuses.map(s=>tab(s,expertStatusLabel[s],counts[s]??0))}</div>
   {rows.length?<ul className="s3a-record-list">{rows.map(r=><li key={r.faculty_id} className={"s3a-app-card"+(r.review_status==="submitted"?" has-alert":"")}>
    <div className="s3a-app-card-top"><strong>{r.name}</strong><div className="s3a-app-card-chips"><span className="s3a-badge">{expertStatusLabel[r.review_status]}</span>{r.demo_required?<span className="s3a-badge s3a-badge--warn">Demo required</span>:null}</div></div>
    <p className="s3a-mono">{r.designation} · {r.organisation} · {r.category.replaceAll("_"," ")} · updated {when(r.updated_at)}</p>
    <a className="btn secondary" href={"/admin/experts?expert="+r.faculty_id+(status?"&status="+status:"")+"#expert-open"}>Open</a>
   </li>)}</ul>:<p className="mutedbox">No experts in this list.</p>}
  </section>
  {p.expert&&!open&&<p className="mutedbox">Expert not found.</p>}
  {open&&<section id="expert-open" className="panel formpanel s3a-card" aria-labelledby="ex-open-h">
   <div className="s3a-page-head"><div className="s3a-page-head-copy"><span className="s3a-badge">{expertStatusLabel[open.review_status]}</span><h2 id="ex-open-h">{open.name}</h2><p>{open.designation} · {open.organisation}</p></div></div>
   <dl className="faculty-profile-details">
    <div><dt>Email</dt><dd>{open.email}</dd></div><div><dt>Phone</dt><dd>{open.phone}</dd></div><div><dt>Qualification</dt><dd>{open.qualification}</dd></div>
    <div><dt>Category</dt><dd>{open.category.replaceAll("_"," ")}</dd></div><div><dt>Availability</dt><dd>{open.availability}</dd></div>
    <div><dt>Portfolio</dt><dd>{open.portfolio_url?<a className="textlink" href={open.portfolio_url} target="_blank" rel="noopener noreferrer">{open.portfolio_url}</a>:"Not given"}</dd></div>
    <div><dt>Declaration accepted</dt><dd>{open.declaration_at?when(open.declaration_at):"No"}</dd></div>
    <div><dt>Experience</dt><dd style={{whiteSpace:"pre-wrap"}}>{open.experience}</dd></div><div><dt>Expertise</dt><dd style={{whiteSpace:"pre-wrap"}}>{open.expertise}</dd></div>
   </dl>
   <h3>Review history</h3>
   <ul className="s3a-record-list">{history.map(x=><li key={x.id} className="s3a-app-card"><div className="s3a-app-card-top"><strong>{expertStatusLabel[x.status as keyof typeof expertStatusLabel]??x.status}</strong><span className="s3a-mono">{when(x.created_at)} · {x.reviewer}</span></div><p style={{margin:0,whiteSpace:"pre-wrap"}}>{x.comment}</p></li>)}</ul>
   <form className="formpanel" method="post" action="/admin/experts/act"><input type="hidden" name="op" value="demo"/><input type="hidden" name="id" value={open.faculty_id}/>
    <p>Demo session: <strong>{open.demo_required?"required before approval":"not required"}</strong></p>
    <button className="btn secondary" name="on" value={open.demo_required?"no":"yes"}>{open.demo_required?"Do not require a demo":"Require a demo"}</button></form>
   {expertTransitions[open.review_status].length>0&&<form className="formpanel" method="post" action="/admin/experts/act"><input type="hidden" name="op" value="review"/><input type="hidden" name="id" value={open.faculty_id}/>
    <h3>Decision</h3>
    <label>Move to<select name="to">{expertTransitions[open.review_status].map(s=><option key={s} value={s}>{expertStatusLabel[s]}</option>)}</select></label>
    <label>Comment (shown to the expert)<textarea name="comment" required minLength={3} maxLength={1000} rows={3}/></label>
    <label className="check"><input type="checkbox" name="demoDone" value="yes"/> Demo completed</label>
    <button className="btn primary">Save decision</button></form>}
   <h3>Course proposals</h3>
   {proposals.length?<ul className="s3a-record-list">{proposals.map((x,i)=><li key={x.id} className="s3a-app-card">
    <div className="s3a-app-card-top"><strong>{x.title}</strong><span className="s3a-badge">{x.status.replaceAll("_"," ")}</span></div>
    <p className="s3a-mono">{x.track} · {x.delivery??"—"} · {x.duration??"—"}{x.price_paise?" · proposed price ₹"+(x.price_paise/100).toFixed(2):""}{x.proposed_dates?" · dates: "+x.proposed_dates:""}</p>
    <p style={{margin:0,whiteSpace:"pre-wrap"}}>{x.summary}</p>
    {x.objectives&&<p style={{margin:0,whiteSpace:"pre-wrap"}}><strong>Objectives:</strong> {x.objectives}</p>}
    {x.curriculum&&<p style={{margin:0,whiteSpace:"pre-wrap"}}><strong>Curriculum:</strong> {x.curriculum}</p>}
    {x.prerequisites&&<p style={{margin:0}}><strong>Prerequisites:</strong> {x.prerequisites}</p>}
    {x.assessment&&<p style={{margin:0}}><strong>Assessment:</strong> {x.assessment}</p>}
    {x.links&&<p style={{margin:0,whiteSpace:"pre-wrap"}}><strong>Supporting links:</strong> {x.links}</p>}
    {proposalHist[i].map((e,j)=><p key={j} className="mutedbox" style={{margin:0}}>{when(e.created_at)} · {e.reviewer} · {e.status.replaceAll("_"," ")}: {e.comment}</p>)}
    {x.status==="submitted"&&<form className="formpanel" method="post" action="/admin/experts/act"><input type="hidden" name="op" value="proposal"/><input type="hidden" name="id" value={open.faculty_id}/><input type="hidden" name="proposal" value={x.id}/>
     <label>Comment<textarea name="comment" required minLength={3} maxLength={1000} rows={2}/></label>
     <div className="actions"><button className="btn primary" name="decision" value="approved">Approve</button><button className="btn secondary" name="decision" value="changes_requested">Request changes</button><button className="btn secondary" name="decision" value="rejected">Reject</button></div></form>}
   </li>)}</ul>:<p className="mutedbox">No proposals yet.</p>}
  </section>}
 </div></Frame>;
}
