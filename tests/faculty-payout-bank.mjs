import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import assert from "node:assert/strict";
import {createHash,randomBytes,randomUUID} from "node:crypto";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {activatePortal} from "./helpers/scoped-fetch.mjs";

const root="dist/server",origin="https://site.test";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")]
 .map(path=>({type:"ESModule",path:root+"/"+path}));
const ownerEmail="owner@example.invalid",apiSecret="synthetic-admin-api-secret";
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],
 bindings:{SITE_ADMIN_EMAIL:ownerEmail,ADMIN_PASSWORD:apiSecret,FACULTY_PAYOUT_ENCRYPTION_KEY:randomBytes(32).toString("hex")}});
const actor=(id,email)=>({"oai-authenticated-user-id":id,"oai-authenticated-user-email":email});
const req=(path,headers={},body)=>mf.dispatchFetch(origin+path,{method:body?"POST":"GET",redirect:"manual",
 headers:body?{origin,"content-type":"application/x-www-form-urlencoded",...headers}:headers,
 body:body?new URLSearchParams(body):undefined});
const digest=text=>createHash("sha256").update(text).digest("hex");
const loc=r=>r.headers.get("location");
const income="/faculty?view=income",admin="/admin?section=faculty&view=payouts";
const save="/faculty/payout-bank",reveal="/admin/payout-bank/reveal";
const facultyId=randomUUID(),otherId=randomUUID(),delegateId=randomUUID();
const facultyEmail="teacher@example.invalid",otherEmail="other@example.invalid";
const number="0000098235467310";
const fixture={intent:"save",holder:"Sample Payout Person",bank:"Fictitious Bank",account:number,confirm:number,ifsc:"abcd0a12345"};

