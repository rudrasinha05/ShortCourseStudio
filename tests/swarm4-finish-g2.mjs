import assert from "node:assert/strict";
import {after,before,describe,it} from "node:test";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {activatePortal,scopedFetch} from "./helpers/scoped-fetch.mjs";

const origin="https://site.test";
const root="dist/server";
const idA="aaaaaaaa-1111-4000-8000-000000000001";
const idB="bbbbbbbb-2222-4000-8000-000000000002";
const idC="cccccccc-3333-4000-8000-000000000003";
const who=(id,mail)=>({"oai-authenticated-user-id":"student:"+id,"oai-authenticated-user-email":mail});
const A=who(idA,"alice.g2@example.invalid");
const B=who(idB,"bob.g2@example.invalid");
const C=who(idC,"carol.g2@example.invalid");
const appA="SCS-000000000000000000A1";
const appB="SCS-000000000000000000B2";

let mf;
let db;

const req=(path,headers={})=>scopedFetch(mf,origin+path,{redirect:"manual",headers});

describe("Screen 32: /student/assessment/result",()=>{
 before(async()=>{
  const modules=["index.js",...(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")]
   .map(f=>({type:"ESModule",path:root+"/"+f.replaceAll("\\","/")}));
  mf=new Miniflare({
   modulesRoot:root,
   modules,
   compatibilityDate:"2026-05-15",
   compatibilityFlags:["nodejs_compat"],
   d1Databases:["DB"],
   r2Buckets:["BUCKET"],
   bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid"},
  });
  db=await mf.getD1Database("DB");
  for(const file of (await readdir("drizzle")).filter(p=>p.endsWith(".sql")).sort()){
   for(const stmt of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint")){
    if(stmt.trim())await db.prepare(stmt.trim()).run();
   }
  }

  const now=Date.UTC(2026,11,11,12,0,0);
  const addAccount=(id,email,name)=>db.prepare(
   "INSERT INTO student_accounts(id,username,email,full_name,password,created_at) VALUES(?,?,?,?,?,?)"
  ).bind(id,"u"+id.slice(0,6),email,name,"pbkdf2-hash",now).run();

  await addAccount(idA,"alice.g2@example.invalid","Alice G2");
  await addAccount(idB,"bob.g2@example.invalid","Bob G2");
  await addAccount(idC,"carol.g2@example.invalid","Carol G2");

  const addApp=(id,owner,email,name)=>db.prepare(
   "INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,payment_state,class_access,student_user_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)"
  ).bind(id,"hash-"+id,"dbms","dds-2612-01",name,email,"GL Bajaj","2026-12-01T10:00:00.000Z",0,"accepted","waived",1,"student:"+owner).run();

  await addApp(appA,idA,"alice.g2@example.invalid","Alice G2");
  await addApp(appB,idB,"bob.g2@example.invalid","Bob G2");

  const qDay1=[
   {q:"What does SQL stand for?",options:["Structured Query Language","Simple Queue List"],answer:0},
   {q:"Which key uniquely identifies a row?",options:["Foreign key","Primary key"],answer:1},
   {q:"Which normal form removes partial dependency?",options:["1NF","2NF"],answer:1},
   {q:"Which clause filters grouped rows?",options:["HAVING","WHERE"],answer:0},
  ];
  const qDay2=[
   {q:"Which isolation level prevents dirty reads?",options:["Read Uncommitted","Read Committed"],answer:1},
   {q:"What is an index used for?",options:["Faster lookups","Deleting tables"],answer:0},
  ];

  await db.prepare(
   "INSERT INTO assessments(slug,batch,day,title,questions,pass_percent,duration_minutes,updated_at) VALUES(?,?,?,?,?,?,?,?)"
  ).bind("dbms","dds-2612-01",1,"SQL Foundations",JSON.stringify(qDay1),60,30,now).run();
  await db.prepare(
   "INSERT INTO assessments(slug,batch,day,title,questions,pass_percent,duration_minutes,updated_at) VALUES(?,?,?,?,?,?,?,?)"
  ).bind("dbms","dds-2612-01",2,"Transactions & Indexing",JSON.stringify(qDay2),60,20,now).run();

  // Alice Day 1: PASS (3/4 = 75%, submitted earlier)
  await db.prepare(
   "INSERT INTO assessment_attempts(application_id,slug,batch,day,answers,correct,total,score_percent,submitted_at,status,violations) VALUES(?,?,?,?,?,?,?,?,?,?,?)"
  ).bind(appA,"dbms","dds-2612-01",1,JSON.stringify([0,1,1,1]),3,4,75,now-3600_000,"submitted",0).run();

  // Alice Day 2: FAIL (1/2 = 50%, expired, submitted later -> latest attempt)
  await db.prepare(
   "INSERT INTO assessment_attempts(application_id,slug,batch,day,answers,correct,total,score_percent,submitted_at,status,violations) VALUES(?,?,?,?,?,?,?,?,?,?,?)"
  ).bind(appA,"dbms","dds-2612-01",2,JSON.stringify([1,1]),1,2,50,now,"expired",1).run();

  // Alice learning record with issued certificate
  await db.prepare(
   "INSERT INTO learning_records(application_id,attendance,score,result,certificate_id,issued_at,issued_name,issued_course) VALUES(?,?,?,?,?,?,?,?)"
  ).bind(appA,JSON.stringify([1,2,3,4,5]),82,"passed","SCS-DBMS-2612-0001","2026-12-11T10:00:00.000Z","Alice G2","Database Management Systems").run();
 });

 after(async()=>{
  if(mf)await mf.dispose();
 });

 it("blocks unauthenticated and non-student requests with redirect to login",async()=>{
  const unauth=await req("/student/assessment/result");
  assert.equal(unauth.status,307);
  assert.match(unauth.headers.get("location")??"",/^\/login\?return_to=/);

  const adminHeaders={
   "oai-authenticated-user-id":"test-owner",
   "oai-authenticated-user-email":"owner@example.invalid",
  };
  const {cookie:adminCookie}=await activatePortal(mf,adminHeaders,"/admin");
  const nonStudent=await mf.dispatchFetch(origin+"/student/assessment/result",{
   redirect:"manual",
   headers:{...adminHeaders,cookie:adminCookie},
  });
  assert.equal(nonStudent.status,307);
  assert.match(nonStudent.headers.get("location")??"",/^\/login\?return_to=/);
 });

 it("renders valid PASS attempt with ?attempt=<appId>:<day>, score, breakdown, certificate, and next step",async()=>{
  const res=await req(`/student/assessment/result?attempt=${encodeURIComponent(appA+":1")}`,A);
  assert.equal(res.status,200);
  const html=await res.text();
  assert.match(html,/Your result/);
  assert.match(html,/>PASS</);
  assert.match(html,/75%/);
  assert.match(html,/3\s*\/\s*4/);
  assert.match(html,/Not recorded \(30 min limit\)/);
  assert.match(html,/SQL Foundations/);
  assert.match(html,/What does SQL stand for\?/);
  assert.match(html,/SCS-DBMS-2612-0001/);
  assert.match(html,/View \/ print certificate/);
  assert.match(html,/5 of 5/);
 });

 it("defaults to latest student attempt when ?attempt is omitted",async()=>{
  const res=await req("/student/assessment/result",A);
  assert.equal(res.status,200);
  const html=await res.text();
  assert.match(html,/>FAIL</);
  assert.match(html,/50%/);
  assert.match(html,/1\s*\/\s*2/);
  assert.match(html,/20 min \(time limit reached\)/);
  assert.match(html,/Proctoring warnings recorded:\s*(?:<!--\s*-->)?1/);
  assert.match(html,/Transactions &amp; Indexing/);
 });

 it("supports ?attempt=<appId> and ?course=<appId>&day=<day> for owned attempts",async()=>{
  const byApp=await req(`/student/assessment/result?attempt=${encodeURIComponent(appA)}`,A);
  assert.equal(byApp.status,200);
  assert.match(await byApp.text(),/Transactions &amp; Indexing/);

  const byCourseDay=await req(`/student/assessment/result?course=${encodeURIComponent(appA)}&day=1`,A);
  assert.equal(byCourseDay.status,200);
  assert.match(await byCourseDay.text(),/SQL Foundations/);
 });

 it("blocks IDOR when another student requests Alice's attempt",async()=>{
  for(const path of [
   `/student/assessment/result?attempt=${encodeURIComponent(appA+":1")}`,
   `/student/assessment/result?attempt=${encodeURIComponent(appA)}`,
   `/student/assessment/result?course=${encodeURIComponent(appA)}&day=1`,
  ]){
   const res=await req(path,B);
   assert.equal(res.status,404,`expected 404 for IDOR path ${path}`);
   const html=await res.text();
   assert.doesNotMatch(html,/SCS-DBMS-2612-0001/);
   assert.doesNotMatch(html,/SQL Foundations/);
   assert.doesNotMatch(html,/What does SQL stand for\?/);
  }
 });

 it("renders clean empty state when student has no attempts and 404 for missing/invalid attempt params",async()=>{
  const empty=await req("/student/assessment/result",C);
  assert.equal(empty.status,200);
  const emptyHtml=await empty.text();
  assert.match(emptyHtml,/No test results yet/);
  assert.match(emptyHtml,/\/student\?view=courses/);

  const missingDay=await req(`/student/assessment/result?attempt=${encodeURIComponent(appA+":5")}`,A);
  assert.equal(missingDay.status,404);

  const malformed=await req("/student/assessment/result?attempt=../../bad:99",A);
  assert.equal(malformed.status,404);
 });

 it("uses zero hardcoded hex colors and enforces >=44px tap targets via Kaksha tokens",async()=>{
  const css=await readFile("app/student/assessment/result/result.css","utf8");
  assert.doesNotMatch(css,/#[0-9a-fA-F]{3,8}\b/,"CSS must not contain hardcoded hex colors");
  assert.match(css,/var\(--tap\)/,"CSS must use --tap (44px) for tap targets");
  assert.match(css,/var\(--surface\)/,"CSS must use Kaksha surface tokens");
 });
});
