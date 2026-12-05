import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";

const origin="https://site.test",root="dist/server";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")].map(f=>({type:"ESModule",path:root+"/"+f}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid"}});
const admin={"oai-authenticated-user-id":"test-owner","oai-authenticated-user-email":"owner@example.invalid"};
const other={"oai-authenticated-user-id":"other","oai-authenticated-user-email":"other@example.invalid"};
const req=(path,headers=admin,opts={})=>scopedFetch(mf,origin+path,{redirect:"manual",...opts,headers:{...headers,...opts.headers}});
const formOld=(fields,headers=admin,source=origin)=>req("/admin/students/delete/confirm",headers,{method:"POST",headers:{origin:source,"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams(fields)});
const body=async(path,headers=admin)=>(await req(path,headers)).text();
const reference=n=>"SCS-"+n.toString(16).toUpperCase().padStart(20,"0");
const id="x";
const bulk=(items,word="DELETE",headers=admin,source=origin)=>{const p=new URLSearchParams();items.forEach(i=>p.append("item",i));if(word)p.set("confirm_word",word);return req("/admin/students/delete/bulk/confirm",headers,{method:"POST",headers:{origin:source,"content-type":"application/x-www-form-urlencoded"},body:p});};
try{
 const d=await mf.getD1Database("DB");
 for(const file of (await readdir("drizzle")).filter(p=>p.endsWith(".sql")).sort())
  for(const stmt of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(stmt.trim())await d.prepare(stmt.trim()).run();
 const app=async(n,email,payment="unpaid",access=0)=>
  d.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,payment_state,class_access) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
   .bind(reference(n),"private-hash","dbms","batch-1","Bulk Learner "+n,email,"Test College","2026-11-29",250000,payment,access).run();
 await app(1,"bulk.one@example.invalid");await app(2,"bulk.two@example.invalid");await app(3,"bulk.paid@example.invalid","paid",1);
 const roster=await body("/admin?section=students&view=roster");
 assert.match(roster,/data-bulk-all="students"/);
 assert.equal((roster.match(/data-bulk-row="students"/g)||[]).length,3);
 assert.match(roster,/Copy emails/);assert.match(roster,/Delete selected/);
 const q="item=application:"+reference(1)+"&item=application:"+reference(2)+"&item=application:"+reference(3);
 const page=await body("/admin/students/delete/bulk?"+q);
 assert.match(page,/<strong>2<\/strong> can be deleted/);assert.match(page,/bulk\.paid@example\.invalid/);assert.match(page,/confirm_word/);
 assert.doesNotMatch(await body("/admin/students/delete/bulk?"+q,other),/confirm_word/);
 assert.equal((await bulk([ "application:"+reference(1)],"DELETE",other)).status,403);
 assert.equal((await bulk(["application:"+reference(1)],"DELETE",admin,"https://evil.test")).status,403);
 assert.equal((await bulk(["application:"+reference(1)],"nope")).status,400);
 assert.equal((await d.prepare("SELECT COUNT(*) AS n FROM applications").first()).n,3);
 const res=await bulk(["application:"+reference(1),"application:"+reference(2),"application:"+reference(3),"application:not valid!"]);
 assert.equal(res.status,303);assert.match(res.headers.get("location"),/done=2&skipped=1/);
 assert.equal((await d.prepare("SELECT COUNT(*) AS n FROM applications").first()).n,1);
 assert.match(await body("/admin/students/delete/bulk?done=2&skipped=1"),/permanently deleted/);
}finally{await mf.dispose();}
