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
 const body=()=>{const f=new FormData();
  const set=o=>Object.entries(o).forEach(([k,v])=>f.set(k,String(v)));
  set({submissionMode:"online",facultyName:"Mr. Vikul Kumar",email:"vikul@example.invalid",qualification:"M.Tech",title:"AWS Cloud & DevOps",track:"Computer Science and Engineering",format:"regular",level:"Basic front-end technologies",hours:15,lectureCount:10,daysCount:5,delivery:"Hybrid",summary:"Industry style AWS delivery workflow from set up to deployment and monitoring.",tools:"AWS Console, Docker, Jenkins, Terraform",outcome:"Deploy a containerised app on AWS",signedBy:"Mr. Vikul Kumar",signedOn:"2026-12-15"});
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
 console.log("add-course ok");
}finally{await mf.dispose();}
