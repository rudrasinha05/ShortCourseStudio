import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare,createFetchMock} from "miniflare";

const origin="https://site.test";
const root="dist/server";
const jsonHeaders={headers:{"content-type":"application/json"}};
const sha=(value)=>createHash("sha256").update(value).digest("hex");

async function loadModules(){
 return ["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
}

async function boot(extraBindings={}){
 const modules=await loadModules();
 const fetchMock=createFetchMock();
 fetchMock.disableNetConnect();
 const sentEmailPromises=[];
 fetchMock.get("https://api.resend.com").intercept({path:"/emails",method:"POST"}).reply((opts)=>{
  const bodyPromise=new Response(opts.body).text().then(raw=>JSON.parse(raw));
  sentEmailPromises.push(bodyPromise);
  return {statusCode:200,data:{id:"synthetic-email-"+sentEmailPromises.length},responseOptions:jsonHeaders};
 }).persist();
 const sentEmails=()=>Promise.all(sentEmailPromises);
 const mf=new Miniflare({
  modulesRoot:root,
  modules,
  compatibilityDate:"2026-05-15",
  compatibilityFlags:["nodejs_compat"],
  d1Databases:["DB"],
  r2Buckets:["BUCKET"],
  fetchMock,
  bindings:{
   SITE_ADMIN_EMAIL:"owner@example.invalid",
   RESEND_API_KEY:"resend-test-secret",
   OTP_EMAIL_FROM:"Short Course Studio <no-reply@example.invalid>",
   ...extraBindings,
  },
 });
 const db=await mf.getD1Database("DB");
 for(const file of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort()){
  for(const stmt of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint")){
   if(stmt.trim())await db.prepare(stmt.trim()).run();
  }
 }
 await seedFixtureCourses(db);
 const req=(path,init={})=>mf.dispatchFetch(origin+path,{redirect:"manual",...init});
 const get=(path,cookie="",extra={})=>req(path,{headers:{...(cookie?{cookie}:{}),...extra}});
 const post=(path,fields,cookie="",extra={})=>req(path,{
  method:"POST",
  headers:{origin,"content-type":"application/x-www-form-urlencoded",...(cookie?{cookie}:{}),...extra},
  body:new URLSearchParams(fields),
 });
 const loc=(r)=>r.headers.get("location")??"";
 const cookieOf=(r,name="__Host-scs-active-portal")=>r.headers.getSetCookie().find(v=>v.startsWith(name+"="))?.split(";")[0]??"";
 const setForgotFlag=async(on)=>db.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at")
  .bind(JSON.stringify({forgot_password:on}),new Date().toISOString()).run();
 return {mf,db,fetchMock,sentEmails,req,get,post,loc,cookieOf,setForgotFlag};
}

function extractToken(emailText){
 const match=emailText.match(/https:\/\/site\.test\/reset-password\?token=([a-f0-9]{64})/);
 return match?match[1]:null;
}

test("flag OFF or missing email config hides Forgot password? link and blocks all endpoints",async()=>{
 const t=await boot();
 try{
  // Flag defaults to OFF.
  for(const path of ["/login","/login?return_to=%2Fstaff","/faculty/login","/admin/login"]){
   const html=await (await t.get(path)).text();
   assert.doesNotMatch(html,/Forgot password\?/,`${path} leaked Forgot password? while flag OFF`);
  }
  assert.equal((await t.get("/forgot-password")).status,404);
  assert.equal((await t.get("/reset-password?token="+"a".repeat(64))).status,404);
  assert.equal((await t.post("/forgot-password/request",{role:"student",email:"a@example.invalid"})).status,404);
  assert.equal((await t.post("/reset-password/confirm",{token:"a".repeat(64),password:"Nw2!qZxVbn#123",confirm:"Nw2!qZxVbn#123"})).status,404);
  assert.equal((await t.sentEmails()).length,0);
 }finally{
  await t.mf.dispose();
  await t.fetchMock.close();
 }

 // Flag ON, but OTP_EMAIL_FROM is missing -> still hidden and refused cleanly.
 const noFrom=await boot({OTP_EMAIL_FROM:""});
 try{
  await noFrom.setForgotFlag(true);
  for(const path of ["/login","/faculty/login","/admin/login"]){
   const html=await (await noFrom.get(path)).text();
   assert.doesNotMatch(html,/Forgot password\?/,`${path} leaked Forgot password? without OTP_EMAIL_FROM`);
  }
  assert.equal((await noFrom.get("/forgot-password")).status,404);
  assert.equal((await noFrom.post("/forgot-password/request",{role:"student",email:"a@example.invalid"})).status,404);
  assert.equal((await noFrom.post("/reset-password/confirm",{token:"a".repeat(64),password:"Nw2!qZxVbn#123",confirm:"Nw2!qZxVbn#123"})).status,404);
 }finally{
  await noFrom.mf.dispose();
  await noFrom.fetchMock.close();
 }

 // Flag ON, but RESEND_API_KEY is missing -> still hidden and refused cleanly.
 const noKey=await boot({RESEND_API_KEY:""});
 try{
  await noKey.setForgotFlag(true);
  for(const path of ["/login","/faculty/login","/admin/login"]){
   const html=await (await noKey.get(path)).text();
   assert.doesNotMatch(html,/Forgot password\?/,`${path} leaked Forgot password? without RESEND_API_KEY`);
  }
  assert.equal((await noKey.get("/forgot-password")).status,404);
  assert.equal((await noKey.post("/forgot-password/request",{role:"student",email:"a@example.invalid"})).status,404);
 }finally{
  await noKey.mf.dispose();
  await noKey.fetchMock.close();
 }
});

test("flag ON with email configured: login links, no enumeration, Google-only accounts, student reset, expiry, single-use, session invalidation, and audit log",async()=>{
 const t=await boot();
 try{
  await t.setForgotFlag(true);

  // Links appear on all password sign-in pages, NOT on signup tabs.
  const studentLoginHtml=await (await t.get("/login")).text();
  assert.match(studentLoginHtml,/href="\/forgot-password\?role=student">Forgot password\?<\/a>/);
  assert.doesNotMatch(await (await t.get("/login?mode=signup")).text(),/Forgot password\?/);
  assert.match(await (await t.get("/login?return_to=%2Fstaff")).text(),/href="\/forgot-password\?role=staff">Forgot password\?<\/a>/);
  assert.match(await (await t.get("/faculty/login")).text(),/href="\/forgot-password\?role=faculty">Forgot password\?<\/a>/);
  assert.doesNotMatch(await (await t.get("/faculty/login?mode=signup")).text(),/Forgot password\?/);
  assert.match(await (await t.get("/admin/login")).text(),/href="\/forgot-password\?role=admin">Forgot password\?<\/a>/);

  // Cross-origin CSRF protection.
  assert.equal((await t.post("/forgot-password/request",{role:"student",email:"nobody@example.invalid"},"",{origin:"https://evil.invalid","sec-fetch-site":"cross-site"})).status,403);
  assert.equal((await t.post("/reset-password/confirm",{token:"a".repeat(64),password:"Nw2!qZxVbn#123",confirm:"Nw2!qZxVbn#123"},"",{origin:"https://evil.invalid","sec-fetch-site":"cross-site"})).status,403);

  // Create a native password student and sign in twice (2 concurrent sessions).
  const studentEmail="student.reset@example.invalid";
  const oldPassword="Or1g!nalPw#9xQz";
  const newPassword="Up7!datedStudentPw#99";
  const signupRes=await t.post("/student/auth/signup",{full_name:"Reset Student",username:"reset.student",email:studentEmail,password:oldPassword});
  const session1=t.cookieOf(signupRes);
  assert.ok(session1);
  const signin2=await t.post("/student/auth/signin",{username:"reset.student",password:oldPassword});
  const session2=t.cookieOf(signin2);
  assert.ok(session2&&session2!==session1);
  assert.equal((await (await t.get("/student/wishlist-data",session1)).json()).account,true);
  assert.equal((await (await t.get("/student/wishlist-data",session2)).json()).account,true);

  const studentRow=await t.db.prepare("SELECT id FROM student_accounts WHERE email=?").bind(studentEmail).first();
  assert.ok(studentRow?.id);

  // Seed Google-only student, Google-only faculty, and delegated admin.
  await t.db.prepare("INSERT INTO student_accounts(id,username,email,full_name,password,created_at) VALUES(?,?,?,?,?,?)")
   .bind("g-stu-1","g-student-only","google.student@example.invalid","Google Student","google-only",Date.now()).run();
  await t.db.prepare("INSERT INTO student_google_identities(subject,student_id,created_at) VALUES(?,?,?)")
   .bind("sub-google-stu-1","g-stu-1",Date.now()).run();
  await t.db.prepare("INSERT INTO faculty_accounts(id,username,email,first_name,last_name,password,verified_at,provider,subject,created_at) VALUES(?,?,?,?,?,NULL,?,?,?,?)")
   .bind("g-fac-1","g.faculty","google.faculty@example.invalid","Google","Faculty",Date.now(),"google","sub-google-fac-1",Date.now()).run();
  await t.db.prepare("INSERT INTO delegated_admins(id,email,google_subject,added_by,created_at) VALUES(?,?,?,?,?)")
   .bind("del-admin-1","delegated.admin@example.invalid","sub-del-1","owner@example.invalid",new Date().toISOString()).run();

  // 1) Non-existent email: neutral response, NO token row, NO email.
  const missingReq=await t.post("/forgot-password/request",{role:"student",email:"does.not.exist@example.invalid"});
  assert.equal(missingReq.status,303);
  assert.equal(t.loc(missingReq),"/forgot-password?role=student&status=sent");
  const missingHtml=await (await t.get(t.loc(missingReq))).text();
  assert.equal((await t.sentEmails()).length,0);
  assert.equal(await t.db.prepare("SELECT COUNT(*) AS n FROM password_reset_tokens").first("n"),0);

  // 2) Google-only student: identical neutral web response, NO token row, polite Google email (no reset link).
  const googleStuReq=await t.post("/forgot-password/request",{role:"student",email:"google.student@example.invalid"});
  assert.equal(googleStuReq.status,303);
  assert.equal(t.loc(googleStuReq),"/forgot-password?role=student&status=sent");
  const googleStuHtml=await (await t.get(t.loc(googleStuReq))).text();
  assert.equal(googleStuHtml,missingHtml,"Google-only and unknown email must render identical response");
  assert.equal(await t.db.prepare("SELECT COUNT(*) AS n FROM password_reset_tokens").first("n"),0);
  let emails=await t.sentEmails();
  assert.equal(emails.length,1);
  assert.deepEqual(emails[0].to,["google.student@example.invalid"]);
  assert.match(emails[0].text,/Sign in with Google/i);
  assert.doesNotMatch(emails[0].text,/reset-password/);

  // Google-only faculty and delegated admin also get polite Google notice and no token.
  const googleFacReq=await t.post("/forgot-password/request",{role:"faculty",email:"google.faculty@example.invalid"});
  assert.equal(t.loc(googleFacReq),"/forgot-password?role=faculty&status=sent");
  const delAdminReq=await t.post("/forgot-password/request",{role:"admin",email:"delegated.admin@example.invalid"});
  assert.equal(t.loc(delAdminReq),"/forgot-password?role=admin&status=sent");
  assert.equal(await t.db.prepare("SELECT COUNT(*) AS n FROM password_reset_tokens").first("n"),0);
  emails=await t.sentEmails();
  assert.equal(emails.length,3);
  assert.match(emails[1].text,/Sign in with Google/i);
  assert.doesNotMatch(emails[1].text,/reset-password/);
  assert.match(emails[2].text,/Sign in with Google/i);
  assert.doesNotMatch(emails[2].text,/reset-password/);

  // 3) Existing password student: identical neutral redirect/page, token hashed in DB, 30-min expiry, email sent.
  const existingReq=await t.post("/forgot-password/request",{role:"student",email:studentEmail.toUpperCase()});
  assert.equal(existingReq.status,303);
  assert.equal(t.loc(existingReq),"/forgot-password?role=student&status=sent");
  const existingHtml=await (await t.get(t.loc(existingReq))).text();
  assert.equal(existingHtml,missingHtml,"existing and unknown email must render identical response");
  emails=await t.sentEmails();
  assert.equal(emails.length,4);
  const resetMail=emails[3];
  assert.equal(resetMail.from,"Short Course Studio <no-reply@example.invalid>");
  assert.deepEqual(resetMail.to,[studentEmail]);
  const rawToken=extractToken(resetMail.text);
  assert.ok(rawToken,"reset email must contain 64-hex token link");

  const tokenRow=await t.db.prepare("SELECT token_hash,role,account_id,email,expires_at,used_at,created_at FROM password_reset_tokens").first();
  assert.ok(tokenRow);
  assert.equal(tokenRow.token_hash,sha(rawToken),"raw token must be stored SHA-256 hashed");
  assert.notEqual(tokenRow.token_hash,rawToken);
  assert.equal(tokenRow.role,"student");
  assert.equal(tokenRow.account_id,studentRow.id);
  assert.equal(tokenRow.used_at,null);
  assert.equal(tokenRow.expires_at-tokenRow.created_at,30*60*1000,"token TTL must be exactly 30 minutes");

  // Reset & forgot page HTTP headers & form.
  const forgotPageRes=await t.get("/forgot-password?role=student");
  assert.equal(forgotPageRes.status,200);
  assert.equal(forgotPageRes.headers.get("cache-control"),"private, no-store");
  assert.equal(forgotPageRes.headers.get("referrer-policy"),"no-referrer");
  const resetPageRes=await t.get("/reset-password?token="+rawToken);
  assert.equal(resetPageRes.status,200);
  assert.equal(resetPageRes.headers.get("cache-control"),"private, no-store");
  assert.equal(resetPageRes.headers.get("referrer-policy"),"no-referrer");
  const resetPageHtml=await resetPageRes.text();
  assert.match(resetPageHtml,/<meta name="robots" content="noindex, nofollow"/i);
  assert.match(resetPageHtml,/action="\/reset-password\/confirm"/);

  // Password < 12 chars rejected without consuming token.
  const shortRes=await t.post("/reset-password/confirm",{token:rawToken,password:"short11char",confirm:"short11char"});
  assert.equal(shortRes.status,303);
  assert.match(t.loc(shortRes),/error=password-short/);
  assert.equal((await t.db.prepare("SELECT used_at FROM password_reset_tokens WHERE token_hash=?").bind(sha(rawToken)).first()).used_at,null);

  // Password mismatch rejected without consuming token.
  const mismatchRes=await t.post("/reset-password/confirm",{token:rawToken,password:newPassword,confirm:newPassword+"x"});
  assert.equal(mismatchRes.status,303);
  assert.match(t.loc(mismatchRes),/error=mismatch/);
  assert.equal((await t.db.prepare("SELECT used_at FROM password_reset_tokens WHERE token_hash=?").bind(sha(rawToken)).first()).used_at,null);

  // Valid password reset succeeds.
  const confirmRes=await t.post("/reset-password/confirm",{token:rawToken,password:newPassword,confirm:newPassword});
  assert.equal(confirmRes.status,303);
  assert.equal(t.loc(confirmRes),"/reset-password?status=done&role=student");
  const doneHtml=await (await t.get(t.loc(confirmRes))).text();
  assert.match(doneHtml,/Password updated/);

  // Single-use: token is marked used, cannot be reused.
  const usedRow=await t.db.prepare("SELECT used_at FROM password_reset_tokens WHERE token_hash=?").bind(sha(rawToken)).first();
  assert.ok(usedRow.used_at!==null);
  const reuseRes=await t.post("/reset-password/confirm",{token:rawToken,password:"An7!otherValidZ#123",confirm:"An7!otherValidZ#123"});
  assert.equal(reuseRes.status,303);
  assert.match(t.loc(reuseRes),/error=invalid-token/);
  assert.match(await (await t.get("/reset-password?token="+rawToken)).text(),/already been used/);

  // Session invalidation: BOTH prior student sessions are dead.
  assert.equal((await (await t.get("/student/wishlist-data",session1)).json()).account,false);
  assert.equal((await (await t.get("/student/wishlist-data",session2)).json()).account,false);
  assert.equal(await t.db.prepare("SELECT COUNT(*) AS n FROM portal_sessions WHERE account=?").bind("student-account:"+studentRow.id).first("n"),0);

  // Old password fails, new password works.
  assert.match(t.loc(await t.post("/student/auth/signin",{username:"reset.student",password:oldPassword})),/invalid-login/);
  const freshLogin=await t.post("/student/auth/signin",{username:"reset.student",password:newPassword});
  assert.equal(t.loc(freshLogin),"/student");
  assert.ok(t.cookieOf(freshLogin));

  // Audit log entries exist and never leak token or password.
  const audits=(await t.db.prepare("SELECT actor,action,target,previous,next FROM admin_audit WHERE target=? ORDER BY id").bind("student:"+studentRow.id).all()).results;
  assert.ok(audits.some(a=>a.action==="password reset requested"&&a.actor===studentEmail));
  assert.ok(audits.some(a=>a.action==="password reset completed"&&a.actor===studentEmail&&a.next==="sessions_revoked"));
  const serializedAudits=JSON.stringify(audits);
  assert.ok(!serializedAudits.includes(rawToken),"audit log must never include raw token");
  assert.ok(!serializedAudits.includes(newPassword),"audit log must never include password");

  // 4) Token expiry (30 minutes): expired token is refused on GET and POST.
  await t.post("/forgot-password/request",{role:"student",email:studentEmail});
  const expiringToken=extractToken((await t.sentEmails()).at(-1).text);
  assert.ok(expiringToken);
  await t.db.prepare("UPDATE password_reset_tokens SET expires_at=created_at-1 WHERE token_hash=?").bind(sha(expiringToken)).run();
  const expiredPage=await (await t.get("/reset-password?token="+expiringToken)).text();
  assert.match(expiredPage,/expired/i);
  assert.doesNotMatch(expiredPage,/action="\/reset-password\/confirm"/);
  const expiredPost=await t.post("/reset-password/confirm",{token:expiringToken,password:"Af4#terExpiryZ!123",confirm:"Af4#terExpiryZ!123"});
  assert.match(t.loc(expiredPost),/error=invalid-token/);
  // Password remained `newPassword`.
  assert.equal(t.loc(await t.post("/student/auth/signin",{username:"reset.student",password:newPassword})),"/student");
 }finally{
  await t.mf.dispose();
  await t.fetchMock.close();
 }
});

test("faculty (+ staff) and owner admin password resets invalidate all sessions and write audit logs",async()=>{
 const t=await boot();
 try{
  await t.setForgotFlag(true);

  // --- Faculty + Staff ---
  const facEmail="faculty.reset@example.invalid";
  const facOld="faculty-initial-password-12";
  const facNew="faculty-updated-password-99";
  const facSignup=await t.post("/faculty/auth/signup",{first_name:"Reset",last_name:"Faculty",username:"reset.faculty",phone:"+919876543210",email:facEmail,password:facOld});
  const facCookie=t.cookieOf(facSignup,"__Host-scs-faculty");
  assert.ok(facCookie);
  const facRow=await t.db.prepare("SELECT id FROM faculty_accounts WHERE email=?").bind(facEmail).first();
  await t.db.prepare("UPDATE faculty_accounts SET verified_at=? WHERE id=?").bind(Date.now(),facRow.id).run();
  await t.db.prepare("INSERT INTO admin_staff(email,role,active,updated_at) VALUES(?,'admissions',1,?)").bind(facEmail,new Date().toISOString()).run();
  const staffLogin=await t.post("/student/auth/staff",{username:"reset.faculty",password:facOld});
  const staffCookie=t.cookieOf(staffLogin);
  assert.ok(staffCookie);
  assert.match(await (await t.get("/staff",staffCookie)).text(),/admissions/);

  // Request reset via role=staff (maps to faculty account).
  const facResetReq=await t.post("/forgot-password/request",{role:"staff",email:facEmail});
  assert.equal(t.loc(facResetReq),"/forgot-password?role=staff&status=sent");
  const facToken=extractToken((await t.sentEmails()).at(-1).text);
  assert.ok(facToken);
  const facConfirm=await t.post("/reset-password/confirm",{token:facToken,password:facNew,confirm:facNew});
  assert.equal(t.loc(facConfirm),"/reset-password?status=done&role=faculty");

  // Both faculty session AND staff session are revoked.
  assert.equal(t.loc(await t.get("/faculty",facCookie)),"/faculty/login");
  assert.doesNotMatch(await (await t.get("/staff",staffCookie)).text(),/Role:.*admissions/);
  assert.equal(await t.db.prepare("SELECT COUNT(*) AS n FROM faculty_auth_sessions WHERE account_id=?").bind(facRow.id).first("n"),0);
  assert.equal(await t.db.prepare("SELECT COUNT(*) AS n FROM portal_sessions WHERE role='staff' AND account=?").bind("staff-account:"+facRow.id).first("n"),0);

  // Old fails, new works for both faculty and staff.
  assert.match(t.loc(await t.post("/faculty/auth/signin",{username:"reset.faculty",password:facOld})),/invalid-login/);
  assert.equal(t.loc(await t.post("/faculty/auth/signin",{username:"reset.faculty",password:facNew})),"/faculty");
  assert.equal(t.loc(await t.post("/student/auth/staff",{username:"reset.faculty",password:facNew})),"/staff");
  assert.ok(await t.db.prepare("SELECT 1 FROM admin_audit WHERE action='password reset completed' AND target=?").bind("faculty:"+facRow.id).first());

  // --- Owner Admin ---
  const ownerEmail="owner@example.invalid";
  const adminOld="owner-initial-password-1234";
  const adminNew="owner-updated-password-5678";
  // Set initial owner password via first-time owner setup flow.
  const ownerHeaders={"oai-authenticated-user-id":"owner-1","oai-authenticated-user-email":ownerEmail};
  const enterRes=await t.post("/session/enter",{return_to:"/admin"},"",ownerHeaders);
  const setupCookie=t.cookieOf(enterRes);
  const setPwRes=await t.post("/admin/auth/set-password",{password:adminOld,confirm:adminOld},setupCookie,ownerHeaders);
  const adminSession=t.cookieOf(setPwRes);
  assert.equal((await t.get("/api/admin",adminSession)).status,200);

  const adminReq=await t.post("/forgot-password/request",{role:"admin",email:ownerEmail});
  assert.equal(t.loc(adminReq),"/forgot-password?role=admin&status=sent");
  const adminToken=extractToken((await t.sentEmails()).at(-1).text);
  assert.ok(adminToken);
  // Owner admin reset enforces 14-char minimum (rejects 13 chars without consuming token) and shows minLength="14".
  const adminResetPage=await t.get("/reset-password?token="+adminToken);
  assert.equal(adminResetPage.headers.get("referrer-policy"),"no-referrer");
  const adminResetHtml=await adminResetPage.text();
  assert.match(adminResetHtml,/minLength="14"|minlength="14"/i);
  const adminShort=await t.post("/reset-password/confirm",{token:adminToken,password:"admin-13-char",confirm:"admin-13-char"});
  assert.match(t.loc(adminShort),/error=password-short/);
  assert.equal((await t.db.prepare("SELECT used_at FROM password_reset_tokens WHERE token_hash=?").bind(sha(adminToken)).first()).used_at,null);
  const adminConfirm=await t.post("/reset-password/confirm",{token:adminToken,password:adminNew,confirm:adminNew});
  assert.equal(t.loc(adminConfirm),"/reset-password?status=done&role=admin");

  // Previous admin session is invalidated.
  assert.equal((await t.get("/api/admin",adminSession)).status,401);
  // Old password fails, new password works.
  assert.match(t.loc(await t.post("/admin/auth/password",{email:ownerEmail,password:adminOld})),/invalid/);
  const adminLogin=await t.post("/admin/auth/password",{email:ownerEmail,password:adminNew});
  assert.equal(t.loc(adminLogin),"/admin");
  assert.equal((await t.get("/api/admin",t.cookieOf(adminLogin))).status,200);
  assert.ok(await t.db.prepare("SELECT 1 FROM admin_audit WHERE action='password reset completed' AND target=?").bind("admin:"+ownerEmail).first());
 }finally{
  await t.mf.dispose();
  await t.fetchMock.close();
 }
});

test("D1 rate limits enforce caps on both forgot-password request and reset-password confirm endpoints",async()=>{
 const t=await boot();
 try{
  await t.setForgotFlag(true);
  const email="ratelimit.student@example.invalid";
  await t.post("/student/auth/signup",{full_name:"Rate Limit Student",username:"rate.student",email,password:"Kw8!mnbVcx#q12"});

  // Subject limit on request endpoint is 5 per 15 min window.
  for(let i=1;i<=5;i++){
   const res=await t.post("/forgot-password/request",{role:"student",email},"",{"cf-connecting-ip":"198.51.100.10"});
   assert.equal(t.loc(res),"/forgot-password?role=student&status=sent",`request ${i} should succeed`);
  }
  const emailsBeforeLimit=(await t.sentEmails()).length;
  const blockedReq=await t.post("/forgot-password/request",{role:"student",email},"",{"cf-connecting-ip":"198.51.100.10"});
  assert.equal(t.loc(blockedReq),"/forgot-password?role=student&status=rate");
  assert.equal((await t.sentEmails()).length,emailsBeforeLimit,"rate-limited request must not send email");

  // Confirm endpoint subject limit is 8 per 15 min window.
  const token=extractToken((await t.sentEmails()).at(-1).text);
  assert.ok(token);
  for(let i=1;i<=8;i++){
   const res=await t.post("/reset-password/confirm",{token,password:"short",confirm:"short"},"",{"cf-connecting-ip":"198.51.100.20"});
   assert.match(t.loc(res),/error=password-short/,`confirm attempt ${i} should validate password`);
  }
  const blockedConfirm=await t.post("/reset-password/confirm",{token,password:"Vn3#wPassXyz!1234",confirm:"Vn3#wPassXyz!1234"},"",{"cf-connecting-ip":"198.51.100.20"});
  assert.match(t.loc(blockedConfirm),/error=rate/);
  // Token still not used because 9th attempt was rate-limited.
  assert.equal((await t.db.prepare("SELECT used_at FROM password_reset_tokens WHERE token_hash=?").bind(sha(token)).first()).used_at,null);
 }finally{
  await t.mf.dispose();
  await t.fetchMock.close();
 }
});
