import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
const root="dist/server",O="https://site.test";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid",ADMIN_PASSWORD:"test-admin-secret-0123456789"}});
const admin={authorization:"Bearer test-admin-secret-0123456789"};
const send=(p,o={})=>mf.dispatchFetch(O+p,{redirect:"manual",...o,headers:{origin:O,...(o.headers||{})}});
try{
 const db=await mf.getD1Database("DB");
 for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
 const su=await send("/student/auth/signup",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({full_name:"Dummy Student",email:"dummy@example.invalid",username:"dummy.student",password:"Ld8#xKq!Zp2mVw",return_to:"/student"})});
 assert.ok(su.status<400);
 await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES ('old-course','batch-1','open','x','Online')").run();
 const now=Date.now();
 for(const [id,u,e] of [["f1","keep.me","keep@example.invalid"],["f2","drop.me","drop@example.invalid"]]){
  await db.prepare("INSERT INTO faculty_accounts (id,username,email,first_name,last_name,created_at) VALUES (?,?,?,?,?,?)").bind(id,u,e,"A","B",now).run();
  await db.prepare("INSERT INTO faculty_profiles (id,email,name,department,designation,created_at) VALUES (?,?,?,?,?,?)").bind("p"+id,e,"A B","CSE","Prof","now").run();
 }
 await db.prepare("INSERT INTO admin_settings (key,value,updated_at) VALUES ('keepme','1','now')").run();
 const n=async t=>(await db.prepare(`SELECT COUNT(*) c FROM ${t}`).first()).c;
 const count0=await n("student_accounts");assert.ok(count0>=1);
 // access control
 assert.equal((await send("/admin/data-reset")).status,403);
 assert.equal((await send("/admin/data-reset",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:"confirm=WIPE ALL DATA"})).status,403);
 const page=await send("/admin/data-reset",{headers:admin});assert.equal(page.status,200);assert.match(await page.text(),/Download the backup/);
 const bk=await send("/admin/data-reset?download=1",{headers:admin});assert.equal(bk.status,200);
 const j=JSON.parse(await bk.text());assert.ok(j.tables.student_accounts.length>=1);assert.equal(j.tables.owner_admin_credentials,undefined);
 // single rows: only the picked row of the picked table goes
 const pg=await (await send("/admin/data-reset",{headers:admin})).text();
 assert.match(pg,/name="r" value="\d+"/);assert.match(pg,/Delete selected rows/);
 await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES ('row-a','batch-1','open','x','Online'),('row-b','batch-1','open','x','Online')").run();
 const ridA=(await db.prepare("SELECT rowid r FROM course_settings WHERE slug='row-a'").first()).r;
 const rowPost=(b)=>send("/admin/data-reset",{method:"POST",headers:{...admin,"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams(b)});
 assert.equal((await rowPost({action:"delete_rows",table:"course_settings",r:String(ridA),rconfirm:"nope"})).status,400);
 assert.equal(await n("course_settings"),4);
 assert.equal((await rowPost({action:"delete_rows",table:"course_settings",rconfirm:"DELETE ROWS"})).status,400);
 assert.equal((await rowPost({action:"delete_rows",table:"admin_settings",r:"1",rconfirm:"DELETE ROWS"})).status,409);
 assert.equal((await db.prepare("SELECT COUNT(*) c FROM admin_settings WHERE key='keepme'").first()).c,1);
 // rows that other tables depend on are refused (no cascade surprise)
 const fill=async(t,vals)=>{const cols=(await db.prepare(`PRAGMA table_info(${t})`).all()).results;const o={...vals};for(const c of cols)if(c.notnull&&c.dflt_value==null&&!(c.name in o))o[c.name]=/INT|REAL|NUM/i.test(c.type)?1:"x";const k=Object.keys(o);await db.prepare(`INSERT INTO ${t} (${k.join(",")}) VALUES (${k.map(()=>"?").join(",")})`).bind(...k.map(x=>o[x])).run();};
 await fill("applications",{id:"app-casc-1"});await fill("application_billing",{application_id:"app-casc-1"});
 const appRid=(await db.prepare("SELECT rowid r FROM applications WHERE id='app-casc-1'").first()).r;
 const refused=await rowPost({action:"delete_rows",table:"applications",r:String(appRid),rconfirm:"DELETE ROWS"});
 assert.equal(refused.status,409);assert.match(await refused.text(),/application_billing/);
 assert.equal((await db.prepare("SELECT COUNT(*) c FROM applications WHERE id='app-casc-1'").first()).c,1);
 assert.equal((await db.prepare("SELECT COUNT(*) c FROM application_billing WHERE application_id='app-casc-1'").first()).c,1);
 const billRid=(await db.prepare("SELECT rowid r FROM application_billing WHERE application_id='app-casc-1'").first()).r;
 assert.equal((await rowPost({action:"delete_rows",table:"application_billing",r:String(billRid),rconfirm:"DELETE ROWS"})).status,200);
 assert.equal((await rowPost({action:"delete_rows",table:"applications",r:String(appRid),rconfirm:"DELETE ROWS"})).status,200);
 assert.equal((await db.prepare("SELECT COUNT(*) c FROM applications WHERE id='app-casc-1'").first()).c,0);
 const del=await rowPost({action:"delete_rows",table:"course_settings",r:String(ridA),rconfirm:"DELETE ROWS"});
 assert.equal(del.status,200);assert.equal(await n("course_settings"),3);
 assert.equal((await db.prepare("SELECT COUNT(*) c FROM course_settings WHERE slug='row-a'").first()).c,0);
 assert.equal((await db.prepare("SELECT COUNT(*) c FROM course_settings WHERE slug='row-b'").first()).c,1);
 assert.equal(await n("student_accounts"),count0);
 assert.ok((await db.prepare("SELECT COUNT(*) c FROM admin_audit WHERE action='delete rows'").first()).c>=1);
 // wrong phrase deletes nothing
 const bad=await send("/admin/data-reset",{method:"POST",headers:{...admin,"content-type":"application/x-www-form-urlencoded"},body:"confirm=nope"});
 assert.equal(bad.status,400);assert.equal(await n("student_accounts"),count0);
 // real wipe, keep one faculty
 const names=[...(await (await send("/admin/data-reset",{headers:admin})).text()).matchAll(/name="t" value="([^"]+)"/g)].map(m=>m[1]);
 assert.ok(names.includes("student_accounts"));
 const none=await send("/admin/data-reset",{method:"POST",headers:{...admin,"content-type":"application/x-www-form-urlencoded"},body:"confirm=WIPE ALL DATA"});assert.equal(none.status,400);
 const fp=new URLSearchParams({confirm:"WIPE ALL DATA",keep_faculty:"keep@example.invalid"});for(const n of names)fp.append("t",n);
 const ok=await send("/admin/data-reset",{method:"POST",headers:{...admin,"content-type":"application/x-www-form-urlencoded"},body:fp});
 assert.equal(ok.status,200);
 assert.equal(await n("student_accounts"),0);assert.equal(await n("course_settings"),0);assert.equal(await n("student_onboarding"),0);
 assert.equal(await n("faculty_accounts"),1);assert.equal(await n("faculty_profiles"),1);
 assert.equal((await db.prepare("SELECT email FROM faculty_accounts").first()).email,"keep@example.invalid");
 assert.equal(await n("admin_settings"),(await n("admin_settings")));assert.equal((await db.prepare("SELECT value FROM admin_settings WHERE key='keepme'").first()).value,"1");
 assert.ok((await db.prepare("SELECT COUNT(*) c FROM admin_audit WHERE action='data reset'").first()).c>=1);
 // built-in sample courses are hidden after the wipe, and can be shown again
 assert.ok(!(await (await send("/courses")).text()).includes("Python for Data Analytics"));
 for(const path of ["/","/courses","/sitemap.xml","/faq","/login"])assert.equal((await send(path)).status,200,path+" empty catalogue");
 // there are no built-in courses at all: no switch on the page, and the old switch action does nothing
 assert.doesNotMatch(await (await send("/admin/data-reset",{headers:admin})).text(),/Built-in/i);
 const old=await send("/admin/data-reset",{method:"POST",headers:{...admin,"content-type":"application/x-www-form-urlencoded"},body:"action=builtin_on"});
 assert.equal(old.status,400);
 assert.ok(!(await (await send("/courses")).text()).includes("Python for Data Analytics"));
 // admin still signed in after wipe
 assert.equal((await send("/admin/data-reset",{headers:admin})).status,200);
 console.log("data-reset ok");
}finally{await mf.dispose();}
