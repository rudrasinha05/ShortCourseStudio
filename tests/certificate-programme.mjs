import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
import assert from "node:assert/strict";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {Miniflare} from "miniflare";
const root="dist/server";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid"}});
const admin={"oai-authenticated-user-id":"admin","oai-authenticated-user-email":"admin@example.invalid"};
const notOwner={"oai-authenticated-user-id":"admin-2","oai-authenticated-user-email":"second.admin@example.invalid"};
const origin="https://site.test";
const get=(path,headers={})=>scopedFetch(mf,origin+path,{headers,redirect:"manual"});
const post=(path,data,headers=admin)=>scopedFetch(mf,origin+path,{method:"POST",headers:{...headers,"Content-Type":"application/x-www-form-urlencoded",Origin:origin},body:new URLSearchParams(data).toString(),redirect:"manual"});
const sheet=html=>{const i=html.indexOf('<figure class="cs-sheet');return i<0?"":html.slice(i,html.indexOf("</figure>",i)+9).replace(/127\.0\.0\.1:\d+/g,"HOST").replace(/<path d="[^"]*"/,'<path d="QR"');};
const GOLDEN=new URL("./fixtures/step-certificate.html",import.meta.url);
const STEP_ID="SCS-PYT-2026-B01-0001",IND_ID="SCS-IND-2026-B01-0001";
try{
 const db=await mf.getD1Database("DB");
 for(const file of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
 const app=(id,slug,name)=>db.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,class_access,payment_state,order_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(id,"h"+id,slug,"b01",name,id+"@example.com","College",new Date().toISOString(),100000,"accepted",1,"paid","o"+id).run();
 const cert=(id,cid,name,course)=>db.prepare("INSERT INTO learning_records(application_id,attendance,score,result,certificate_id,issued_at,issued_name,issued_course) VALUES (?,?,?,?,?,?,?,?)").bind(id,"[1,2,3]",90,"passed",cid,"2026-12-01T10:00:00.000Z",name,course).run();
 await app("SCS-S1","python-for-data-analytics","Step Student");await cert("SCS-S1",STEP_ID,"Step Student","Python for Data Analytics");
 const stepPage=await (await get("/certificate?id="+STEP_ID)).text();
 const stepSheet=sheet(stepPage);
 assert.ok(stepSheet.includes("GL Bajaj")&&stepSheet.includes("Head, CDC"),"STEP sheet renders");
 if(process.env.UPDATE_GOLDEN){await writeFile(GOLDEN,stepSheet);console.log("golden written",stepSheet.length);}
 else{
  const golden=await readFile(GOLDEN,"utf8");
  assert.equal(stepSheet,golden,"STEP certificate output must stay byte-for-byte unchanged");
 }

 // ---- Independent programme ----
 await db.prepare("INSERT INTO course_programs(slug,program) VALUES('dbms','scs-independent')").run();
 await db.prepare("INSERT INTO programs(slug,name,tagline,description,audience,stage_order,colour,glb,visible,created_at) VALUES('other-prog','Other Programme','','','',60,'#112233',0,0,'2026-12-30')").run();
 await db.prepare("INSERT INTO course_programs(slug,program) VALUES('toc-regex','other-prog')").run();
 await app("SCS-I1","dbms","Indira Learner");await cert("SCS-I1",IND_ID,"Indira Learner","Database Design & SQL Foundations");
 await app("SCS-O1","toc-regex","Other Learner");await cert("SCS-O1","SCS-TOC-2026-B01-0001","Other Learner","Regular Expressions");
 const banned=[/GL Bajaj/i,/CodeChef/i,/Head, CDC/,/Head, CSE/,/Director/,/gl-bajaj/,/Department of/,/STEP/,/cs-brand-codechef/,/Sample completion certificate/];
 let ind=sheet(await (await get("/certificate?id="+IND_ID)).text());
 assert.ok(ind.includes("cs-independent"),"independent layout is used");
 for(const re of [/Short Course Studio/,/Indira Learner/,/Database Design &amp; SQL Foundations/,/Authorised Signatory/,/Course duration/,/1 day|\d+ days/,/Issued on/,/1 December 2026/,new RegExp(IND_ID),/logo-shield\.svg/,/<svg viewBox="0 0 \d+ \d+" role="img" aria-label="QR code to verify certificate/])assert.match(ind,re);
 for(const re of banned)assert.doesNotMatch(ind,re,"no institution marks on independent certificates: "+re);
 assert.doesNotMatch(await (await get("/certificate?id="+IND_ID)).text(),/Sample completion certificate/);
 // The certificate ID is the stored one; nothing regenerated.
 assert.equal((await db.prepare("SELECT certificate_id FROM learning_records WHERE application_id='SCS-I1'").first()).certificate_id,IND_ID);
 // A programme that is neither STEP nor independent keeps the existing sheet.
 const oth=sheet(await (await get("/certificate?id=SCS-TOC-2026-B01-0001")).text());
 assert.match(oth,/cs-brand-codechef/);assert.doesNotMatch(oth,/cs-independent/);

 // ---- Template editor: owner only, backend enforced ----
 const edit={programme:"scs-independent",authority:"Short Course Studio",signatory:"Dr Asha Rao",showLogo:"yes"};
 assert.equal((await post("/admin/certificate-templates/action",edit,{})).status,403);
 assert.equal((await post("/admin/certificate-templates/action",edit,notOwner)).status,403);
 assert.equal(await db.prepare("SELECT 1 FROM certificate_templates").first(),null,"nothing saved by non-owners");
 let r=await post("/admin/certificate-templates/action",edit);
 assert.match(decodeURIComponent(r.headers.get("Location")),/ok=1/);
 ind=sheet(await (await get("/certificate?id="+IND_ID)).text());
 assert.match(ind,/Dr Asha Rao/);assert.match(ind,/Authorised Signatory/);assert.match(ind,/logo-shield\.svg/);
 assert.doesNotMatch(ind,/aria-label="QR code to verify certificate/,"QR switched off");
 r=await post("/admin/certificate-templates/action",{...edit,showQr:"yes",showLogo:""});
 ind=sheet(await (await get("/certificate?id="+IND_ID)).text());
 assert.doesNotMatch(ind,/logo-shield/,"logo switched off");assert.match(ind,/aria-label="QR code to verify certificate/);
 for(const re of banned)assert.doesNotMatch(ind,re);
 // STEP cannot be given a template and its sheet stays identical.
 r=await post("/admin/certificate-templates/action",{...edit,programme:"step",signatory:"Nobody"});
 assert.match(decodeURIComponent(r.headers.get("Location")),/ok=0/);
 assert.equal(await db.prepare("SELECT 1 x FROM certificate_templates WHERE programme='step'").first(),null);
 assert.equal(sheet(await (await get("/certificate?id="+STEP_ID)).text()),await readFile(GOLDEN,"utf8"),"STEP unchanged after template edits");
 assert.ok((await db.prepare("SELECT COUNT(*) n FROM admin_audit WHERE action='save certificate template'").first()).n>=2);
 // Editor page is owner only.
 assert.equal((await get("/admin/certificate-templates",admin)).status,200);
 assert.notEqual((await get("/admin/certificate-templates",notOwner)).status,200);
 console.log("certificate-programme: ok");
}finally{await mf.dispose();}
