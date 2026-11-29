import {Miniflare,createFetchMock} from "miniflare";
import {createHash,generateKeyPairSync,sign} from "node:crypto";
import {readFile,readdir} from "node:fs/promises";
import assert from "node:assert/strict";
import {activatePortal} from "./helpers/scoped-fetch.mjs";

const origin="https://site.test",root="dist/server",json={headers:{"content-type":"application/json"}};
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const fetchMock=createFetchMock();
fetchMock.disableNetConnect();
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],
 d1Databases:["DB"],r2Buckets:["BUCKET"],fetchMock,bindings:{
 SITE_ADMIN_EMAIL:"owner@example.invalid",STUDENT_GOOGLE_CLIENT_ID:"google-test-id",STUDENT_GOOGLE_CLIENT_SECRET:"google-test-secret",
 FACULTY_GITHUB_CLIENT_ID:"github-test-id",FACULTY_GITHUB_CLIENT_SECRET:"github-test-secret",RESEND_API_KEY:"resend-test-secret",FACULTY_EMAIL_FROM:"Test <test@example.invalid>",
 }});
const loc=(r)=>r.headers.get("location");
const cookie=(r,name="__Host-scs-faculty")=>r.headers.getSetCookie().find(x=>x.startsWith(name+"="))?.split(";")[0];
const view=(body)=>body.replace(/<!--.*?-->/g,"");
const req=(p,init={})=>mf.dispatchFetch(origin+p,{redirect:"manual",...init});
const get=(p,c="",extra={})=>req(p,{headers:{...(c?{cookie:c}:{}),...extra}});
const post=(p,fields,c="",override={})=>req(p,{method:"POST",headers:{origin,"content-type":"application/x-www-form-urlencoded",...(c?{cookie:c}:{}),...override},body:new URLSearchParams(fields)});
const page=async(...args)=>view(await(await get(...args)).text());
const cap=(value)=>createHash("sha256").update(value).digest("base64url");
const jwtPart=value=>Buffer.from(JSON.stringify(value)).toString("base64url");
const {privateKey,publicKey}=generateKeyPairSync("rsa",{modulusLength:2048});
const jwk={...publicKey.export({format:"jwk"}),kid:"test-faculty-key",alg:"RS256",use:"sig"};

