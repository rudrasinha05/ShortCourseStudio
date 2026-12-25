import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";

const origin="https://site.test",root="dist/server";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")].map(f=>({type:"ESModule",path:root+"/"+f}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid"}});
const admin={"oai-authenticated-user-id":"test-owner","oai-authenticated-user-email":"owner@example.invalid"};
const idA="aaaaaaaa-0000-4000-8000-000000000001",idB="bbbbbbbb-0000-4000-8000-000000000002";
const who=(id,mail)=>({"oai-authenticated-user-id":"student:"+id,"oai-authenticated-user-email":mail});
const A=who(idA,"a@example.invalid"),B=who(idB,"b@example.invalid");
const req=(path,headers,opts={})=>scopedFetch(mf,origin+path,{redirect:"manual",...opts,headers:{...headers,...opts.headers}});
const post=(path,fields,headers,source=origin)=>req(path,headers,{method:"POST",headers:{origin:source,"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams(fields)});
const upload=(fields,bytes,headers,name="slip.png",source=origin)=>{
 const boundary="----scs4boundary",enc=new TextEncoder(),parts=[];
 for(const [k,v] of Object.entries(fields))parts.push(enc.encode(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
 if(bytes){parts.push(enc.encode(`--${boundary}\r\nContent-Disposition: form-data; name="proof"; filename="${name}"\r\nContent-Type: application/octet-stream\r\n\r\n`),bytes,enc.encode("\r\n"));}
 parts.push(enc.encode(`--${boundary}--\r\n`));
 const body=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let o=0;for(const p of parts){body.set(p,o);o+=p.length;}
 return req("/apply/offline/submit",headers,{method:"POST",headers:{origin:source,"content-type":"multipart/form-data; boundary="+boundary},body});
};
const ref=n=>"SCS-"+n.toString(16).toUpperCase().padStart(20,"0");
const png=new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,1]);
let passed=0;const ok=(c,m)=>{assert.ok(c,m);passed++;};const eq=(a,b,m)=>{assert.equal(a,b,m);passed++;};
try{
 const d=await mf.getD1Database("DB");
 for(const file of (await readdir("drizzle")).filter(p=>p.endsWith(".sql")).sort())
  for(const stmt of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(stmt.trim())await d.prepare(stmt.trim()).run();
 await seedFixtureCourses(d);
 const app=(n,owner,email,payment,payId)=>d.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,payment_state,class_access,student_user_id,payment_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(ref(n),"private-hash-secret","dbms","batch-"+n,"Learner",email,"College","2026-11-29T10:00:00.000Z",250000,payment,payment==="paid"?1:0,"student:"+owner,payId).run();
 const account=(id,email)=>d.prepare("INSERT INTO student_accounts(id,username,email,full_name,password,created_at) VALUES (?,?,?,?,?,?)").bind(id,"u"+id.slice(0,4),email,"Learner","pbkdf2-hash-secret",Date.now()).run();
 await account(idA,"a@example.invalid");await account(idB,"b@example.invalid");
 await app(1,idA,"a@example.invalid","paid","pay_abcde12345");
 await app(2,idA,"a@example.invalid","unpaid",null);
 await app(3,idB,"b@example.invalid","unpaid",null);
 const setFlags=v=>d.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,'x') ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(v)).run();
 const count=t=>d.prepare("SELECT COUNT(*) AS n FROM "+t).first().then(r=>r.n);

 // Flags OFF: everything refuses and writes nothing.
 eq((await req("/student/withdraw?course="+ref(1),A)).status,404,"withdraw page off");
 eq((await post("/student/withdraw/request",{course:ref(1),confirm:"WITHDRAW"},A)).status,404,"withdraw post off");
 eq((await req("/apply/offline?ref="+ref(2),A)).status,404,"offline page off");
 eq((await upload({ref:ref(2),reference:"UTR123456789"},png,A)).status,404,"offline post off");
 eq((await req("/apply/payment/live?ref="+ref(2),A)).status,404,"live off");
 eq(await count("payment_refunds"),0);eq(await count("offline_payment_proofs"),0);

 // Withdraw needs both student_withdraw and refund_flow.
 await setFlags({student_withdraw:true,offline_payment:true,payment_live_status:true});
 const w=await req("/student/withdraw?course="+ref(1),A);
 eq(w.status,200);ok(/Withdraw and request a refund/.test(await w.text()));
 eq((await post("/student/withdraw/request",{course:ref(1),confirm:"WITHDRAW"},A)).status,303,"redirects with error");
 eq(await count("payment_refunds"),0,"refund_flow off creates nothing");
 await setFlags({student_withdraw:true,refund_flow:true,offline_payment:true,payment_live_status:true});

 ok([401,403,404].includes((await post("/student/withdraw/request",{course:ref(1),confirm:"WITHDRAW"},{})).status),"wrong role");
 eq((await post("/student/withdraw/request",{course:ref(1),confirm:"WITHDRAW"},A,"https://evil.test")).status,403,"cross origin");
 eq((await post("/student/withdraw/request",{course:ref(1),confirm:"WITHDRAW"},B)).status,404,"not owner");
 eq(await count("payment_refunds"),0,"other student cannot withdraw");
 eq((await post("/student/withdraw/request",{course:ref(2),confirm:"WITHDRAW"},A)).status,303);
 eq(await count("payment_refunds"),0,"unpaid cannot withdraw");
 eq((await post("/student/withdraw/request",{course:ref(1),confirm:"nope"},A)).status,303);
 eq(await count("payment_refunds"),0,"needs confirmation");
 const r1=await post("/student/withdraw/request",{course:ref(1),confirm:"WITHDRAW",reason:"Clash"},A);
 eq(r1.status,303);ok(/notice=saved/.test(r1.headers.get("location")));
 const r2=await post("/student/withdraw/request",{course:ref(1),confirm:"WITHDRAW",reason:"Clash"},A);
 ok(/notice=exists/.test(r2.headers.get("location")),"double submit");
 eq(await count("payment_refunds"),1,"one refund row");
 const row=await d.prepare("SELECT amount,status,requested_by FROM payment_refunds").first();
 eq(row.amount,250000);eq(row.status,"requested");
 eq(await d.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE action='student_withdraw_requested'").first().then(r=>r.n),1,"audit once");
 ok(/Waiting for approval/.test(await (await req("/student/withdraw?course="+ref(1),A)).text()),"status shown");
 eq((await req("/student/withdraw?course="+ref(1),B)).status,307,"other student redirected");

 // Offline slip.
 const o=await req("/apply/offline?ref="+ref(2),A);
 eq(o.status,200);ok(/Offline payment slip/.test(await o.text()));
 {const s=(await upload({ref:ref(2),reference:"UTR123456789"},png,{})).status;ok([401,403,404].includes(s),"wrong role "+s);}
 eq((await upload({ref:ref(2),reference:"UTR123456789"},png,A,"slip.png","https://evil.test")).status,403,"cross origin");
 {const r=await upload({ref:ref(2),reference:"UTR123456789"},png,B);if(r.status!==404)console.log("DBG",r.status,await r.text());}
 eq((await upload({ref:ref(2),reference:"UTR123456789"},png,B)).status,404,"not owner");
 eq((await upload({ref:ref(2),reference:"UTR123456789"},new TextEncoder().encode("not an image at all, plain text"),A,"x.png")).status,415,"bad type");
 eq((await upload({ref:ref(2),reference:"UTR123456789"},new Uint8Array(4*1024*1024+64).fill(1),A)).status,413,"too large");
 const bad=await upload({ref:ref(2),reference:"x"},png,A);
 ok(/notice=invalid/.test(bad.headers.get("location")),"bad reference");
 const nofile=await upload({ref:ref(2),reference:"UTR123456789"},null,A);
 ok(/notice=invalid/.test(nofile.headers.get("location")),"no file");
 eq(await count("offline_payment_proofs"),0);
 const u1=await upload({ref:ref(2),reference:"UTR123456789"},png,A);
 ok(/notice=saved/.test(u1.headers.get("location")));
 const u2=await upload({ref:ref(2),reference:"UTR123456789"},png,A);
 ok(/notice=exists/.test(u2.headers.get("location")),"double submit");
 eq(await count("offline_payment_proofs"),1,"one proof row");
 const proof=await d.prepare("SELECT proof_key,amount,status FROM offline_payment_proofs").first();
 eq(proof.amount,250000);eq(proof.status,"submitted");
 const bucket=await mf.getR2Bucket("BUCKET");
 ok(await bucket.head(proof.proof_key),"stored in R2");
 eq((await upload({ref:ref(1),reference:"UTR987654321"},png,A)).headers.get("location").includes("invalid"),true,"paid app cannot upload");

 // Live status.
 const l=await req("/apply/payment/live?ref="+ref(2),A);
 eq(l.status,200);eq((await l.json()).state,"open");
 eq((await req("/apply/payment/live?ref="+ref(2),B)).status,404,"not owner");
 eq((await req("/apply/payment/live?ref=bad",A)).status,404,"invalid ref");
 await d.prepare("INSERT INTO late_payments(id,application_id,payment_id,amount,payment_mode,reason,status,created_at) VALUES('lp1',?,?,?,?,?,?,?)").bind(ref(2),"pay_late00001",250000,"upi","hold_expired","pending_admin","2026-11-29T11:00:00.000Z").run();
 eq((await (await req("/apply/payment/live?ref="+ref(2),A)).json()).state,"late","late state");
 await d.prepare("UPDATE applications SET payment_state='paid' WHERE id=?").bind(ref(3)).run();
 eq((await (await req("/apply/payment/live?ref="+ref(3),B)).json()).state,"paid","paid state");
 console.log("swarm4-student-missing: "+passed+" assertions passed");
}finally{await mf.dispose();}


