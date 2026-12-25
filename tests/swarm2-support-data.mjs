import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
﻿import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";

const origin="https://site.test",root="dist/server";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")].map(f=>({type:"ESModule",path:root+"/"+f}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid"}});
const admin={"oai-authenticated-user-id":"test-owner","oai-authenticated-user-email":"owner@example.invalid"};
const staff={"oai-authenticated-user-id":"admissions","oai-authenticated-user-email":"admissions@example.invalid"};
const idA="aaaaaaaa-0000-4000-8000-000000000001",idB="bbbbbbbb-0000-4000-8000-000000000002",idC="cccccccc-0000-4000-8000-000000000003";
const who=(id,mail)=>({"oai-authenticated-user-id":"student:"+id,"oai-authenticated-user-email":mail});
const A=who(idA,"a@example.invalid"),B=who(idB,"b@example.invalid"),C=who(idC,"c@example.invalid");
const req=(path,headers,opts={})=>scopedFetch(mf,origin+path,{redirect:"manual",...opts,headers:{...headers,...opts.headers}});
const post=(path,fields,headers,source=origin)=>req(path,headers,{method:"POST",headers:{origin:source,"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams(fields)});
const ref=n=>"SCS-"+n.toString(16).toUpperCase().padStart(20,"0");
const T1="11111111-1111-4111-8111-111111111111",T2="22222222-2222-4222-8222-222222222222";
let passed=0;const ok=(c,m)=>{assert.ok(c,m);passed++;};const eq=(a,b,m)=>{assert.equal(a,b,m);passed++;};
try{
 const d=await mf.getD1Database("DB");
 for(const file of (await readdir("drizzle")).filter(p=>p.endsWith(".sql")).sort())
  for(const stmt of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(stmt.trim())await d.prepare(stmt.trim()).run();
 await seedFixtureCourses(d);
 const app=(n,owner,email,payment="unpaid",access=0)=>d.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,payment_state,class_access,student_user_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)").bind(ref(n),"private-hash-secret","dbms","batch-1","Learner",email,"College","2026-11-29T10:00:00.000Z",250000,payment,access,"student:"+owner).run();
 const account=(id,email)=>d.prepare("INSERT INTO student_accounts(id,username,email,full_name,password,created_at) VALUES (?,?,?,?,?,?)").bind(id,"u"+id.slice(0,4),email,"Learner","pbkdf2-hash-secret",Date.now()).run();
 await account(idA,"a@example.invalid");await account(idB,"b@example.invalid");await account(idC,"c@example.invalid");
 await app(1,idA,"a@example.invalid","paid",1);
 await app(2,idB,"b@example.invalid");
 await app(3,idC,"c@example.invalid");
 await d.prepare("INSERT INTO admin_staff(email,role,active,updated_at) VALUES(?,?,1,?)").bind("admissions@example.invalid","admissions","2026-01-01").run();
 const ticket=(id,n,created)=>d.prepare("INSERT INTO applicant_support(id,application_id,type,message,created_at,updated_at) VALUES (?,?,?,?,?,?)").bind(id,ref(n),"other","Need help please",created,created).run();
 await ticket(T1,1,"2026-11-29T10:00:00.000Z");
 await ticket(T2,2,"2026-11-29T10:00:00.000Z");
 const setFlags=v=>d.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,'x') ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(v)).run();

 // Flags OFF: nothing new, endpoints refuse.
 for(const [m,p,h] of [["GET","/student/support/"+T1,A],["GET","/student/data",A],["GET","/student/data/download",A],["GET","/admin/support-threads",admin],["GET","/admin/data-requests",admin]])
  eq((await req(p,h,{method:m})).status,404,"off "+p);
 for(const [p,f,h] of [["/student/support/"+T1+"/reply",{body:"hi"},A],["/student/data/request",{confirm:"DELETE"},A],["/admin/support-threads/reply",{id:T1,body:"x",mode:"reply"},staff],["/admin/data-requests/decide",{id:T1,decision:"approve"},admin]])
  eq((await post(p,f,h)).status,404,"off post "+p);
 eq((await d.prepare("SELECT COUNT(*) AS n FROM support_thread_messages").first()).n,0);
 eq((await d.prepare("SELECT COUNT(*) AS n FROM student_data_requests").first()).n,0);
 const off=await (await req("/student?view=support",A)).text();
 ok(!/Open thread|Download or delete my data/.test(off),"no new links when off");

 await setFlags({support_threads:true,student_data_requests:true});

 // Thread: student view, ownership, replies.
 const view=await req("/student/support/"+T1,A);
 eq(view.status,200);ok(/Need help please/.test(await view.text()));
 eq((await req("/student/support/"+T1,B)).status,404,"cross-student thread");
 eq((await post("/student/support/"+T1+"/reply",{body:"sneaky"},B)).status,404,"cross-student reply");
 eq((await post("/student/support/"+T1+"/reply",{body:"evil"},A,"https://evil.test")).status,403,"cross-origin");
 const r1=await post("/student/support/"+T1+"/reply",{body:"Student follow up"},A);
 eq(r1.status,303);
 const dup=await post("/student/support/"+T1+"/reply",{body:"Student follow up"},A);
 eq(dup.status,303);
 eq((await d.prepare("SELECT COUNT(*) AS n FROM support_thread_messages WHERE body='Student follow up'").first()).n,1,"double submit one effect");

 // Staff reply and internal note.
 eq((await post("/staff/support-threads/reply",{id:T1,body:"nope",mode:"reply"},A)).status,403,"student cannot staff-reply");
 eq((await post("/staff/support-threads/reply",{id:T1,body:"Staff answer",mode:"reply"},staff)).status,303);
 eq((await post("/staff/support-threads/reply",{id:T1,body:"SECRET INTERNAL NOTE",mode:"note"},staff)).status,303);
 eq((await post("/staff/support-threads/reply",{id:T1,body:"x",mode:"reply"},staff,"https://evil.test")).status,403);
 const staffPage=await (await req("/staff/support-threads?id="+T1,staff)).text();
 ok(/SECRET INTERNAL NOTE/.test(staffPage)&&/Staff answer/.test(staffPage),"staff sees note");
 const studentPage=await (await req("/student/support/"+T1,A)).text();
 ok(/Staff answer/.test(studentPage),"student sees staff reply");
 ok(!/SECRET INTERNAL NOTE/.test(studentPage),"internal note hidden");
 const exp0=await (await req("/student/data/download",A)).text();
 ok(!/SECRET INTERNAL NOTE/.test(exp0),"internal note not in export");
 eq((await d.prepare("SELECT COUNT(*) AS n FROM student_notifications WHERE student_id=? AND kind='support'").bind(idA).first()).n,1,"student notified once");
 ok((await d.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE action LIKE '%support%'").first()).n>=2,"audit");

 // SLA: T2 created long ago with no reply => overdue.
 const list=await (await req("/staff/support-threads",staff)).text();
 ok(/Reply overdue/.test(list),"overdue flagged");
 eq((await d.prepare("SELECT escalated FROM support_ticket_sla WHERE ticket_id=?").bind(T2).first()).escalated,1);
 eq((await d.prepare("SELECT first_replied_at IS NOT NULL AS r FROM support_ticket_sla WHERE ticket_id=?").bind(T1).first()).r,1);
 ok(!/Reply overdue/.test(await (await req("/admin/support-threads",A)).text()),"student cannot see staff list");

 // Download: own data only, no secrets.
 const dl=await req("/student/data/download",A);
 eq(dl.status,200);ok(/attachment/.test(dl.headers.get("content-disposition")));
 const dlText=await dl.text();
 ok(dlText.includes(ref(1)),"own app");
 ok(!dlText.includes(ref(2))&&!dlText.includes(ref(3))&&!dlText.includes("b@example.invalid"),"no other student data");
 ok(!/private-hash-secret|pbkdf2-hash-secret|token_hash|password/.test(dlText),"no secrets");
 eq((await req("/student/data/download",A,{headers:{"sec-fetch-site":"cross-site"}})).status,403);

 // Delete request, paid student => archived_protected, records kept.
 eq((await post("/student/data/request",{confirm:"nope"},A)).status,303);
 eq((await d.prepare("SELECT COUNT(*) AS n FROM student_data_requests WHERE kind='delete'").first()).n,0,"needs confirm");
 eq((await post("/student/data/request",{confirm:"DELETE"},A,"https://evil.test")).status,403);
 await post("/student/data/request",{confirm:"DELETE",note:"bye"},A);
 await post("/student/data/request",{confirm:"DELETE",note:"bye"},A);
 eq((await d.prepare("SELECT COUNT(*) AS n FROM student_data_requests WHERE kind='delete' AND student_user_id=?").bind("student:"+idA).first()).n,1,"double submit one request");
 await post("/student/data/request",{confirm:"DELETE"},C);
 await post("/student/data/request",{confirm:"DELETE"},B);
 const reqA=await d.prepare("SELECT id,has_paid_or_certified FROM student_data_requests WHERE kind='delete' AND student_user_id=?").bind("student:"+idA).first();
 eq(reqA.has_paid_or_certified,1);
 eq((await post("/admin/data-requests/decide",{id:reqA.id,decision:"approve"},staff)).status,403,"staff cannot decide");
 eq((await post("/admin/data-requests/decide",{id:reqA.id,decision:"approve"},A)).status,403,"student cannot decide");
 eq((await post("/admin/data-requests/decide",{id:reqA.id,decision:"approve"},admin,"https://evil.test")).status,403);
 const page=await (await req("/admin/data-requests",admin)).text();
 ok(/Data requests/.test(page)&&/will be archived/.test(page));
 eq((await post("/admin/data-requests/decide",{id:reqA.id,decision:"approve"},admin)).status,303);
 await post("/admin/data-requests/decide",{id:reqA.id,decision:"approve"},admin);
 eq((await d.prepare("SELECT status FROM student_data_requests WHERE id=?").bind(reqA.id).first()).status,"archived_protected");
 eq((await d.prepare("SELECT COUNT(*) AS n FROM applications WHERE id=?").bind(ref(1)).first()).n,1,"paid record kept");
 eq((await d.prepare("SELECT COUNT(*) AS n FROM student_accounts WHERE id=?").bind(idA).first()).n,1,"account kept");
 eq((await d.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE action LIKE 'data request%'").first()).n,1,"one audit for double decision");

 // Unpaid-only => existing deletion rules apply.
 const reqC=await d.prepare("SELECT id FROM student_data_requests WHERE student_user_id=?").bind("student:"+idC).first();
 await post("/admin/data-requests/decide",{id:reqC.id,decision:"approve"},admin);
 eq((await d.prepare("SELECT status FROM student_data_requests WHERE id=?").bind(reqC.id).first()).status,"completed");
 eq((await d.prepare("SELECT COUNT(*) AS n FROM student_accounts WHERE id=?").bind(idC).first()).n,0,"unpaid account deleted");
 eq((await d.prepare("SELECT COUNT(*) AS n FROM applications WHERE id=?").bind(ref(3)).first()).n,0);
 // Reject.
 const reqB=await d.prepare("SELECT id FROM student_data_requests WHERE student_user_id=?").bind("student:"+idB).first();
 await post("/admin/data-requests/decide",{id:reqB.id,decision:"reject",note:"Not now"},admin);
 eq((await d.prepare("SELECT status FROM student_data_requests WHERE id=?").bind(reqB.id).first()).status,"rejected");
 eq((await d.prepare("SELECT COUNT(*) AS n FROM student_accounts WHERE id=?").bind(idB).first()).n,1);

 // Rate limit.
 let limited=false;
 for(let i=0;i<14&&!limited;i++)limited=(await post("/student/support/"+T2+"/reply",{body:"msg "+i},B)).status===429;
 ok(limited,"rate limited");
 console.log("PASS: swarm2 support threads and data requests ("+passed+" checks).");
}finally{await mf.dispose();}

