import "../faculty-restyle.css";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {Frame} from "@/app/ui";
import {PortalAccount,PortalNotice,Stats} from "@/app/portal-ui";
import {facultyAccess} from "@/lib/faculty-auth";
import {facultyFor,money} from "@/lib/portals";
import {getCourses} from "@/lib/enrollment";
import {TRACKS} from "@/lib/courses";
import {facultyCategories,getPolicy,INDEPENDENT_PROGRAM,deliveryModeList} from "@/lib/programme-core";
import {getProgram} from "@/lib/programs";
import {expertHistory,expertStatusLabel,expertWorkspace,getExpert,listExpertProposals,proposalHistory} from "@/lib/expert";

export const dynamic="force-dynamic";
export const metadata={title:"Expert workspace",robots:{index:false,follow:false}};
const notes:Record<string,[string,boolean]>={
 resubmitted:["Thank you. Your answer is with the reviewers.",true],"proposal-sent":["Proposal submitted for review.",true],"proposal-revised":["Proposal updated and sent for review again.",true],
 invalid:["Nothing was saved. Check the form.",false],comment:["Please add a short reply of at least 3 characters.",false],transition:["That is not possible in the current status.",false],stale:["The status changed just now. Reload and try again.",false],missing:["Not found.",false],
 "proposal-not-approved":["Only approved experts can submit proposals.",false],"proposal-invalid":["Check the proposal form. Title, track, description, objectives, curriculum, duration, delivery, prerequisites and assessment are required.",false],"proposal-comment":["Please add a short reply of at least 3 characters.",false],"proposal-missing":["Proposal not found or not waiting for changes.",false],
};
const when=(s:string)=>s.slice(0,16).replace("T"," ");
const label=(c:string)=>c.replaceAll("_"," ").replace(/^./,m=>m.toUpperCase());

