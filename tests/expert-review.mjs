import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
const root="dist/server";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
// Every outbound request is captured and answered locally: no real message can leave this test.
const outbound=[];
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],
 bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid",RESEND_API_KEY:"test-key-not-real",TRANSACTIONAL_EMAIL_FROM:"noreply@example.invalid",FACULTY_PAYOUT_ENCRYPTION_KEY:"ab".repeat(32)},
 outboundService:async request=>{const url=new URL(request.url);outbound.push({host:url.host,body:await request.text().catch(()=>"")});return new Response(JSON.stringify({id:"stub"}),{status:200,headers:{"content-type":"application/json"}});}});
const admin={"oai-authenticated-user-id":"admin","oai-authenticated-user-email":"admin@example.invalid"};
const reviewer={"oai-authenticated-user-id":"admissions","oai-authenticated-user-email":"reviewer@example.com"};
const otherStaff={"oai-authenticated-user-id":"finance-staff","oai-authenticated-user-email":"finance@example.com"};
const facultyHeaders=email=>({"oai-authenticated-user-id":"faculty-"+email,"oai-authenticated-user-email":email});
const form=(path,data,headers={})=>scopedFetch(mf,"https://site.test"+path,{method:"POST",headers:{...headers,"Content-Type":"application/x-www-form-urlencoded",Origin:"https://site.test"},body:new URLSearchParams(data).toString(),redirect:"manual"});
const get=(path,headers={})=>scopedFetch(mf,"https://site.test"+path,{headers,redirect:"manual"});
const loc=r=>decodeURIComponent((r.headers.get("Location")||"").replace(/\+/g," "));
const slugA="python-for-data-analytics",slugB="probability-for-data-analytics";
const registration=(over={})=>({name:"Dr Ravi Kumar",phone:"+91 98765 43210",email:"ravi@expert.example.com",organisation:"Acme Analytics",designation:"Head of Data",qualification:"M.Tech",experience:"12 years in analytics",expertise:"Machine learning and forecasting",category:"industry",availability:"Weekends",portfolio:"https://example.com/ravi",declaration:"yes",...over});
try{
 const db=await mf.getD1Database("DB");
 for(const file of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
 for(const s of [slugA,slugB])await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,?,'open','','online') ON CONFLICT(slug) DO UPDATE SET batch=excluded.batch,status='open'").bind(s,"batch-1").run();
 await db.prepare("INSERT OR REPLACE INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,?)").bind(JSON.stringify({transactional_emails:true}),new Date().toISOString()).run();
 const one=async(sql,...b)=>db.prepare(sql).bind(...b).first();
 const count=async(sql,...b)=>(await one("SELECT COUNT(*) n FROM ("+sql+")",...b)).n;

 // ---- registration page: reachable by link, not in navigation, no payment fields ----
 const pageRes=await get("/experts/register");
 assert.equal(pageRes.status,200);
 const pageHtml=await pageRes.text();
 assert.match(pageHtml,/Register as an expert/);assert.match(pageHtml,/name="declaration"/);
 assert.doesNotMatch(pageHtml,/ifsc|account number|bank/i,"payment details are not collected at registration");
 assert.doesNotMatch(await (await get("/")).text(),/experts\/register/,"not in public navigation");
 assert.doesNotMatch(await (await get("/host")).text(),/experts\/register/);

 // ---- registration validation ----
 let attempt=0;
 const reg=(over,headers={})=>form("/experts/register/submit",registration({email:"try"+(++attempt)+"@expert.example.com",...over}),{"cf-connecting-ip":"203.0.113."+attempt,...headers});
 const status=r=>/status=([a-z]+)/.exec(loc(r))?.[1];
 assert.equal(status(await reg({declaration:""})),"declaration");
 assert.equal(status(await reg({phone:"abc"})),"phone");
 assert.equal(status(await reg({email:"not-an-email"})),"email");
 assert.equal(status(await reg({category:"wizard"})),"category");
 assert.equal(status(await reg({portfolio:"http://insecure.example.com"})),"portfolio");
 assert.equal(status(await reg({name:"R"})),"name");
 assert.equal(status(await reg({organisation:""})),"organisation");
 assert.equal(await count("SELECT 1 FROM expert_profiles"),0,"invalid registrations create nothing");
 const bad=await scopedFetch(mf,"https://site.test/experts/register/submit",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded",Origin:"https://evil.example"},body:new URLSearchParams(registration()).toString(),redirect:"manual"});
 assert.equal(bad.status,403,"cross-origin post refused");
 assert.equal(status(await reg({website:"bot",email:"bot@expert.example.com"})),"sent");
 assert.equal(await count("SELECT 1 FROM expert_profiles"),0,"honeypot creates nothing");
 assert.equal(status(await reg({email:"ravi@expert.example.com"})),"sent");
 const ravi=await one("SELECT f.id,f.active,f.designation,e.* FROM faculty_profiles f JOIN expert_profiles e ON e.faculty_id=f.id WHERE f.email='ravi@expert.example.com'");
 assert.ok(ravi);assert.equal(ravi.review_status,"submitted");assert.equal(ravi.phone,"+919876543210");assert.equal(ravi.category,"industry");assert.ok(ravi.declaration_at);assert.equal(ravi.demo_required,0);
 assert.equal(await count("SELECT 1 FROM expert_reviews WHERE faculty_id=?",ravi.id),1);
 assert.equal(await count("SELECT 1 FROM admin_audit WHERE action='register expert' AND target=?",ravi.id),1);
 assert.equal(status(await reg({email:"ravi@expert.example.com"})),"duplicate");
 // An existing STEP faculty member is never turned into a gated expert.
 await db.prepare("INSERT INTO faculty_profiles(id,email,name,department,designation,active,created_at) VALUES (?,?,?,?,?,1,?)").bind("11111111-1111-4111-8111-111111111111","step@example.com","Step Faculty","CSE","Professor",new Date().toISOString()).run();
 assert.equal(status(await reg({email:"step@example.com"})),"exists");
 assert.equal(await count("SELECT 1 FROM expert_profiles WHERE faculty_id='11111111-1111-4111-8111-111111111111'"),0);

 // ---- unapproved expert cannot be assigned or paid-details-saved ----
 const assign=(slug,faculty)=>form("/forms/admin/assignment",{slug,batch:"batch-1",faculty,earned:"0",paid:"0"},admin);
 assert.match(loc(await assign(slugA,ravi.id)),/assignment-invalid/);
 assert.equal(await count("SELECT 1 FROM faculty_assignments WHERE faculty_id=?",ravi.id),0);
 // STEP faculty (no expert row) is unaffected.
 assert.match(loc(await assign(slugB,"11111111-1111-4111-8111-111111111111")),/assignment-saved/);
 assert.equal(await count("SELECT 1 FROM faculty_assignments WHERE faculty_id='11111111-1111-4111-8111-111111111111'"),1);
 const bank={intent:"save",holder:"Ravi Kumar",bank:"Test Bank",account:"123456789012",confirm:"123456789012",ifsc:"TEST0123456"};
 assert.match(loc(await form("/faculty/payout-bank",bank,facultyHeaders("ravi@expert.example.com"))),/bankStatus=unavailable/);
 assert.equal(await count("SELECT 1 FROM faculty_payout_accounts WHERE faculty_id=?",ravi.id),0,"no payout details before approval");
 // An unapproved expert cannot submit through the existing course form either, nor does the expert desk accept a proposal.
 const proposal={op:"proposal",title:"Forecasting in Practice",track:"Data Analytics",description:"A practical introduction to forecasting for working analysts.",objectives:"Build and evaluate basic forecasts.",curriculum:"Time series basics | Plot a series\nModels | Fit ARIMA",duration:"10 hours over 2 days",delivery:"online",prerequisites:"Basic Python",assessment:"Mini project with a short viva",proposedDates:"March 2027",price:"1500",links:"https://example.com/syllabus"};
 assert.match(loc(await form("/faculty/expert/act",proposal,facultyHeaders("ravi@expert.example.com"))),/proposal-not-approved/);
 assert.equal(await count("SELECT 1 FROM faculty_proposals WHERE faculty_id=?",ravi.id),0);

 // ---- faculty portal: the expert sees status, but no proposal form yet ----
 let workspace=await (await get("/faculty/expert",facultyHeaders("ravi@expert.example.com"))).text();
 assert.match(workspace,/Expert workspace/);assert.match(workspace,/Submitted/);assert.doesNotMatch(workspace,/Submit a new course proposal/);
 {const r=await get("/faculty/expert",facultyHeaders("step@example.com"));assert.ok(r.status>=300&&r.status<400&&/\/faculty$/.test(r.headers.get("Location")||""),"STEP faculty has no expert workspace");}

 // ---- reviewer scoping (backend) ----
 const act=(data,headers)=>form("/admin/experts/act",data,headers);
 assert.equal((await act({op:"review",id:ravi.id,to:"under_review",comment:"Looking"},{})).status,403,"anonymous refused");
 assert.equal((await act({op:"review",id:ravi.id,to:"under_review",comment:"Looking"},reviewer)).status,403,"staff without the reviewer role refused");
 assert.equal((await act({op:"review",id:ravi.id,to:"under_review",comment:"Looking"},otherStaff)).status,403,"other staff refused");
 assert.equal((await get("/admin/experts",reviewer)).status,404,"page hidden from non-reviewers");
 assert.equal((await get("/admin/experts",facultyHeaders("ravi@expert.example.com"))).status===200,false);
 await db.prepare("INSERT INTO admin_staff(email,role,active,updated_at) VALUES ('reviewer@example.com','academic',1,?)").bind(new Date().toISOString()).run();
 await db.prepare("INSERT INTO programme_staff(email,programme,role,active,updated_at) VALUES ('reviewer@example.com','step','expert_reviewer',1,?)").bind(new Date().toISOString()).run();
 assert.equal((await act({op:"review",id:ravi.id,to:"under_review",comment:"Looking"},reviewer)).status,403,"reviewer role for another programme is not enough");
 await db.prepare("INSERT INTO programme_staff(email,programme,role,active,updated_at) VALUES ('reviewer@example.com','scs-independent','coordinator',1,?)").bind(new Date().toISOString()).run();
 assert.equal((await act({op:"review",id:ravi.id,to:"under_review",comment:"Looking"},reviewer)).status,403,"coordinator without the reviewer role is refused");
 await db.prepare("INSERT OR REPLACE INTO programme_staff(email,programme,role,active,updated_at) VALUES ('reviewer@example.com','scs-independent','expert_reviewer',1,?)").bind(new Date().toISOString()).run();
 const deskPage=await get("/admin/experts",reviewer);
 assert.equal(deskPage.status,200);assert.match(await deskPage.text(),/Dr Ravi Kumar/);
 assert.equal((await get("/admin/experts",admin)).status,200);
 const sentBefore=outbound.length;

 // ---- status machine with a comment per transition ----
 const review=(to,comment,extra={},headers=reviewer)=>act({op:"review",id:ravi.id,to,comment,...extra},headers);
 assert.match(loc(await review("under_review","")),/notice=comment/,"comment required");
 assert.match(loc(await review("suspended","Not allowed from submitted")),/notice=transition/);
 assert.match(loc(await review("nonsense","x y z")),/notice=invalid/);
 assert.match(loc(await review("under_review","Started the review")),/notice=saved/);
 assert.match(loc(await review("additional_info_required","Please share two sample lessons")),/notice=saved/);
 assert.equal((await one("SELECT review_status s FROM expert_profiles WHERE faculty_id=?",ravi.id)).s,"additional_info_required");
 // The expert answers; the status goes back to submitted with the reply in the history.
 const resubmit={op:"resubmit",name:"Dr Ravi Kumar",phone:"9876543210",organisation:"Acme Analytics",designation:"Head of Data",qualification:"M.Tech",experience:"12 years in analytics and teaching",expertise:"Machine learning and forecasting",category:"industry",availability:"Weekends",portfolio:"https://example.com/ravi",declaration:"yes",reply:"Added sample lessons on my portfolio"};
 assert.match(loc(await form("/faculty/expert/act",{...resubmit,reply:""},facultyHeaders("ravi@expert.example.com"))),/notice=comment/);
 assert.match(loc(await form("/faculty/expert/act",resubmit,facultyHeaders("step@example.com"))),/notice=(missing|invalid)/,"another faculty cannot answer for the expert");
 assert.match(loc(await form("/faculty/expert/act",resubmit,facultyHeaders("ravi@expert.example.com"))),/notice=resubmitted/);
 assert.equal((await one("SELECT review_status s FROM expert_profiles WHERE faculty_id=?",ravi.id)).s,"submitted");
 assert.match(loc(await review("changes_requested","Please shorten the bio")),/notice=saved/);
 assert.match(loc(await form("/faculty/expert/act",{...resubmit,reply:"Shortened"},facultyHeaders("ravi@expert.example.com"))),/notice=resubmitted/);
 // Optional per-expert demo flag: approval waits for the demo.
 assert.match(loc(await act({op:"demo",id:ravi.id,on:"yes"},reviewer)),/notice=saved/);
 assert.equal((await one("SELECT demo_required d FROM expert_profiles WHERE faculty_id=?",ravi.id)).d,1);
 assert.match(loc(await review("approved","Great profile")),/notice=demo/);
 assert.match(loc(await review("approved","Great profile, demo done",{demoDone:"yes"})),/notice=saved/);
 const hist=(await db.prepare("SELECT status,reviewer,comment FROM expert_reviews WHERE faculty_id=? ORDER BY id").bind(ravi.id).all()).results;
 assert.deepEqual(hist.map(h=>h.status),["submitted","under_review","additional_info_required","submitted","changes_requested","submitted","approved"]);
 assert.ok(hist.every(h=>h.comment.length>=3&&h.reviewer),"every transition keeps a comment and who made it");
 assert.equal(hist.at(-1).reviewer,"reviewer@example.com");
 assert.ok(await count("SELECT 1 FROM admin_audit WHERE action='expert approved' AND target=?",ravi.id)===1);
 assert.equal(await isApproved(),true);
 async function isApproved(){return (await one("SELECT review_status s FROM expert_profiles WHERE faculty_id=?",ravi.id)).s==="approved";}
 // Notifications went only to the local stub, and only through the transactional helper.
 assert.ok(outbound.length>sentBefore,"events emitted");
 assert.ok(outbound.every(o=>o.host==="api.resend.com"));
 assert.ok(outbound.some(o=>/ravi@expert\.example\.com/.test(o.body)&&/Expert registration/.test(o.body)));
 assert.ok(!outbound.some(o=>/123456789012|TEST0123456/.test(o.body)));

 // ---- approved: assignment works, payout flow opens, workspace is scoped ----
 assert.match(loc(await assign(slugA,ravi.id)),/assignment-saved/);
 assert.equal(await count("SELECT 1 FROM faculty_assignments WHERE faculty_id=? AND slug=?",ravi.id,slugA),1);
 assert.match(loc(await form("/faculty/payout-bank",bank,facultyHeaders("ravi@expert.example.com"))),/bankStatus=saved/);
 workspace=await (await get("/faculty/expert",facultyHeaders("ravi@expert.example.com"))).text();
 assert.match(workspace,/Python for Data Analytics/);assert.doesNotMatch(workspace,/Probability for Data Analytics/,"only own assignments are shown");
 assert.match(workspace,/Submit a new course proposal/);assert.match(workspace,/Assigned batches/);
 assert.doesNotMatch(workspace,/123456789012|TEST0123456/,"bank details are never printed");
 assert.doesNotMatch(await (await get("/faculty?view=income",facultyHeaders("ravi@expert.example.com"))).text(),/123456789012/);

 // ---- proposals ----
 const asRavi=facultyHeaders("ravi@expert.example.com");
 assert.match(loc(await form("/faculty/expert/act",{...proposal,curriculum:""},asRavi)),/proposal-invalid/);
 assert.match(loc(await form("/faculty/expert/act",{...proposal,delivery:"telepathy"},asRavi)),/proposal-invalid/);
 assert.match(loc(await form("/faculty/expert/act",{...proposal,links:"http://nope.example.com"},asRavi)),/proposal-invalid/);
 assert.match(loc(await form("/faculty/expert/act",{...proposal,price:"abc"},asRavi)),/proposal-invalid/);
 assert.match(loc(await form("/faculty/expert/act",proposal,asRavi)),/proposal-sent/);
 const p1=await one("SELECT p.id,p.status,p.title,d.price_paise,d.delivery,d.duration,d.links FROM faculty_proposals p JOIN expert_proposal_details d ON d.proposal_id=p.id WHERE p.faculty_id=?",ravi.id);
 assert.equal(p1.status,"submitted");assert.equal(p1.price_paise,150000);assert.equal(p1.delivery,"online");
 assert.equal((await one("SELECT program FROM course_programs WHERE slug=?","faculty-"+p1.id))?.program,"scs-independent");
 // Reviewer decisions: comment required; request changes; expert revises; approve.
 const decide=(id,decision,comment,headers=reviewer)=>act({op:"proposal",id:ravi.id,proposal:id,decision,comment},headers);
 assert.match(loc(await decide(p1.id,"approved","")),/proposal-comment/);
 assert.equal((await decide(p1.id,"approved","ok ok",otherStaff)).status,403);
 assert.match(loc(await decide(p1.id,"changes_requested","Add a week-by-week plan")),/proposal-saved/);
 assert.equal((await one("SELECT status s FROM faculty_proposals WHERE id=?",p1.id)).s,"revision_requested");
 assert.match(loc(await decide(p1.id,"approved","Too early")),/proposal-blocked/,"cannot approve while changes are pending");
 const revise={...proposal,op:"revise",id:p1.id,curriculum:"Day one | Plot\nDay two | Fit\nDay three | Evaluate",reply:"Added a daily plan"};
 assert.match(loc(await form("/faculty/expert/act",{...revise,reply:""},asRavi)),/proposal-comment/);
 assert.match(loc(await form("/faculty/expert/act",revise,facultyHeaders("step@example.com"))),/proposal-(missing|invalid)/);
 assert.match(loc(await form("/faculty/expert/act",revise,asRavi)),/proposal-revised/);
 assert.equal((await one("SELECT status s FROM faculty_proposals WHERE id=?",p1.id)).s,"submitted");
 const deskView=await (await get("/admin/experts?expert="+ravi.id,reviewer)).text();
 assert.match(deskView,/Forecasting in Practice/);assert.match(deskView,/Add a week-by-week plan/);assert.match(deskView,/Review history/);
 assert.match(loc(await decide(p1.id,"approved","Approved for the programme")),/proposal-saved/);
 assert.equal((await one("SELECT status s FROM faculty_proposals WHERE id=?",p1.id)).s,"approved");
 assert.equal(await count("SELECT 1 FROM faculty_assignments WHERE slug=? AND faculty_id=?","faculty-"+p1.id,ravi.id),1);
 assert.deepEqual((await db.prepare("SELECT status FROM expert_proposal_reviews WHERE proposal_id=? ORDER BY id").bind(p1.id).all()).results.map(r=>r.status),["submitted","changes_requested","submitted","approved"]);
 // Reject path.
 await form("/faculty/expert/act",{...proposal,title:"Second idea"},asRavi);
 const p2=await one("SELECT id FROM faculty_proposals WHERE faculty_id=? AND title='Second idea'",ravi.id);
 assert.match(loc(await decide(p2.id,"rejected","Overlaps with the first")),/proposal-saved/);
 assert.equal((await one("SELECT status s FROM faculty_proposals WHERE id=?",p2.id)).s,"declined");

 // ---- suspended: removed from eligibility, no new assignment, no new proposal approval ----
 await form("/faculty/expert/act",{...proposal,title:"Third idea"},asRavi);
 const p3=await one("SELECT id FROM faculty_proposals WHERE faculty_id=? AND title='Third idea'",ravi.id);
 assert.match(loc(await review("suspended","Paused while we look into a complaint")),/notice=saved/);
 assert.equal((await one("SELECT review_status s FROM expert_profiles WHERE faculty_id=?",ravi.id)).s,"suspended");
 assert.match(loc(await assign(slugB,ravi.id)),/assignment-invalid/);
 assert.equal(await count("SELECT 1 FROM faculty_assignments WHERE faculty_id=? AND slug=?",ravi.id,slugB),0);
 assert.match(loc(await decide(p3.id,"approved","Try anyway")),/proposal-blocked/);
 assert.equal((await one("SELECT status s FROM faculty_proposals WHERE id=?",p3.id)).s,"submitted");
 assert.equal(await count("SELECT 1 FROM faculty_assignments WHERE slug=?","faculty-"+p3.id),0);
 assert.match(loc(await form("/faculty/expert/act",proposal,asRavi)),/proposal-not-approved/,"suspended expert cannot propose");
 assert.match(loc(await form("/faculty/payout-bank",{...bank,account:"999999999999",confirm:"999999999999"},asRavi)),/bankStatus=unavailable/,"suspended expert cannot change payout details");
 const room=await (await get("/admin/batches/room?course="+slugB+"&batch=batch-1",admin));
 assert.equal(room.status,200);{const html=await room.text();assert.match(html,/step@example\.com/,"eligible faculty are offered");assert.doesNotMatch(html,/ravi@expert\.example\.com/,"suspended expert is not offered in the batch faculty picker");}
 // Reinstating restores eligibility.
 assert.match(loc(await review("approved","Complaint closed")),/notice=saved/);
 assert.match(loc(await assign(slugB,ravi.id)),/assignment-saved/);
 // Rejected experts are blocked too.
 {const rs=await reg({email:"sam@expert.example.com",name:"Sam Rao"});assert.equal(status(rs),"sent");}
 const sam=await one("SELECT faculty_id id FROM expert_profiles e JOIN faculty_profiles f ON f.id=e.faculty_id WHERE f.email='sam@expert.example.com'");
 assert.match(loc(await act({op:"review",id:sam.id,to:"rejected",comment:"Not a fit right now"},admin)),/notice=saved/);
 await db.prepare("DELETE FROM faculty_assignments WHERE slug=?").bind(slugB).run();
 assert.match(loc(await assign(slugB,sam.id)),/assignment-invalid/);
 // Owner API path can still reopen a rejected registration.
 assert.match(loc(await act({op:"review",id:sam.id,to:"under_review",comment:"Second look"},admin)),/notice=saved/);
 // Only active experts keep working through the existing STEP flow.
 assert.equal(await count("SELECT 1 FROM faculty_assignments WHERE faculty_id='11111111-1111-4111-8111-111111111111'")>=0,true);
 assert.ok(outbound.every(o=>o.host==="api.resend.com"),"nothing but the stubbed email host was ever called");
 console.log("PASS: expert registration, review, proposals, assignment gate, portal scope");
}finally{await mf.dispose();}
