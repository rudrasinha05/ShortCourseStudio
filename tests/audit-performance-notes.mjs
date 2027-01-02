// Closure of two notes in docs/audit/performance.md:
//  1. /staff/programme-reports answered 307 for the "reports" staff role (decision: correct access rule, asserted here).
//  2. The admin faculty directory was ~740 KB for 60 faculty (cause: each card rendered twice, as HTML and again in the streamed page data).
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {activatePortal} from "./helpers/scoped-fetch.mjs";
import {seedFixtureCourses} from "./helpers/seed-courses.mjs";

const root="dist/server",origin="https://site.test",ownerEmail="owner@example.invalid";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:ownerEmail}});
const who=(id,email)=>({"oai-authenticated-user-id":id,"oai-authenticated-user-email":email});
const get=(path,headers)=>mf.dispatchFetch(origin+path,{headers,redirect:"manual"});
try{
 const d=await mf.getD1Database("DB");
 for(const f of (await readdir("drizzle")).filter(f=>f.endsWith(".sql")).sort())for(const sql of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(sql.trim())await d.prepare(sql.trim()).run();
 await seedFixtureCourses(d);
 const now=new Date().toISOString();
 const staff=async(id,email,role)=>{await d.prepare("INSERT INTO admin_staff(email,role,active,updated_at) VALUES(?,?,1,?)").bind(email,role,now).run();const i=who(id,email);return {...i,cookie:(await activatePortal(mf,i,"/staff")).cookie};};
 const reportsRole=await staff("st-rep","reports.role@example.invalid","reports");
 const financeRole=await staff("st-fin","finance.role@example.invalid","finance");
 const admissions=await staff("st-adm","adm.role@example.invalid","admissions");
 const ownerI=who("site-owner",ownerEmail),owner={...ownerI,cookie:(await activatePortal(mf,ownerI,"/admin")).cookie};

 // ---- 1. programme reports access ----
 // The programme report shows money and instructor remuneration. By design (lib/programme-reports.ts reportScope) it is open to the owner, finance staff and programme coordinators only;
 // the general "reports" staff role has its own page (/staff/reports) and gets the normal "not for you" redirect here, and 403 on the CSV.
 const r307=await get("/staff/programme-reports",reportsRole);
 assert.equal(r307.status,307);assert.match(r307.headers.get("location"),/^\/login\?return_to=/);
 assert.equal((await get("/staff/programme-reports/export",reportsRole)).status,403);
 assert.equal((await get("/staff/programme-reports",admissions)).status,307);
 assert.equal((await get("/staff/programme-reports",financeRole)).status,200,"finance staff can open it");
 assert.equal((await get("/staff/programme-reports/export",financeRole)).status,200);
 assert.equal((await get("/admin/programme-reports",owner)).status,200);

 // ---- 2. faculty directory weight ----
 for(let i=1;i<=60;i++){
  const id="00000000-0000-4000-9000-"+String(i).padStart(12,"0");
  await d.prepare("INSERT INTO faculty_profiles(id,email,name,department,designation,qualification,active,created_at,bio) VALUES(?,?,?,?,?,?,1,?,?)").bind(id,"faculty"+i+"@example.invalid","Faculty "+i,"CSE","Assistant Professor","M.Tech",now,"Teaches core computer science subjects with ten years of industry and classroom experience.").run();
  for(let k=0;k<4;k++)await d.prepare("INSERT INTO faculty_assignments(slug,batch,faculty_id,earned,paid) VALUES(?,?,?,?,?)").bind("slug-"+k,"b"+i,id,500000,200000).run();
 }
 const res=await get("/admin?section=faculty&view=directory",owner);
 assert.equal(res.status,200);
 const html=await res.text();
 // Before the change this page measured 786,869 bytes with this data; the card markup was also repeated in the streamed page data.
 assert.ok(html.length<560000,"faculty directory page is "+html.length+" bytes");
 assert.equal((html.match(/<li id="faculty-[0-9a-f-]{36}"/g)||[]).length,60,"one card per faculty");
 assert.equal((html.match(/Save instructor profile/g)||[]).length,60,"the edit form text appears once per card (not a second time in the streamed data)");
 for(const text of ["Edit instructor profile","Upload instructor photo","Assigned batches (4)","Manage access","₹20,000.00 earned","admin-faculty-card","data-q=\"faculty 1 faculty1@example.invalid cse assistant professor m.tech\""])assert.ok(html.replaceAll("<!-- -->","").includes(text),"still shows: "+text);
 console.log("PASS: reports-role 307/403 is the designed rule; faculty directory page is "+html.length+" bytes (was 786,869) with identical markup");
}finally{await mf.dispose();}