try{
 const db=await mf.getD1Database("DB");
 for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())
  for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();

 const centre=await page("/faculty");
 assert.match(centre,/<a class="btn primary" href="\/faculty\/login">Sign in \/ Sign up/);
 const loginPage=await page("/faculty/login");
 assert.match(loginPage,/name="username".*name="password"/s);
 const googleForm=loginPage.match(/<form[^>]*action="\/faculty\/auth\/google\/start"[^>]*>/)?.[0]??"";
 assert.match(googleForm,/method="post"/);
 assert.match(googleForm,/target="_top"/);
 assert.match(loginPage,/Sign in with Google/);
 const signupPage=await page("/faculty/login?mode=signup");
 assert.match(signupPage,/Create account with Google/);
 for(const key of ["first_name","last_name","username","phone","email","password"])assert.match(signupPage,new RegExp('name="'+key+'"'));
 assert.equal((await get("/faculty/login")).headers.get("cache-control"),"private, no-store");

 let magicLink, mailBody;
 fetchMock.get("https://api.resend.com").intercept({path:"/emails",method:"POST"}).reply((opts)=>{
  mailBody=new Response(opts.body).text();
  return {statusCode:200,data:{id:"synthetic-email"},responseOptions:json};
 });
 const data={first_name:"Test",last_name:"Faculty",username:"Faculty.Test",email:"Owner@Example.Invalid",phone:"+91 9876543210",password:"test-password-for-local"};
 assert.equal((await post("/faculty/auth/signup",data,"",{origin:"https://unrelated.test"})).status,403);
 assert.match(loc(await post("/faculty/auth/signup",{...data,username:"invalid space"})),/invalid-signup/);
 const creation=await post("/faculty/auth/signup",data);
 assert.match(loc(creation),/^\/faculty\?auth=email-sent$/);
 const delivery=JSON.parse(await mailBody);
 assert.deepEqual(delivery.to,["owner@example.invalid"]);
 magicLink=new URL(delivery.text.match(/https:\/\/\S+/)[0]);
 const firstCookie=cookie(creation);
 assert.ok(firstCookie);
 assert.match(creation.headers.getSetCookie()[0],/Path=\/; Secure; HttpOnly; SameSite=Lax/);
 const row=await db.prepare("SELECT id,username,password,email,phone,verified_at FROM faculty_accounts").first();
 assert.equal(row.username,"faculty.test");
 assert.equal(row.phone,"+919876543210");
 assert.match(row.password,/^pbkdf2-sha256:[a-f0-9]{32}:[a-f0-9]{64}$/);
 assert.equal(row.verified_at,null);
 assert.match(loc(await post("/faculty/auth/signup",{...data,email:"other@example.invalid",username:"FACULTY.TEST"})),/username-taken/);
 assert.match(loc(await post("/faculty/auth/signin",{username:"faculty.test",password:"incorrect password"})),/invalid-login/);
 assert.match(loc(await post("/faculty/auth/signin",{username:"unknown",password:"incorrect password"})),/invalid-login/);

 const administrator={"oai-authenticated-user-id":"site-owner","oai-authenticated-user-email":row.email};
 const adminSession=(await activatePortal(mf,administrator,"/admin")).cookie;
 const adminDirectory="/admin?section=faculty&view=directory";
 const approvePath="/forms/admin/faculty-approve";
 const profilePath="/faculty/auth/profile";
 const profileFields={name:"New Faculty",department:"Computing",designation:"Instructor",qualification:"M.Tech in Computer Science",bio:"Teaches machine learning through practical labs."};
 assert.equal((await post(profilePath,profileFields)).status,403);
 assert.equal((await post(profilePath,profileFields,firstCookie)).status,403);
 const pendingPassword=await page(adminDirectory,adminSession,administrator);
 assert.match(pendingPassword,/Pending faculty registrations/);
 assert.match(pendingPassword,/owner@example\.invalid · Email not verified/);
 assert.match(loc(await post(approvePath,{...profileFields,id:row.id},adminSession,administrator)),/faculty-approval-unavailable/);
 await db.prepare("INSERT INTO faculty_profiles (id,email,name,department,designation,created_at) VALUES (?,?,?,?,?,?)").bind("teaching-faculty",row.email,"Faculty Test Profile","Computing","Instructor",new Date().toISOString()).run();
 assert.match(await page("/faculty",firstCookie,administrator),/Verify your faculty email/);
 assert.equal((await post("/forms/faculty/progress",{},firstCookie,administrator)).status,403);
 assert.match(await page("/student",firstCookie),/Sign in \/ Sign up/);
 assert.match(await page("/admin",firstCookie),/Admin sign in/);
 assert.match(await page(magicLink.pathname+magicLink.search,firstCookie),/Confirm email/);
 assert.match(loc(await post("/faculty/auth/verify",{token:magicLink.searchParams.get("token")},firstCookie)),/email-verified/);
 assert.match(await page("/faculty?view=teaching",firstCookie),/My assigned batches/);
 assert.equal(await db.prepare("SELECT count(*) AS n FROM faculty_email_verifications").first("n"),0);

 const signIn=await post("/faculty/auth/signin",{username:"FACULTY.TEST",password:data.password,view:"income"},firstCookie);
 assert.equal(loc(signIn),"/faculty?view=income");
 const secondCookie=cookie(signIn);
 assert.notEqual(firstCookie,secondCookie);
 assert.match(await page("/faculty",firstCookie),/Sign in \/ Sign up/);
 assert.match(await page("/faculty",secondCookie),/Faculty Test Profile/);
 assert.equal((await post("/forms/faculty/reminder-contact",{enabled:"no"},secondCookie)).status,303);
 const logoutPath="/faculty/auth/logout";
 assert.match(await page("/faculty",secondCookie),/action="\/faculty\/auth\/logout" method="post" target="_top"/);
 assert.equal((await post(logoutPath,{},secondCookie,{origin:"https://unrelated.test","sec-fetch-site":"cross-site"})).status,403);
 assert.match(await page("/faculty",secondCookie),/Faculty Test Profile/);
 const signOut=await post(logoutPath,{},secondCookie,{
  origin:"null","sec-fetch-site":"same-origin","MF-Sec-Fetch-Mode":"navigate","sec-fetch-dest":"document","sec-fetch-user":"?1",
 });
 assert.equal(loc(signOut),"/faculty/login");
 assert.ok(signOut.headers.getSetCookie().some(v=>v.startsWith("__Host-scs-faculty=;")&&v.includes("Max-Age=0")));
 assert.match(await page("/faculty",secondCookie),/Sign in \/ Sign up/);

 const googleToken=fetchMock.get("https://oauth2.googleapis.com");
 const googleKeys=fetchMock.get("https://www.googleapis.com");
 const githubToken=fetchMock.get("https://github.com");
 const githubInfo=fetchMock.get("https://api.github.com");
 const startPath="/faculty/auth/google/start";
 const viewName="proposals";
 const nav={"sec-fetch-site":"same-origin","MF-Sec-Fetch-Mode":"navigate","sec-fetch-dest":"document","sec-fetch-user":"?1"};
 assert.equal((await post(startPath,{},"",{...nav,origin:"null","sec-fetch-site":"cross-site"})).status,403);
 assert.equal((await post(startPath,{},"",{...nav,origin:"null","sec-fetch-user":"?0"})).status,403);
 assert.equal(loc(await get(startPath)),"/faculty/login");
 async function start(provider){
  const r=provider==="google"?await post(startPath,{view:viewName},"",{origin:"null",...nav}):await get("/faculty/auth/"+provider+"/start?view="+viewName);
  assert.equal(r.status,303);
  const u=new URL(loc(r)),state=u.searchParams.get("state"),oauthCookie=cookie(r,"__Host-scs-faculty-oauth");
  const callback=provider==="google"?"/student/auth/google/callback":"/faculty/auth/"+provider+"/callback";
  assert.equal(u.searchParams.get("redirect_uri"),origin+callback);
  assert.equal(u.searchParams.get("code_challenge_method"),"S256");
  assert.match(r.headers.getSetCookie()[0],/Secure; HttpOnly; SameSite=Lax/);
  if(provider==="google"){
   assert.equal(u.origin,"https://accounts.google.com");
   assert.match(u.searchParams.get("nonce"),/^[a-f0-9]{64}$/);
  }
  return {url:u,oauthCookie,urlPath:callback+"?state="+state+"&code=mock-code"};
 }
 async function complete(attempt,claims={}){
  const now=Math.floor(Date.now()/1000);
  const googleClaims={iss:"https://accounts.google.com",aud:"google-test-id",nonce:attempt.url.searchParams.get("nonce"),exp:now+600,iat:now,sub:"mock-google-user",email:"faculty.test@gmail.com",email_verified:true,given_name:"Google",family_name:"Faculty",...claims};
  const unsigned=jwtPart({alg:"RS256",kid:jwk.kid})+"."+jwtPart(googleClaims);
  const id_token=unsigned+"."+sign("RSA-SHA256",Buffer.from(unsigned),privateKey).toString("base64url");
  let exchange;
  googleToken.intercept({path:"/token",method:"POST"}).reply(opts=>{
   exchange=new Response(opts.body).text();
   return {statusCode:200,data:{id_token},responseOptions:json};
  });
  googleKeys.intercept({path:"/oauth2/v3/certs",method:"GET"}).reply(200,{keys:[jwk]},json);
  const r=await get(attempt.urlPath,attempt.oauthCookie);
  const fields=new URLSearchParams(await exchange);
  assert.equal(cap(fields.get("code_verifier")),attempt.url.searchParams.get("code_challenge"));
  assert.equal(fields.get("redirect_uri"),origin+"/student/auth/google/callback");
  return r;
 }
 const addProfile=(id,email,name,active=1)=>db.prepare("INSERT INTO faculty_profiles (id,email,name,department,designation,created_at,active) VALUES (?,?,?,?,?,?,?)").bind(id,email,name,"Computing","Instructor",new Date().toISOString(),active).run();

 const google=await start("google");
 assert.match(loc(await get(google.urlPath)),/google-expired/);
 await addProfile("google-faculty","faculty.test@gmail.com","Approved Google Faculty");
 const oauthLogin=await complete(google);
 const googleSession=cookie(oauthLogin);
 assert.equal(loc(oauthLogin),"/faculty?view=proposals");
 assert.ok(googleSession);
 assert.match(await page("/faculty",googleSession),/Approved Google Faculty/);
 assert.match(await page("/student",googleSession),/Sign in \/ Sign up/);
 assert.match(await page("/admin",googleSession),/Admin sign in/);
 assert.equal(await db.prepare("SELECT username FROM faculty_accounts WHERE provider='google'").first("username"),"faculty.test_2");
 assert.match(loc(await get(google.urlPath,google.oauthCookie)),/oauth-expired/);
 assert.equal(await db.prepare("SELECT count(*) AS n FROM student_google_identities").first("n"),0);

 for(const claims of [{nonce:"other"}, {aud:"wrong-client"}, {email_verified:false}, {email:"unmanaged@example.invalid",sub:"unmanaged"}]){
  assert.match(loc(await complete(await start("google"),claims)),/oauth-email/);
 }
 const firstGoogleClaims={email:"new.faculty@gmail.com",sub:"new-faculty-google"};
 const unapproved=await complete(await start("google"),firstGoogleClaims);
 const pendingSession=cookie(unapproved);
 assert.equal(loc(unapproved),"/faculty?view=proposals");
 assert.ok(pendingSession);
 const pendingAccount=await db.prepare("SELECT id,verified_at FROM faculty_accounts WHERE email=?").bind(firstGoogleClaims.email).first();
 assert.ok(pendingAccount?.verified_at);
 assert.equal(await db.prepare("SELECT count(*) AS n FROM faculty_profiles WHERE email=?").bind(firstGoogleClaims.email).first("n"),0);
 const profilePage=await page("/faculty",pendingSession);
 assert.match(profilePage,/Complete your faculty profile/);
 assert.match(profilePage,/<input(?=[^>]*name="qualification")(?=[^>]*required="")[^>]*>/);
 assert.match(profilePage,/<textarea(?=[^>]*name="bio")(?=[^>]*required="")[^>]*>/);
 assert.doesNotMatch(await page("/faculty?view=proposals",pendingSession),/Submit a new or revised course/);
 assert.equal((await post("/forms/faculty/proposal",{},pendingSession)).status,403);
 assert.equal((await post(approvePath,{...profileFields,id:pendingAccount.id},pendingSession)).status,403);
 assert.doesNotMatch(await page(adminDirectory,pendingSession),/new\.faculty@gmail\.com/);
 const incomplete=await page(adminDirectory,adminSession,administrator);
 assert.match(incomplete,/new\.faculty@gmail\.com · Awaiting faculty profile form/);
 assert.doesNotMatch(incomplete,/Approve teaching access/);
 const fakeRevision="01234567-89ab-4def-8fed-cba987654321";
 assert.match(loc(await post(approvePath,{id:pendingAccount.id,revision:fakeRevision,...profileFields},adminSession,administrator)),/faculty-approval-unavailable/);
 assert.match(loc(await post("/forms/admin/faculty",{email:firstGoogleClaims.email,...profileFields},adminSession,administrator)),/faculty-form-required/);
 for(const fields of [{qualification:""},{bio:"   "},{bio:"x".repeat(301)}]){
  assert.match(loc(await post(profilePath,{...profileFields,...fields},pendingSession)),/profile-invalid/);
 }
 assert.equal(await db.prepare("SELECT count(*) AS n FROM faculty_profile_submissions").first("n"),0);
 assert.equal((await post(profilePath,profileFields,pendingSession,{origin:"https://unrelated.test"})).status,403);
 assert.match(loc(await post(profilePath,{...profileFields,account_id:row.id,email:row.email},pendingSession)),/profile-saved/);
 assert.match(await page("/faculty",pendingSession),/Pending admin approval/);
 const pendingExit=cookie(await complete(await start("google"),firstGoogleClaims));
 assert.ok(pendingExit);
 assert.equal(loc(await post(logoutPath,{},pendingExit)),"/faculty/login");
 assert.match(await page("/faculty",pendingExit),/Sign in \/ Sign up/);
 const ready=await page(adminDirectory,adminSession,administrator);
 assert.match(ready,/new\.faculty@gmail\.com · Ready for review/);
 assert.match(ready,/Review submitted profile/);
 assert.match(ready,/M\.Tech in Computer Science/);
 assert.match(ready,/Teaches machine learning through practical labs/);
 const getRevision=()=>db.prepare("SELECT revision FROM faculty_profile_submissions WHERE account_id=?").bind(pendingAccount.id).first("revision");
 const revision=await getRevision();
 assert.ok(revision);
 assert.equal(await db.prepare("SELECT count(*) AS n FROM faculty_profile_submissions WHERE account_id=?").bind(row.id).first("n"),0);
 assert.equal((await post(approvePath,{id:pendingAccount.id,revision},pendingSession)).status,403);
 const again=await complete(await start("google"),firstGoogleClaims);
 assert.ok(cookie(again));
 assert.equal(await db.prepare("SELECT count(*) AS n FROM faculty_accounts WHERE email=?").bind(firstGoogleClaims.email).first("n"),1);
 const updatedBio="Teaches machine learning and data science.";
 assert.match(loc(await post(profilePath,{...profileFields,bio:updatedBio},cookie(again))),/profile-saved/);
 assert.match(loc(await post(approvePath,{id:pendingAccount.id,revision},adminSession,administrator)),/faculty-approval-unavailable/);
 const latestRevision=await getRevision();
 assert.notEqual(latestRevision,revision);
 const approved=await post(approvePath,{id:pendingAccount.id,revision:latestRevision,name:"Forged Name",email:"wrong@example.invalid"},adminSession,administrator);
 assert.match(loc(approved),/faculty-approved/);
 assert.match(await page(adminDirectory,adminSession,administrator),/New Faculty · Active/);
 assert.doesNotMatch(await page(adminDirectory,adminSession,administrator),/new\.faculty@gmail\.com · Ready for review/);
 assert.match(await page("/faculty?view=profile",pendingSession),/Teaches machine learning and data science/);
 assert.match(await page("/faculty?view=proposals",pendingSession),/Submit a new or revised course/);
 assert.match(loc(await post(profilePath,{...profileFields,bio:"Cannot change approved profile here."},pendingSession)),/profile-closed/);
 assert.match(loc(await post(approvePath,{id:pendingAccount.id,revision:latestRevision},adminSession,administrator)),/faculty-approval-unavailable/);

 const linked=await complete(await start("google"),{email:row.email,hd:"example.invalid",sub:"verified-existing-faculty"});
 assert.equal(loc(linked),"/faculty?view=proposals");
 assert.equal(await db.prepare("SELECT id FROM faculty_accounts WHERE subject='verified-existing-faculty'").first("id"),row.id);
 assert.match(await page("/faculty",cookie(linked)),/Faculty Test Profile/);

 await addProfile("pending-faculty","pending@gmail.com","Pending Faculty");
 await db.prepare("INSERT INTO faculty_accounts (id,username,email,first_name,last_name,password,created_at) VALUES (?,?,?,?,?,?,?)").bind("pending-local","pendingfaculty","pending@gmail.com","Pending","Faculty","fixture-unsent-password",Date.now()).run();
 assert.match(loc(await complete(await start("google"),{email:"pending@gmail.com",sub:"pending-google"})),/oauth-account/);
 assert.deepEqual(await db.prepare("SELECT provider,verified_at FROM faculty_accounts WHERE id='pending-local'").first(),{provider:null,verified_at:null});

 await db.prepare("UPDATE faculty_profiles SET active=0 WHERE id='google-faculty'").run();
 const disabled=await complete(await start("google"));
 assert.equal(loc(disabled),"/faculty?view=proposals");
 assert.match(await page("/faculty",cookie(disabled)),/Faculty access is not enabled/);
 assert.match(await page("/faculty",googleSession),/Faculty access is not enabled/);
 const github=await start("github");
 githubToken.intercept({path:"/login/oauth/access_token",method:"POST"}).reply(200,{access_token:"mock-github"},json);
 githubInfo.intercept({path:"/user",method:"GET"}).reply(200,{id:42,name:"Git Hub",login:"github-login-is-not-the-username"},json);
 githubInfo.intercept({path:"/user/emails",method:"GET"}).reply(200,[{primary:false,verified:true,email:"wrong@example.invalid"},{primary:true,verified:true,email:"another.faculty@example.invalid"}],json);
 assert.equal(loc(await get(github.urlPath,github.oauthCookie)),"/faculty?view=proposals");
 assert.equal(await db.prepare("SELECT username FROM faculty_accounts WHERE provider='github'").first("username"),"another.faculty");
 console.log("PASS: faculty signup, mandatory self-submitted profiles, admin review and revision-bound approval, role isolation, password sign-in, logout, shared-client Google callback, account reuse, verified linking, disabled teaching access, replay protection, and GitHub compatibility.");
}finally{await mf.dispose();await fetchMock.close();}
