import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare,FormData} from "miniflare";
const root="dist/server",O="https://site.test";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid",ADMIN_PASSWORD:"test-admin-secret-0123456789"}});
const admin={authorization:"Bearer test-admin-secret-0123456789"};
try{
 const db=await mf.getD1Database("DB");
 for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
 const body=()=>{const f=new FormData();
  const set=o=>Object.entries(o).forEach(([k,v])=>f.set(k,String(v)));
  set({submissionMode:"online",program:"step",facultyName:"Mr. Vikul Kumar",email:"vikul@example.invalid",qualification:"M.Tech",title:"AWS Cloud & DevOps",track:"Computer Science and Engineering",format:"regular",level:"Basic front-end technologies",hours:15,lectureCount:10,daysCount:5,delivery:"Hybrid",summary:"Industry style AWS delivery workflow from set up to deployment and monitoring.",tools:"AWS Console, Docker, Jenkins, Terraform",outcome:"Deploy a containerised app on AWS",signedBy:"Mr. Vikul Kumar",signedOn:"2026-12-15"});
  for(let d=1;d<=5;d++)set({["co"+d]:"Outcome "+d,["topic"+d]:"Topic "+d,["practical"+d]:"Lab "+d,["theory"+d]:1,["lab"+d]:2});
  return f;};
 assert.equal((await mf.dispatchFetch(O+"/admin/add-course/submit",{method:"POST",redirect:"manual",headers:{origin:O},body:body()})).status,403);
 const r=await mf.dispatchFetch(O+"/admin/add-course/submit",{method:"POST",redirect:"manual",headers:{origin:O,...admin},body:body()});
 const loc=r.headers.get("location");console.log(r.status,loc,JSON.stringify((await db.prepare("select email,active from faculty_profiles").all()).results));
 assert.equal(r.status,303);assert.match(loc,/^\/admin\?course=faculty-/);
 const p=await db.prepare("SELECT status,title FROM faculty_proposals").first();assert.equal(p.status,"approved");
 const slug=loc.match(/course=([^&]+)/)[1];
 const courses=await (await mf.dispatchFetch(O+"/courses",{redirect:"manual"})).text();
 assert.match(courses,/AWS Cloud (&amp;|&) DevOps/);
 const page=await mf.dispatchFetch(O+"/courses/"+slug,{redirect:"manual"});console.log("course page",page.status);assert.equal(page.status,200);
 const bad=new FormData();bad.set("email","x");
 assert.match((await mf.dispatchFetch(O+"/admin/add-course/submit",{method:"POST",redirect:"manual",headers:{origin:O,...admin},body:bad})).headers.get("location"),/status=invalid/);
 // Flexible day count: an 8-day course shows 8 days everywhere, and survives an admin edit.
 const f8=new FormData();
 const set8=o=>Object.entries(o).forEach(([k,v])=>f8.set(k,String(v)));
 set8({submissionMode:"online",program:"step",facultyName:"Ms. Eight Days",email:"eight@example.invalid",qualification:"M.Tech",title:"Eight Day Studio",track:"Computer Science and Engineering",format:"regular",level:"None",hours:16,lectureCount:3,daysCount:8,delivery:"Online",summary:"A longer course that runs for eight class days from basics to project.",tools:"Editor",outcome:"Ship a small project",signedBy:"Ms. Eight Days",signedOn:"2026-12-15"});
 for(let d=1;d<=5;d++)set8({["co"+d]:"Outcome "+d});
 for(let d=1;d<=8;d++)set8({["topic"+d]:"Topic "+d+" long",["practical"+d]:"Lab "+d+" long",["theory"+d]:1,["lab"+d]:1});
 const r8=await mf.dispatchFetch(O+"/admin/add-course/submit",{method:"POST",redirect:"manual",headers:{origin:O,...admin},body:f8});
 assert.equal(r8.status,303);assert.match(r8.headers.get("location"),/^\/admin\?course=faculty-/);
 const slug8=r8.headers.get("location").match(/course=([^&]+)/)[1];
 const prop=await db.prepare("SELECT days FROM faculty_proposals WHERE title='Eight Day Studio'").first();
 assert.equal(JSON.parse(prop.days).length,8);
 const det=JSON.parse((await db.prepare("SELECT value FROM admin_settings WHERE key=?").bind("course-teaching-details:"+slug8).first()).value);
 assert.equal(det.lectures,8,"lectures follow the number of days, not a separate figure");
 const page8=await (await mf.dispatchFetch(O+"/courses/"+slug8,{redirect:"manual"})).text();
 for(let d=1;d<=8;d++)assert.match(page8.replaceAll("<!-- -->",""),new RegExp("Topic "+d+" long"),"public page lists day "+d);
 // Too few unit rows for the stated number of days is refused.
 const bad8=new FormData();for(const [k,v] of f8.entries())if(k!=="topic8")bad8.set(k,v);
 assert.match((await mf.dispatchFetch(O+"/admin/add-course/submit",{method:"POST",redirect:"manual",headers:{origin:O,...admin},body:bad8})).headers.get("location"),/status=invalid/);
 // Editing the course keeps all 8 days.
 const ed=new URLSearchParams();
 const sete=o=>Object.entries(o).forEach(([k,v])=>ed.set(k,String(v)));
 sete({slug:slug8,title:"Eight Day Studio",blurb:"A longer course that runs for eight class days.",outcome:"Ship a small project",status:"soon",batch:"batch-1",dayTotal:8});
 for(let i=0;i<8;i++)sete({["topic"+i]:"Edited topic "+(i+1),["practical"+i]:"Edited lab "+(i+1)});
 const er=await mf.dispatchFetch(O+"/forms/admin/course",{method:"POST",redirect:"manual",headers:{origin:O,...admin,"content-type":"application/x-www-form-urlencoded"},body:ed.toString()});
 assert.equal(er.status,303);
 const saved=JSON.parse((await db.prepare("SELECT days FROM course_settings WHERE slug=?").bind(slug8).first()).days);
 assert.equal(saved.length,8);assert.equal(saved[7][0],"Edited topic 8");
 // "Launch / configure": a draft created with 3 days keeps exactly 3 days.
 const dr=new URLSearchParams({slug:"studio-three-days",visibility:"draft",create:"yes",title:"Three Day Studio",track:"Computer Science and Engineering",format:"regular",summary:"A short three day studio course.",outcome:"Build a tiny demo",instructor:"Someone",tools:"Editor",dayTotal:"3"});
 for(let i=0;i<3;i++){dr.set("topic"+i,"Draft topic "+(i+1));dr.set("practical"+i,"Draft lab "+(i+1));}
 const drr=await mf.dispatchFetch(O+"/forms/admin/control/catalogue",{method:"POST",redirect:"manual",headers:{origin:O,...admin,"content-type":"application/x-www-form-urlencoded"},body:dr.toString()});
 assert.equal(drr.status,303);
 const def=JSON.parse((await db.prepare("SELECT definition FROM course_catalogue WHERE slug='studio-three-days'").first()).definition);
 assert.equal(def.days.length,3);
 console.log("add-course ok");
}finally{await mf.dispose();}
