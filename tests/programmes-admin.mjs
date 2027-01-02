import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
const root="dist/server";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid"}});
const owner={"oai-authenticated-user-id":"admin","oai-authenticated-user-email":"admin@example.invalid"};
const admin2={"oai-authenticated-user-id":"admin-2","oai-authenticated-user-email":"second.admin@example.invalid"};
const coord={"oai-authenticated-user-id":"coord-1","oai-authenticated-user-email":"coord@example.com"};
const finance={"oai-authenticated-user-id":"fin-1","oai-authenticated-user-email":"fin@example.com"};
const get=(path,headers={})=>scopedFetch(mf,"https://site.test"+path,{headers,redirect:"manual"});
const post=(path,data,headers)=>scopedFetch(mf,"https://site.test"+path,{method:"POST",headers:{...headers,"Content-Type":"application/x-www-form-urlencoded",Origin:"https://site.test"},body:new URLSearchParams(data).toString(),redirect:"manual"});
const A="/admin/programmes/action",S="/staff/programmes/action";
const loc=r=>decodeURIComponent((r.headers.get("Location")||"").replace(/\+/g," "));
const policyForm=(o={})=>({op:"policy",slug:"scs-corporate",minPaid:"5",maxCapacity:"40",minDays:"1",maxDays:"5",deliveryModes:"online",facultyCategories:"industry",externalExperts:"yes",expertApprovalRequired:"yes",payment:"full_upfront",discounts:"yes",attendancePercent:"75",certificatePassMark:"60",rescheduleAllowed:"yes",notify:"yes",...o});
const strip=s=>s.replace(/nonce="[^"]*"/g,"").replace(/\d{10,}/g,"");
try{
 const db=await mf.getD1Database("DB");
 for(const file of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 const fixtures=await seedFixtureCourses(db);
 const cslug=fixtures[0].slug,ctitle=fixtures[0].title;
 const one=async(sql,...b)=>db.prepare(sql).bind(...b).first();
 const count=async(sql,...b)=>(await one(sql,...b)).n;
 let publicBefore=[strip(await (await get("/programs")).text()),strip(await (await get("/courses")).text())];
 const stepBefore=JSON.stringify([await one("SELECT * FROM programs WHERE slug='step'"),await one("SELECT * FROM programme_profiles WHERE slug='step'"),await one("SELECT * FROM programme_policies WHERE slug='step'")]);

 // Page lists STEP and the seeded independent programme with status.
 let page=await (await get("/admin/programmes",owner)).text();
 assert.match(page,/Manage programmes/);assert.match(page,/>STEP</);assert.match(page,/SCS Independent Programme/);assert.match(page,/Active/);

 // Create.
 const form=(o={})=>({op:"create",slug:"scs-corporate",name:"SCS Corporate",code:"scc",kind:"corporate",tagline:"For teams",description:"Corporate cohorts.",objectives:"Upskill teams",institution:"Acme",audience:"Employees",logoUrl:"https://example.com/logo.png",ownership:"Short Course Studio",coordinatorEmail:"coord@example.com",certificateAuthority:"Short Course Studio",colour:"#112233",...o});
 let r=await post(A,form({name:"x"}),owner);assert.match(loc(r),/ok=0.*2 to 60/);
 r=await post(A,form({slug:"Bad Slug"}),owner);assert.match(loc(r),/ok=0.*Slug/);
 r=await post(A,form({slug:"step"}),owner);assert.match(loc(r),/ok=0.*STEP/);
 r=await post(A,form({logoUrl:"javascript:alert(1)"}),owner);assert.match(loc(r),/ok=0.*Logo/);
 r=await post(A,form({code:"SCSI"}),owner);assert.match(loc(r),/ok=0.*code is already used/);
 assert.equal(await count("SELECT COUNT(*) n FROM programs WHERE slug='scs-corporate'"),0,"failed creates leave nothing behind");
 r=await post(A,form(),owner);assert.match(loc(r),/ok=1.*created/);
 const prog=await one("SELECT * FROM programs WHERE slug='scs-corporate'");
 assert.equal(prog.name,"SCS Corporate");assert.equal(prog.visible,0,"new programmes start hidden");
 const prof=await one("SELECT * FROM programme_profiles WHERE slug='scs-corporate'");
 assert.equal(prof.code,"SCC");assert.equal(prof.kind,"corporate");assert.equal(prof.status,"active");assert.equal(prof.institution,"Acme");
 assert.ok(await one("SELECT 1 x FROM programme_policies WHERE slug='scs-corporate'"));
 r=await post(A,form(),owner);assert.match(loc(r),/ok=0.*already exists/);
 assert.equal(await count("SELECT COUNT(*) n FROM admin_audit WHERE action='create programme' AND target='scs-corporate'"),1);
 assert.ok(await count("SELECT COUNT(*) n FROM admin_audit WHERE action='save programme profile' AND target='scs-corporate'")>=1);

 // Rename the seeded independent programme.
 r=await post(A,{op:"profile",slug:"scs-independent",name:"SCS Experts Programme",code:"SCSI",kind:"independent",tagline:"Expert-led",description:"Independent courses.",objectives:"",institution:"",audience:"Students",logoUrl:"",ownership:"SCS",coordinatorEmail:"",certificateAuthority:"Short Course Studio",colour:"#1d4ed8"},owner);
 assert.match(loc(r),/ok=1/);assert.equal((await one("SELECT name FROM programs WHERE slug='scs-independent'")).name,"SCS Experts Programme");
 await post(A,{op:"profile",slug:"scs-independent",name:"SCS Independent Programme",code:"SCSI",kind:"independent",tagline:"Expert-led",description:"Independent courses.",objectives:"",institution:"",audience:"Students",logoUrl:"",ownership:"SCS",coordinatorEmail:"",certificateAuthority:"Short Course Studio",colour:"#1d4ed8"},owner);
 assert.equal((await one("SELECT name FROM programs WHERE slug='scs-independent'")).name,"SCS Independent Programme");

 // Policy validation.
 const v0=(await one("SELECT version FROM programme_policies WHERE slug='scs-corporate'")).version;
 r=await post(A,policyForm({minPaid:"50",maxCapacity:"40"}),owner);assert.match(loc(r),/ok=0.*cannot be more than the maximum capacity/);
 r=await post(A,policyForm({minDays:"6",maxDays:"5"}),owner);assert.match(loc(r),/ok=0.*days/);
 r=await post(A,policyForm({minPaid:"abc"}),owner);assert.match(loc(r),/ok=0.*whole numbers/);
 r=await post(A,policyForm({attendancePercent:"101"}),owner);assert.match(loc(r),/ok=0/);
 r=await post(A,{...policyForm(),deliveryModes:"teleport"},owner);assert.match(loc(r),/ok=0.*delivery/);
 r=await post(A,{...policyForm(),facultyCategories:"alien"},owner);assert.match(loc(r),/ok=0.*instructor/);
 assert.equal((await one("SELECT version FROM programme_policies WHERE slug='scs-corporate'")).version,v0,"rejected policies save nothing");
 // Existing applicants are not touched by a policy change.
 await db.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,payment_state,order_id) VALUES ('SCS-P1','h','"+cslug+"','batch-1','Pri One','p1@example.com','Col','2026-01-01T00:00:00Z',123400,'verified','paid','op1')").run();
 const appBefore=JSON.stringify(await one("SELECT * FROM applications WHERE id='SCS-P1'"));
 r=await post(A,policyForm({minPaid:"10",maxCapacity:"0"}),owner);assert.match(loc(r),/ok=1.*new rounds only/);
 const pol=JSON.parse((await one("SELECT json FROM programme_policies WHERE slug='scs-corporate'")).json);
 assert.equal(pol.minPaid,10);assert.equal(pol.maxCapacity,0);assert.deepEqual(pol.deliveryModes,["online"]);assert.equal(pol.attendancePercent,75);assert.equal(pol.certificatePassMark,60);assert.equal(pol.installments,false);
 assert.equal((await one("SELECT version FROM programme_policies WHERE slug='scs-corporate'")).version,v0+1);
 assert.equal(JSON.stringify(await one("SELECT * FROM applications WHERE id='SCS-P1'")),appBefore,"existing applicant terms are unchanged");
 // Min paid and max capacity are separate fields.
 r=await post(A,policyForm({minPaid:"5",maxCapacity:"5"}),owner);assert.match(loc(r),/ok=1/);
 // Installments: allowed for non-independent, never for independent.
 r=await post(A,policyForm({payment:"installments",installments:"yes"}),owner);assert.match(loc(r),/ok=1/);
 r=await post(A,{...policyForm({slug:"scs-independent"}),payment:"installments",installments:"yes"},owner);assert.match(loc(r),/ok=0.*Installments are disabled for independent/);
 r=await post(A,policyForm({slug:"scs-independent",minPaid:"500",maxCapacity:"0"}),owner);assert.match(loc(r),/ok=1/);
 assert.equal(JSON.parse((await one("SELECT json FROM programme_policies WHERE slug='scs-independent'")).json).installments,false);
 r=await post(A,policyForm({slug:"step"}),owner);assert.match(loc(r),/ok=0.*STEP/);

 // Detail view: course, faculty, reports link.
 await db.prepare("INSERT INTO course_programs(slug,program) VALUES (?,?)").bind(cslug,"scs-corporate").run();
 // Public snapshot after the course sits in the hidden programme; later admin changes must not alter it.
 publicBefore=[strip(await (await get("/programs")).text()),strip(await (await get("/courses")).text())];
 await db.prepare("INSERT INTO faculty_profiles(id,email,name,department,designation,active,created_at) VALUES ('f1','fac@example.com','Assigned Expert','CSE','Expert',1,'2026-01-01')").run();
 await db.prepare("INSERT INTO faculty_assignments(slug,batch,faculty_id) VALUES (?,?,?)").bind(cslug,"batch-1","f1").run();
 page=await (await get("/admin/programmes?p=scs-corporate",owner)).text();
 assert.match(page,/Programme details/);assert.match(page,new RegExp(ctitle.replace(/[.*+?^${}()|[\]\\]/g,"\\$&").replace(/&/g,"(?:&|&amp;)")));assert.match(page,/Assigned Expert/);assert.match(page,/\/admin\/reports\?programme=scs-corporate/);assert.match(page,/Minimum paid enrolments/);

 // Status: inactive programmes cannot take new courses; archive keeps history; STEP untouched.
 r=await post(A,{op:"status",slug:"scs-independent",status:"inactive"},owner);assert.match(loc(r),/ok=1/);
 assert.equal((await one("SELECT status FROM programme_profiles WHERE slug='scs-independent'")).status,"inactive");
 const other=fixtures[1]?.slug;
 if(other){
  r=await post("/forms/admin/control/course-program",{slug:other,program:"scs-independent"},owner);
  assert.equal(await count("SELECT COUNT(*) n FROM course_programs WHERE slug=?",other),0,"an inactive programme takes no new course");
 }
 r=await post(A,{op:"status",slug:"scs-independent",status:"inactive"},owner);assert.match(loc(r),/ok=0.*already/);
 r=await post(A,{op:"status",slug:"scs-corporate",status:"archived"},owner);assert.match(loc(r),/ok=1/);
 assert.equal((await one("SELECT program FROM course_programs WHERE slug=?",cslug)).program,"scs-corporate","archive keeps the course link");
 assert.ok(await one("SELECT 1 x FROM programs WHERE slug='scs-corporate'"),"archive never deletes");
 assert.equal((await one("SELECT visible FROM programs WHERE slug='scs-corporate'")).visible,0);
 r=await post(A,{op:"status",slug:"scs-corporate",status:"active"},owner);assert.match(loc(r),/ok=1/);
 r=await post(A,{op:"status",slug:"scs-corporate",status:"nonsense"},owner);assert.match(loc(r),/ok=0/);
 r=await post(A,{op:"status",slug:"step",status:"archived"},owner);assert.match(loc(r),/ok=0.*STEP/);
 r=await post(A,{op:"profile",slug:"step",name:"Renamed",kind:"institutional",colour:"#0f766e"},owner);assert.match(loc(r),/ok=0.*STEP/);
 assert.equal(JSON.stringify([await one("SELECT * FROM programs WHERE slug='step'"),await one("SELECT * FROM programme_profiles WHERE slug='step'"),await one("SELECT * FROM programme_policies WHERE slug='step'")]),stepBefore,"STEP is untouched");
 assert.ok(await count("SELECT COUNT(*) n FROM admin_audit WHERE action='set programme status'")>=3);
 await post(A,{op:"status",slug:"scs-independent",status:"active"},owner);

 // Staff management: owner only.
 r=await post(A,{op:"staff",slug:"scs-corporate",email:"coord@example.com",role:"coordinator",active:"yes"},admin2);assert.equal(r.status,403,"a non-owner admin cannot manage programme staff");
 r=await post(A,{op:"staff",slug:"scs-corporate",email:"coord@example.com",role:"coordinator",active:"yes"},owner);assert.match(loc(r),/ok=1/);
 r=await post(A,{op:"staff",slug:"scs-corporate",email:"fin@example.com",role:"finance",active:"yes"},owner);assert.match(loc(r),/ok=1/);
 r=await post(A,{op:"staff",slug:"scs-corporate",email:"bad",role:"coordinator",active:"yes"},owner);assert.match(loc(r),/ok=0/);
 r=await post(A,{op:"staff",slug:"step",email:"coord@example.com",role:"coordinator",active:"yes"},owner);assert.match(loc(r),/ok=0/);
 assert.equal(await count("SELECT COUNT(*) n FROM programme_staff WHERE programme='scs-corporate'"),2);
 assert.ok(await count("SELECT COUNT(*) n FROM admin_audit WHERE action='set programme staff'")>=2);
 // Only the owner (or the admin API key) is a full administrator; any other signed-in account is refused.
 r=await post(A,policyForm({minPaid:"6"}),admin2);assert.equal(r.status,403);
 r=await post(A,{op:"create",...form({slug:"scs-extra",code:"EXT"})},admin2);assert.equal(r.status,403);

 // Coordinator is scoped to their own programme.
 page=await (await get("/staff/programmes",coord)).text();
 assert.match(page,/SCS Corporate/);assert.doesNotMatch(page,/SCS Independent Programme/);assert.doesNotMatch(page,/Create a programme/);
 assert.match(await (await get("/staff/programmes?p=scs-corporate",coord)).text(),/Save policy/);
 assert.doesNotMatch(await (await get("/staff/programmes?p=scs-independent",coord)).text(),/Save policy/,"no detail view for another programme");
 r=await post(S,policyForm({minPaid:"8"}),coord);assert.match(loc(r),/ok=1/);
 assert.equal(JSON.parse((await one("SELECT json FROM programme_policies WHERE slug='scs-corporate'")).json).minPaid,8);
 r=await post(S,policyForm({slug:"scs-independent",minPaid:"1"}),coord);assert.equal(r.status,403);
 assert.equal(JSON.parse((await one("SELECT json FROM programme_policies WHERE slug='scs-independent'")).json).minPaid,500);
 r=await post(S,{op:"profile",slug:"scs-independent",tagline:"hacked",description:"x"},coord);assert.equal(r.status,403);
 r=await post(S,{op:"profile",slug:"step",tagline:"hacked"},coord);assert.equal(r.status,403);
 r=await post(S,{op:"status",slug:"scs-corporate",status:"archived"},coord);assert.equal(r.status,403,"a coordinator cannot archive");
 r=await post(S,{op:"create",...form({slug:"scs-extra",code:"EXT"})},coord);assert.equal(r.status,403);
 r=await post(S,{op:"staff",slug:"scs-corporate",email:"coord@example.com",role:"coordinator",active:"yes"},coord);assert.equal(r.status,403);
 // A coordinator may edit descriptive fields only; name, code and status stay.
 r=await post(S,{op:"profile",slug:"scs-corporate",name:"Hijacked",code:"ZZZ",kind:"independent",tagline:"New tagline",description:"New description",objectives:"New objectives",institution:"Acme Ltd",audience:"Teams",logoUrl:""},coord);assert.match(loc(r),/ok=1/);
 const after=await one("SELECT * FROM programs WHERE slug='scs-corporate'"),afterProf=await one("SELECT * FROM programme_profiles WHERE slug='scs-corporate'");
 assert.equal(after.name,"SCS Corporate");assert.equal(after.tagline,"New tagline");assert.equal(afterProf.code,"SCC");assert.equal(afterProf.kind,"corporate");assert.equal(afterProf.objectives,"New objectives");
 // Finance programme staff and strangers cannot manage the programme.
 r=await post(S,policyForm({minPaid:"2"}),finance);assert.equal(r.status,403);
 r=await post(S,policyForm({minPaid:"2"}),{"oai-authenticated-user-id":"nobody","oai-authenticated-user-email":"nobody@example.com"});assert.equal(r.status,403);
 r=await post(S,policyForm({minPaid:"2"}),{});assert.equal(r.status,403);
 r=await scopedFetch(mf,"https://site.test"+A,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded",Origin:"https://evil.test",...owner},body:"op=status&slug=scs-corporate&status=inactive",redirect:"manual"});assert.equal(r.status,403,"cross-origin posts are refused");
 await post(A,{op:"staff",slug:"scs-corporate",email:"coord@example.com",role:"coordinator",active:"no"},owner);
 r=await post(S,policyForm({minPaid:"3"}),coord);assert.equal(r.status,403,"a switched-off coordinator loses access");
 assert.equal((await get("/staff/programmes",coord)).status===200,false,"no page for a switched-off coordinator");

 // Audit rows exist for every kind of change.
 for(const a of ["create programme","save programme profile","save programme policy","set programme status","set programme staff","save program"])assert.ok(await count("SELECT COUNT(*) n FROM admin_audit WHERE action=?",a)>=1,"audit "+a);

 // Public pages are unchanged by a hidden programme.
 const publicAfter=[strip(await (await get("/programs")).text()),strip(await (await get("/courses")).text())];
 assert.equal(publicAfter[0],publicBefore[0],"/programs unchanged");
 assert.equal(publicAfter[1],publicBefore[1],"/courses unchanged");
 assert.doesNotMatch(publicAfter[0],/SCS Corporate/);
 console.log("PASS: manage programmes, policies and programme-scoped access");
}finally{await mf.dispose();}