export default async function ExpertPage({searchParams}:{searchParams:Promise<{notice?:string}>}){
 const [h,p]=await Promise.all([headers(),searchParams]);
 const {account,identity:user}=await facultyAccess(h);
 if(!user&&!account)redirect("/faculty/login");
 const faculty=user?await facultyFor(user):null;
 const expert=faculty?await getExpert(faculty.id):null;
 if(!faculty||!expert)redirect("/faculty");
 const email=account?.email??user?.email??"";
 const [history,workspace,proposals,courses,policy]=await Promise.all([expertHistory(faculty.id),expertWorkspace(faculty.id),listExpertProposals(faculty.id),getCourses(),getPolicy(INDEPENDENT_PROGRAM)]);
 const approved=expert.review_status==="approved";
 const needsReply=expert.review_status==="additional_info_required"||expert.review_status==="changes_requested";
 const names=new Map<string,string>();
 for(const g of workspace.groups)names.set(g.programme,(await getProgram(g.programme))?.name??g.programme);
 const proposalHist=await Promise.all(proposals.map(x=>proposalHistory(x.id)));
 const notice=p.notice&&Object.hasOwn(notes,p.notice)?notes[p.notice]:undefined;
 const categories=policy.facultyCategories.length?policy.facultyCategories:[...facultyCategories];
 const modes=policy.deliveryModes.length?policy.deliveryModes:[...deliveryModeList];
 const proposalFields=(x?:typeof proposals[number])=><>
  <div className="portal-fields">
   <label>Title<input name="title" required minLength={3} maxLength={100} defaultValue={x?.title}/></label>
   <label>Track<select name="track" defaultValue={x?.track??TRACKS[0]}>{TRACKS.map(t=><option key={t}>{t}</option>)}</select></label>
   <label>Duration<input name="duration" required maxLength={80} placeholder="For example, 20 hours over 5 days" defaultValue={x?.duration??""}/></label>
   <label>Delivery method<select name="delivery" defaultValue={x?.delivery??modes[0]}>{modes.map(m=><option key={m} value={m}>{label(m)}</option>)}</select></label>
   <label>Prerequisites<input name="prerequisites" required maxLength={80} placeholder="Enter None if there are none" defaultValue={x?.prerequisites??""}/></label>
   <label>Proposed dates (optional)<input name="proposedDates" maxLength={200} defaultValue={x?.proposed_dates??""}/></label>
   <label>Price proposal in ₹ (optional)<input name="price" inputMode="decimal" maxLength={12} defaultValue={x?.price_paise?(x.price_paise/100).toFixed(2):""}/></label>
   <label>Tools or software (optional)<input name="tools" maxLength={250}/></label>
  </div>
  <label>Description<textarea name="description" required minLength={20} maxLength={800} rows={3} defaultValue={x?.summary}/></label>
  <label>Objectives<textarea name="objectives" required minLength={10} maxLength={300} rows={2} defaultValue={x?.objectives??""}/></label>
  <label>Curriculum (one line per class day; add “ | practical work” if you like)<textarea name="curriculum" required rows={6} defaultValue={x?.curriculum??""}/></label>
  <label>Assessment method<textarea name="assessment" required minLength={5} maxLength={300} rows={2} defaultValue={x?.assessment??""}/></label>
  <label>Supporting links (https, one per line, up to 5)<textarea name="links" rows={2} defaultValue={x?.links??""}/></label>
 </>;
 return <Frame portalHeader={{role:"Faculty",path:"/faculty/expert",signedIn:true}}><div className="wrap portal admin-shell faculty-shell">
  <header className="admin-hero"><div><p className="admin-kicker">Short Course Studio</p><h1>Expert workspace</h1><p>{faculty.name} · {expert.organisation}</p></div><PortalAccount email={email} path="/faculty/expert" facultyUsername={account?.username}/></header>
  <div className="admin-workspace">
   <a className="textlink" href="/faculty">Back to Faculty Portal</a>
   {notice&&<PortalNotice message={notice[0]} ok={notice[1]}/>}
   <section className="panel portal-panel" aria-label="Registration status"><h2>Registration status</h2>
    <p><span className="k-pill">{expertStatusLabel[expert.review_status]}</span></p>
    {!approved&&<p className="mutedbox">You cannot be assigned to a course until your registration is approved. {expert.review_status==="approved"?"":"Payout details are asked only after approval."}</p>}
    <ul className="portal-checklist">{history.map(x=><li key={x.id}><strong>{expertStatusLabel[x.status as keyof typeof expertStatusLabel]??x.status}</strong><span>{when(x.created_at)} · {x.comment}</span></li>)}</ul>
    {needsReply&&<form method="post" action="/faculty/expert/act" className="formpanel"><input type="hidden" name="op" value="resubmit"/><h3>Answer the reviewer</h3>
     <div className="portal-fields">
      <label>Full name<input name="name" required minLength={2} maxLength={100} defaultValue={faculty.name}/></label>
      <label>Phone<input name="phone" type="tel" required maxLength={28} defaultValue={expert.phone}/></label>
      <label>Organisation<input name="organisation" required maxLength={120} defaultValue={expert.organisation}/></label>
      <label>Designation<input name="designation" required maxLength={100} defaultValue={faculty.designation}/></label>
      <label>Qualification<input name="qualification" required maxLength={150} defaultValue={faculty.qualification}/></label>
      <label>Category<select name="category" defaultValue={expert.category}>{categories.map(c=><option key={c} value={c}>{label(c)}</option>)}</select></label>
      <label>Availability<input name="availability" required maxLength={300} defaultValue={expert.availability}/></label>
      <label>Portfolio link (optional)<input name="portfolio" type="url" maxLength={500} defaultValue={expert.portfolio_url}/></label>
     </div>
     <label>Experience<textarea name="experience" required maxLength={600} rows={3} defaultValue={expert.experience}/></label>
     <label>Areas of expertise<textarea name="expertise" required maxLength={600} rows={3} defaultValue={expert.expertise}/></label>
     <label className="check"><input type="checkbox" name="declaration" value="yes" required/> I confirm these details are true.</label>
     <label>Your reply to the reviewer<textarea name="reply" required minLength={3} maxLength={1000} rows={3}/></label>
     <button className="btn primary">Send to reviewers</button></form>}
   </section>
   {approved&&<>
    <section className="panel portal-panel" aria-label="My teaching"><h2>My programmes, courses and batches</h2>
     <Stats items={[["Assigned batches",workspace.batches],["Earned",money(workspace.earned)],["Paid",money(workspace.paid)],["Outstanding",money(workspace.earned-workspace.paid)]]}/>
     {workspace.groups.length?workspace.groups.map(g=><div key={g.programme}><h3>{names.get(g.programme)}</h3>
      <ul className="panel portal-checklist faculty-ledger-list">{g.items.map(a=><li key={a.slug+"/"+a.batch}><strong>{courses.find(c=>c.slug===a.slug)?.title??a.slug} · {a.batch}</strong><span>{money(a.earned)} earned · {money(a.paid)} paid</span></li>)}</ul></div>)
      :<p className="mutedbox">No batches are assigned to you yet.</p>}
     <p>Manage classes in <a className="textlink" href="/faculty?view=teaching">Assigned batches</a>. Add your payout details in <a className="textlink" href="/faculty?view=income">Income</a>; they are asked only now that you are approved.</p>
    </section>
    <section className="panel portal-panel" aria-label="Course proposals"><h2>Course proposals</h2>
     {proposals.map((x,i)=><article key={x.id} className="panel portal-panel faculty-proposal-card"><h3>{x.title}</h3><p>{x.track} · {x.delivery??"—"} · {x.duration??"—"} · <strong>{x.status.replaceAll("_"," ")}</strong></p>
      {proposalHist[i].map((e,j)=><p key={j} className="mutedbox">{when(e.created_at)} · {e.reviewer} · {e.status.replaceAll("_"," ")}: {e.comment}</p>)}
      {x.status==="revision_requested"&&<form method="post" action="/faculty/expert/act" className="formpanel"><input type="hidden" name="op" value="revise"/><input type="hidden" name="id" value={x.id}/>{proposalFields(x)}
       <label>Your reply<textarea name="reply" required minLength={3} maxLength={1000} rows={2}/></label><button className="btn primary">Send revised proposal</button></form>}
     </article>)}
     <form method="post" action="/faculty/expert/act" className="formpanel"><input type="hidden" name="op" value="proposal"/><h3>Submit a new course proposal</h3>{proposalFields()}<button className="btn primary">Submit proposal</button></form>
    </section></>}
  </div>
 </div></Frame>;
}