try{
 const d=await mf.getD1Database("DB");
 for(const f of (await readdir("drizzle")).filter(f=>f.endsWith(".sql")).sort())
  for(const sql of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(sql.trim())await d.prepare(sql.trim()).run();
 await seedFixtureCourses(d);
 const now=new Date().toISOString();
 const ownerIdentity=actor("site-owner",ownerEmail);
 const owner={...ownerIdentity,cookie:(await activatePortal(mf,ownerIdentity,"/admin")).cookie};
 async function nativeFaculty(email){
  const id=randomUUID(),raw=randomBytes(32).toString("hex");
  await d.prepare("INSERT INTO faculty_accounts (id,username,email,first_name,last_name,verified_at,created_at) VALUES (?,?,?,?,?,?,?)")
   .bind(id,"u_"+id,email,"Sample","Faculty",Date.now(),Date.now()).run();
  await d.prepare("INSERT INTO faculty_auth_sessions(key,account_id,expires_at) VALUES (?,?,?)").bind(digest(raw),id,Date.now()+3600000).run();
  return {cookie:"__Host-scs-faculty="+raw};
 }
 await d.batch([
  d.prepare("INSERT INTO faculty_profiles (id,email,name,department,designation,created_at) VALUES (?,?,'Sample Teacher','Computing','Instructor',?)").bind(facultyId,facultyEmail,now),
  d.prepare("INSERT INTO faculty_profiles (id,email,name,department,designation,created_at) VALUES (?,?,'Other Teacher','Computing','Instructor',?)").bind(otherId,otherEmail,now),
  d.prepare("INSERT INTO delegated_admins (id,email,google_subject,added_by,created_at) VALUES (?,'delegate@example.invalid','verified-delegate',?,?)").bind(delegateId,ownerEmail,now)
 ]);
 const faculty=await nativeFaculty(facultyEmail),other=await nativeFaculty(otherEmail),pending=await nativeFaculty("pending@example.invalid");
 const delegateRaw=randomBytes(32).toString("hex");
 await d.prepare("INSERT INTO portal_sessions(key,role,account,expires_at) VALUES (?,'admin',?,?)").bind(digest(delegateRaw),"delegated-admin:"+delegateId,Date.now()+3600000).run();
 const delegate={cookie:"__Host-scs-active-portal="+delegateRaw};
 const existing=()=>d.prepare("SELECT * FROM faculty_payout_accounts WHERE faculty_id=?").bind(facultyId).first();

 assert.match(await (await req(income,faculty)).text(),/Add bank details/);
 assert.doesNotMatch(await (await req(income,pending)).text(),/Add bank details/);
 assert.equal((await req(save,{},fixture)).status,403);
 assert.equal((await req(save,pending,fixture)).status,403);
 assert.equal((await req(save,owner,fixture)).status,403);
 assert.equal((await req(save,{...faculty,origin:"https://different.test"},fixture)).status,403);
 assert.match(loc(await req(save,faculty,{...fixture,ifsc:"wrong"})),/bankStatus=invalid/);
 assert.match(loc(await req(save,faculty,{...fixture,confirm:"555555555"})),/bankStatus=mismatch/);
 assert.equal((await req(save,faculty,{...fixture,unused:"x".repeat(4500)})).status,400);
 assert.equal(await existing(),null);
 const first=await req(save,faculty,{...fixture,faculty_id:otherId,email:otherEmail});
 assert.equal(loc(first),"/faculty?view=income&bankStatus=saved#payout-bank");
 const row=await existing();
 assert.match(row.encrypted_details,/^v1\.[\w+/=]+\.[\w+/=]+$/);
 for(const v of [number,fixture.holder,fixture.bank,fixture.ifsc.toUpperCase()])assert.ok(!JSON.stringify(row).includes(v));
 assert.equal(await d.prepare("SELECT 1 FROM faculty_payout_accounts WHERE faculty_id=?").bind(otherId).first(),null);
 assert.match(loc(await req(save,faculty,fixture)),/bankStatus=saved/);
 assert.notEqual((await existing()).encrypted_details,row.encrypted_details);

 const facultyPage=await req(income,faculty);
 assert.match(facultyPage.headers.get("cache-control"),/no-store/);
 const masked=await facultyPage.text();
 assert.match(masked,/Account ending in (?:<!-- -->)?7310/);
 assert.ok(!masked.includes(number));
 assert.ok(!masked.includes(fixture.holder));
 assert.doesNotMatch(await (await req(income,other)).text(),/Account ending in/);
 const adminPage=await (await req(admin,owner)).text();
 assert.match(adminPage,/Show bank details/);
 assert.match(adminPage,/Bank details not submitted/);
 assert.ok(!adminPage.includes(number));
 assert.doesNotMatch(await (await req(admin,delegate)).text(),/Show bank details|Bank details on file/);
 assert.ok(!(await (await req("/api/admin",owner)).text()).includes(number));

 assert.equal((await req(reveal,owner)).status,405);
 for(const denied of [{},faculty,delegate,{...owner,origin:"https://different.test"},{authorization:"Bearer "+apiSecret}])
  assert.equal((await req(reveal,denied,{faculty:facultyId})).status,403);
 assert.equal((await req(reveal,owner,{faculty:otherId})).status,404);
 const firstReveal=await req(reveal,owner,{faculty:facultyId});
 assert.equal(firstReveal.status,200);
 assert.match(firstReveal.headers.get("cache-control"),/no-store/);
 assert.deepEqual((await firstReveal.json()).details,{holder:fixture.holder,bank:fixture.bank,account:number,ifsc:"ABCD0A12345"});
 const audit=await d.prepare("SELECT actor,action,target FROM admin_audit").first();
 assert.deepEqual(audit,{actor:ownerEmail,action:"view faculty payout bank details",target:facultyId});
 // The encrypted value cannot be reused on a different faculty profile.
 await d.prepare("INSERT INTO faculty_payout_accounts VALUES (?,?,?)").bind(otherId,row.encrypted_details,now).run();
 assert.equal((await req(reveal,owner,{faculty:otherId})).status,503);
 assert.match(loc(await req(save,other,{intent:"remove",faculty:facultyId})),/bankStatus=removed/);
 assert.ok(await existing());
 await d.prepare("UPDATE faculty_profiles SET active=0 WHERE id=?").bind(facultyId).run();
 assert.equal((await req(save,faculty,fixture)).status,403);
 await d.prepare("UPDATE faculty_profiles SET active=1 WHERE id=?").bind(facultyId).run();
 assert.match(loc(await req(save,faculty,{intent:"remove"})),/bankStatus=removed/);
 assert.equal(await existing(),null);
 assert.equal((await req(reveal,owner,{faculty:facultyId})).status,404);
 assert.match(await (await req(income,faculty)).text(),/Add bank details/);
 assert.equal(await d.prepare("SELECT count(*) AS n FROM faculty_payout_log").first("n"),0);
 assert.equal(await d.prepare("SELECT count(*) AS n FROM faculty_assignments").first("n"),0);
 console.log("PASS: validated faculty bank details, encrypted records, masked pages, owner-only audited disclosure, record isolation, removal and no payout side effects.");
}finally{await mf.dispose();}
