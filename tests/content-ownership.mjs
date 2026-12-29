import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
const root="dist/server";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid"}});
const origin="https://site.test";
const who=(id,email)=>({"oai-authenticated-user-id":id,"oai-authenticated-user-email":email});
const admin=who("admin","admin@example.invalid");
// Material saving is an administrator route, so an "external expert upload" is simulated by the acting email having an expert profile.
// Expert A is the owner account; expert B is only the assigned expert of another batch.
const post=(path,data,headers)=>scopedFetch(mf,origin+path,{method:"POST",headers:{...headers,"Content-Type":"application/x-www-form-urlencoded",Origin:origin},body:new URLSearchParams(data).toString(),redirect:"manual"});
const loc=r=>decodeURIComponent(r.headers.get("Location")??"").replace(/\+/g," ");
const U1="https://materials.example.invalid/admin-notes",U2="https://materials.example.invalid/expert-a-lab";
try{
 const db=await mf.getD1Database("DB");
 for(const file of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
 await db.prepare("INSERT INTO course_programs(slug,program) VALUES('dbms','scs-independent')").run();
 const now=new Date().toISOString();
 const fac=async(id,name,email,expert)=>{await db.prepare("INSERT INTO faculty_profiles(id,email,name,department,designation,created_at) VALUES(?,?,?,?,?,?)").bind(id,email,name,"Industry","Expert",now).run();if(expert)await db.prepare("INSERT INTO expert_profiles(faculty_id,updated_at) VALUES(?,?)").bind(id,now).run();};
 await fac("fa-1","Expert A","admin@example.invalid",false);await fac("fb-1","Expert B","expert.b@example.invalid",true);
 const batch=async(slug,b,faculty)=>{await db.prepare("INSERT INTO batch_archive(slug,batch,schedule,mode,status) VALUES(?,?,'','online','running')").bind(slug,b).run();if(faculty)await db.prepare("INSERT INTO faculty_assignments(slug,batch,faculty_id) VALUES(?,?,?)").bind(slug,b,faculty).run();};
 await batch("dbms","dbms-b01","fa-1");await batch("dbms","dbms-b02","fb-1");await batch("dbms","dbms-b03","fa-1");await batch("python-for-data-analytics","step-b01",null);await batch("python-for-data-analytics","step-b02",null);
 const save=(headers,slug,b,url,title="Notes")=>post("/admin/batches/room/action",{op:"materials",slug,batch:b,resourceTitle1:title,resourceUrl1:url},headers);
 const rows=(slug,b)=>db.prepare("SELECT * FROM content_ownership WHERE slug=? AND batch=? ORDER BY id").bind(slug,b).all().then(r=>r.results);

 // Admin upload for an independent course: owner scs, creator = the batch's expert, uploader = admin.

 assert.match(loc(await save(admin,"dbms","dbms-b01",U1)),/ok=1/);
 let r=await rows("dbms","dbms-b01");
 assert.equal(r.length,1);assert.equal(r[0].owner,"scs");assert.equal(r[0].uploader,"admin@example.invalid");assert.equal(r[0].creator,"admin@example.invalid");assert.equal(r[0].origin,"scs");assert.equal(r[0].reuse_allowed,0);assert.equal(r[0].recording_allowed,0);
 // The same person is now registered as an external expert: their uploads are owned by the expert.
 await db.prepare("INSERT INTO expert_profiles(faculty_id,updated_at) VALUES('fa-1',?)").bind(now).run();
 assert.match(loc(await save(admin,"dbms","dbms-b01",U2)),/ok=1/);
 r=await rows("dbms","dbms-b01");const mine=r.find(x=>x.item.endsWith(":"+U2));
 assert.equal(mine.owner,"expert");assert.equal(mine.uploader,"admin@example.invalid");
 // Saving the same value again does not duplicate rows.
 assert.match(loc(await save(admin,"dbms","dbms-b01",U2)),/ok=1/);
 assert.equal((await rows("dbms","dbms-b01")).filter(x=>x.item.endsWith(":"+U2)).length,1);

 // Reuse of expert A's material in expert B's batch is blocked, nothing is saved, the attempt is audited.
 assert.match(loc(await save(admin,"dbms","dbms-b02",U2)),/ok=0/);
 assert.equal((await db.prepare("SELECT COUNT(*) n FROM batch_learning_material WHERE slug='dbms' AND batch='dbms-b02' AND resource_url=?").bind(U2).first()).n,0);
 assert.equal((await rows("dbms","dbms-b02")).length,0);
 assert.ok((await db.prepare("SELECT COUNT(*) n FROM admin_audit WHERE action='blocked material reuse' AND target='dbms/dbms-b02'").first()).n>=1);
 // Same expert, another batch: allowed. SCS-owned material: allowed anywhere.
 assert.match(loc(await save(admin,"dbms","dbms-b03",U2)),/ok=1/);
 assert.match(loc(await save(admin,"dbms","dbms-b02",U1)),/ok=1/);

 // Owner flips reuse_allowed on that row; now the other expert's batch may use it. Non-admins cannot change it.
 const id=mine.id;
 assert.equal((await post("/admin/content-ownership/action",{id:String(id),owner:"expert",reuseAllowed:"yes"},{})).status,403);
 assert.equal((await db.prepare("SELECT reuse_allowed FROM content_ownership WHERE id=?").bind(id).first()).reuse_allowed,0);
 assert.match(loc(await post("/admin/content-ownership/action",{id:String(id),owner:"joint",usage:"Course delivery only",agreementRef:"AGR-7",recordingAllowed:"yes",reuseAllowed:"yes"},admin)),/ok=1/);
 const upd=await db.prepare("SELECT * FROM content_ownership WHERE id=?").bind(id).first();
 assert.equal(upd.owner,"joint");assert.equal(upd.reuse_allowed,1);assert.equal(upd.recording_allowed,1);assert.equal(upd.agreement_ref,"AGR-7");assert.equal(upd.usage,"Course delivery only");
 assert.match(loc(await post("/admin/content-ownership/action",{id:String(id),owner:"nonsense"},admin)),/ok=0/);
 // reuse_allowed=1 lets it through; with owner back to expert and reuse off it is blocked again.
 assert.match(loc(await save(admin,"dbms","dbms-b02",U2)),/ok=1/);
 assert.equal((await rows("dbms","dbms-b02")).filter(x=>x.item.endsWith(":"+U2)).length,1);
 const U3="https://materials.example.invalid/expert-a-second";
 assert.match(loc(await save(admin,"dbms","dbms-b01",U3,"Second")),/ok=1/);
 assert.match(loc(await save(admin,"dbms","dbms-b02",U3,"Second")),/ok=0/);

 // STEP courses are never tracked or blocked.
 assert.match(loc(await save(admin,"python-for-data-analytics","step-b01",U2)),/ok=1/);
 assert.match(loc(await save(admin,"python-for-data-analytics","step-b02",U2)),/ok=1/);
 assert.equal((await db.prepare("SELECT COUNT(*) n FROM content_ownership WHERE slug='python-for-data-analytics'").first()).n,0);

 // Admin view.
 const page=await (await scopedFetch(mf,origin+"/admin/content-ownership?course=dbms",{headers:admin})).text();
 assert.match(page,/Content ownership/);assert.match(page,/dbms[^<]*(<!-- -->)?[^<]*dbms-b01/);assert.match(page,/Blocked reuse attempts/);assert.match(page,/AGR-7/);
 assert.notEqual((await scopedFetch(mf,origin+"/admin/content-ownership",{headers:who("x-admin","not.owner@example.invalid"),redirect:"manual"})).status,200);
 console.log("content-ownership: ok");
}finally{await mf.dispose();}
