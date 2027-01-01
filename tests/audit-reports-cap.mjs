// Closure of the audit note "reports LIMIT 300 silently truncates": every capped list states what it leaves out and the totals stay exact.
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {activatePortal} from "./helpers/scoped-fetch.mjs";

const root="dist/server",origin="https://site.test",ownerEmail="owner@example.invalid";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")].map(path=>({type:"ESModule",path:root+"/"+path}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:ownerEmail,FACULTY_PAYOUT_ENCRYPTION_KEY:randomBytes(32).toString("hex")}});
const get=(path,headers)=>mf.dispatchFetch(origin+path,{headers,redirect:"manual"});
try{
 const d=await mf.getD1Database("DB");
 for(const f of (await readdir("drizzle")).filter(f=>f.endsWith(".sql")).sort())for(const sql of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(sql.trim())await d.prepare(sql.trim()).run();
 const now=new Date().toISOString();
 await d.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,?)").bind(JSON.stringify({reports_insights:true,payout_tds_statements:true}),now).run();
 const identity={"oai-authenticated-user-id":"site-owner","oai-authenticated-user-email":ownerEmail};
 const owner={...identity,cookie:(await activatePortal(mf,identity,"/admin")).cookie};
 const N=340;
 // 340 batches with one accepted, paid application each (the last one is the one beyond the first page).
 const stmts=[];
 for(let i=1;i<=N;i++){
  const slug="cap-"+String(i).padStart(3,"0");
  stmts.push(d.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,payment_state,review_state,class_access) VALUES(?,?,?,?,'Sample Student',?,'Sample College',?,10000,'paid','accepted',1)").bind("CAP"+i,"h"+i,slug,"b1","cap"+i+"@example.invalid",now));
 }
 for(let i=0;i<stmts.length;i+=50)await d.batch(stmts.slice(i,i+50));
 // 320 faculty assignments for the payout picker.
 const fstmts=[];
 fstmts.push(d.prepare("INSERT INTO faculty_profiles(id,email,name,department,designation,created_at) VALUES('fac-cap','cap.faculty@example.invalid','Cap Teacher','Computing','Instructor',?)").bind(now));
 for(let i=1;i<=320;i++)fstmts.push(d.prepare("INSERT INTO faculty_assignments(slug,batch,faculty_id,earned,paid) VALUES(?,?,'fac-cap',1000,500)").bind("asg-"+String(i).padStart(3,"0"),"b1"));
 for(let i=0;i<fstmts.length;i+=50)await d.batch(fstmts.slice(i,i+50));

 const text=async(path)=>(await (await get(path,owner)).text()).replaceAll("<!-- -->","");
 const page1=await text("/admin/reports");
 assert.match(page1,/Showing the first 300 of 340 batches\./,"funnel table says it is capped");
 assert.equal((page1.match(/data-testid="funnel-capped"/g)||[]).length,1);assert.equal((page1.match(/data-testid="batches-capped"/g)||[]).length,1,"funnel table and batch list both state the cap");
 assert.match(page1,/Showing the first 300 of 320 assignments\./,"payout picker says it is capped");
 // The overall funnel counts every application, not only the 300 shown.
 assert.match(page1,/<td>Applied<\/td><td class="num">340<\/td>/);
 assert.match(page1,/<dt>Total applied<\/dt><dd>340<\/dd>/);
 assert.equal((page1.match(/<td>cap-\d{3}<\/td>/g)||[]).length,300,"300 rows shown on page 1");
 assert.ok(!page1.includes("<td>cap-340</td>"));
 // Page 2 holds the rest and states its range.
 const page2=await text("/admin/reports?fpage=2");
 assert.match(page2,/Showing batches 301 to 340 of 340\./);
 assert.ok(page2.includes("<td>cap-340</td>")&&page2.includes("<td>cap-301</td>")&&!page2.includes("<td>cap-300</td>"));
 assert.match(page2,/<dt>Total applied<\/dt><dd>340<\/dd>/);
 // A batch beyond the first page can still be opened in the checklist.
 const named=await text("/admin/reports?slug=cap-340&batch=b1");
 assert.match(named,/cap-340 \/ b1: <strong/);
 // Assignments: page 2 and the filter reach rows beyond the first 300.
 const a2=await text("/admin/reports?apage=2");
 assert.ok(a2.includes("asg-320")&&!a2.includes("asg-300,"));
 const aq=await text("/admin/reports?aq=asg-320");
 assert.ok(aq.includes("asg-320")&&!/of \d+ assignments/.test(aq),"a filter that fits shows no cap note");
 // Hostile paging values fall back to page 1.
 assert.match(await text("/admin/reports?fpage=-4&bpage=abc&apage=99999999999"),/Showing the first 300 of 340 batches\./);
 // Small data: no note at all.
 await d.prepare("DELETE FROM applications WHERE slug>'cap-010'").run();await d.prepare("DELETE FROM faculty_assignments WHERE slug>'asg-010'").run();
 assert.doesNotMatch(await text("/admin/reports"),/Showing the first/);
 console.log("PASS: capped report lists state the cap, totals are exact, later pages and filters reach every row");
}finally{await mf.dispose();}
