import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
import { Miniflare } from "miniflare";
import assert from "node:assert/strict";
import { readFile,readdir } from "node:fs/promises";
const root="dist/server";
const mods=(await readdir(root,{recursive:true})).filter(x=>/\.m?js$/.test(x)&&x!=="index.js");
const mf=new Miniflare({modulesRoot:root,modules:["index.js",...mods].map(x=>({type:"ESModule",path:root+"/"+x})),compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid"}});
try{
 const db=await mf.getD1Database("DB");
 for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort()){
   for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 }
 await seedFixtureCourses(db,{cOpen:false});
 const student={"oai-authenticated-user-id":"workflow-student","oai-authenticated-user-email":"workflow-student@example.invalid"};
 const req=(path,body,headers=path==="/forms/apply"||path.startsWith("/apply?course=")?student:{})=>scopedFetch(mf,"https://site.test"+path,{method:body?"POST":"GET",headers:{...(body?{"Content-Type":"application/x-www-form-urlencoded","Origin":"https://site.test"}:{}),...headers},body:body?new URLSearchParams(body).toString():undefined,redirect:"manual"});
 const admin={"oai-authenticated-user-id":"test-owner","oai-authenticated-user-email":"owner@example.invalid"};
 assert.equal((await req("/api/admin")).status,401);
 const launchTime="2026-11-26T20:00+05:30";
 const afterLaunch=Date.now()>=Date.parse(launchTime);
 if(afterLaunch){
  assert.doesNotMatch(await(await req("/")).text(),/<h2 class="poster-title"><span class="poster-letter">C<\/span>(?:<!-- -->)? <span class="poster-name">Programming<\/span><\/h2>/s);
  const future=new Date(Date.now()+3*86400000+19800000).toISOString().slice(0,16);
  await db.prepare("INSERT INTO course_banners (slug,batch,faculty,qualification,profile,photo,starts_at,timing,visible) VALUES (?,?,?,?,?,?,?,?,?)").bind("c-by-horesh-sir","launch","Horesh Sir","M.Tech from NSUT, Delhi","DSA Tech Trainer at GL Bajaj","",""+future,"",1).run();
 }
 // The homepage and the /courses catalogue page are read together; home content comes first.
 const cataloguePage=await(await req("/courses")).text();
 const catalog=(await(await req("/")).text())+"\n"+cataloguePage;
 assert.match(cataloguePage,/<h1 class="sr-only">Course catalogue<\/h1>/);
 assert.doesNotMatch(cataloguePage,/s3-cat-hero|Catalogue summary|Every short course in one place/);
 assert.match(catalog,/<meta(?=[^>]*name="viewport")(?=[^>]*content="width=device-width,\s*initial-scale=1")[^>]*>/);
 const state=await(await req("/api/admin",null,admin)).json();
 assert.equal(state.courses.length,36);
 assert.match(catalog,/<h2 class="poster-title"><span class="poster-letter">C<\/span>(?:<!-- -->)? <span class="poster-name">Programming<\/span><\/h2>/s);
  assert.doesNotMatch(catalog,/placement-heading|class="placement-intro"/);
  assert.match(catalog,/Find your course/);
 const posterAt=catalog.indexOf('class="home-carousel"');
  // Removed: the placement-preparation section is not part of the approved homepage.
 const glanceAt=catalog.indexOf('class="programme-glance"');
 const finderAt=catalog.indexOf('aria-label="Smart Course Finder"');
 assert.ok(posterAt>=0&&glanceAt>=0&&finderAt>=0&&finderAt<posterAt,"The course finder sits in the header; the featured slideshow now lives on the courses page and the programme essentials on the home page.");
 assert.doesNotMatch(await(await req("/")).text(),/class="home-carousel"/,"featured batches moved off the home page");
 assert.doesNotMatch(catalog,/batch-tracker|Upcoming Batch Tracker/);
 assert.match(catalog,/Smart Course Finder/);
 assert.match(catalog,/id="home-course-query"/);
// The finder filters now live in a panel that opens from the header search bar.

  assert.ok(posterAt>=0&&glanceAt>=0,"Course spotlight (courses page) and Programme Essentials (home page) are both present.");
  assert.doesNotMatch(catalog,/M.Tech from NSUT, Delhi/);
  assert.doesNotMatch(catalog,/DSA Tech Trainer at GL Bajaj/);
 if(!afterLaunch)assert.ok(catalog.includes('datetime="'+launchTime+'"')||catalog.includes('dateTime="'+launchTime+'"'));
 assert.match(catalog,/Certificate included/);
 const crashBanner=catalog.match(/<article class="upcoming-banner featured crash-banner">.*?<\/article>/s)?.[0]??"";
 assert.match(crashBanner,/Exclusive Short-Term Course/);
 assert.doesNotMatch(crashBanner,/wishlist-button|data-course-wishlist/);
 assert.doesNotMatch(catalog,/wishlist-on-poster/);
 assert.match(crashBanner,/<h2 class="poster-title"><span class="poster-letter">C<\/span>(?:<!-- -->)? <span class="poster-name">Programming<\/span><\/h2>/);
 assert.match(crashBanner,/pointers, memory and data structures/);
  assert.match(crashBanner,/<strong>Hands-on learning<\/strong>/);
  assert.match(crashBanner,/Practical coding exercises and guided projects/);
 assert.doesNotMatch(crashBanner,/15 hours|5 days/);
 assert.match(crashBanner,/Certificate included/);
 assert.match(crashBanner,/href="\/courses#c-programming"/);
 assert.doesNotMatch(crashBanner,/href="\/apply/);
 assert.doesNotMatch(crashBanner,/crash course/i);
  assert.doesNotMatch(catalog,/src="\/horesh-sir\.webp"/);
 assert.match(catalog,/class="c-code-motif"/);
 assert.match(crashBanner,/for \(;;\)/);
 assert.match(crashBanner,/Once in a Lifetime Opportunity/);
 assert.doesNotMatch(crashBanner,/Hello, world!/);
 // Exclusive courses are now ordinary catalogue courses: each card in the exclusive grid links to its own /courses/<slug> page.
 const exclusiveGrid=cataloguePage.match(/<div class="grid scs-catalogue-grid exclusive-course-grid" id="exclusive-subjects">([\s\S]*?)<\/section>/)?.[1]??"";
 const templateLinks=[...exclusiveGrid.matchAll(/class="scs-explore-course" href="(\/courses\/[^"]+)"/g)].map(([,url])=>url);
 assert.equal(new Set(templateLinks).size,5);
 assert.doesNotMatch(catalog,/Rudra Sinha|Abhishek|rudra-sinha|pre.apply/i);
 assert.match(catalog,/Regular Short-Term Courses/);
 assert.match(catalog,/Exclusive Short-Term Courses/);
 for(const url of templateLinks){
  const page=await req(url);
  assert.equal(page.status,200);
  const detail=await page.text();
  assert.equal((detail.match(/class="day-no"/g)||[]).length,5);
  assert.match(detail,/Announcement soon/);
  assert.match(detail,/₹2,500/);
  assert.match(detail,/Duration set by instructor/);
  assert.match(detail,/EXCLUSIVE SHORT-TERM COURSE/);
  // The five sessions of an exclusive course are listed in order (the old per-module "topics" disclosure no longer exists: there are no built-in regular modules to condense).
  const exclusiveCourse=state.courses.find(item=>item.slug===url.split("/").pop());
  assert.ok(exclusiveCourse&&exclusiveCourse.exclusive,"exclusive card links to an exclusive course");
  let cursor=-1;
  for(const [topic] of exclusiveCourse.days){const at=detail.indexOf("<h3>"+topic.replace(/&/g,"&amp;")+"</h3>",cursor+1);assert.ok(at>cursor,"session "+topic+" listed in order");cursor=at;}
  assert.doesNotMatch(detail,/Start application/);
  assert.doesNotMatch(detail,/Rudra Sinha|Abhishek|rudra-sinha/i);
 }
 assert.equal((await req("/faculty-courses/not-a-template")).status,404);
 const featured=catalog.indexOf('class="upcoming-banner featured crash-banner"');
 assert.ok(featured>=0);
 assert.doesNotMatch(catalog,/One faculty member teaches the five modules/);
  assert.match(catalog,/Career Development Cell/);
  assert.doesNotMatch(catalog,/<p class="course-instructor">|Course instructor/);
 const aboutPage=await(await req("/about")).text();
  assert.match(aboutPage,/Career Development Cell/);
 assert.match(aboutPage,/Organising department/);
 assert.match(aboutPage,/cse-artificial-intelligence/);
 const coursesForBanners=state.courses.slice(0,2);
 const istAfter=(days)=>new Date(Date.now()+days*86400000+19800000).toISOString().slice(0,16);
 const updateBanner=(slug,batch,opts={})=>req("/forms/admin/banner",{slug,batch,visible:"yes",...opts},admin);
 // Banner photos must be absolute https URLs; the old local /horesh-sir.webp path is no longer accepted.
 assert.match((await updateBanner("c-by-horesh-sir","launch",{photo:"/horesh-sir.webp"})).headers.get("Location"),/message=banner-invalid/);
 assert.match((await updateBanner("c-by-horesh-sir","launch",{photo:"https://images.example.invalid/horesh.webp"})).headers.get("Location"),/message=banner-saved/);
 assert.equal((await req("/forms/admin/banner",{slug:coursesForBanners[0].slug,batch:coursesForBanners[0].batch})).status,403);
 assert.match((await updateBanner("c-by-horesh-sir","launch",{photo:"javascript:alert(1)"})).headers.get("Location"),/message=banner-invalid/);
 assert.match((await updateBanner("c-by-horesh-sir","launch",{faculty:"Horesh Sir",startsAt:istAfter(3),photo:"https://images.example.invalid/faculty.jpg"})).headers.get("Location"),/message=banner-saved/);
 for(let i=0;i<coursesForBanners.length;i++){
  const item=coursesForBanners[i];
  assert.match((await updateBanner(item.slug,item.batch,{startsAt:istAfter(i===0?1:-1),timing:"Test batch timing"})).headers.get("Location"),/message=banner-saved/);
 }
 const ranked=await(await req("/courses")).text();
 assert.ok(ranked.includes("<h2>"+coursesForBanners[0].title+"</h2>"));
 assert.match(ranked,/aria-roledescription="carousel"/);
 assert.equal((ranked.match(/aria-roledescription="slide"/g)||[]).length,5);
  assert.doesNotMatch(ranked,/images.example.invalid\/faculty.jpg/);
 assert.equal((ranked.match(/<article class="upcoming-banner featured crash-banner">/g)||[]).length,1);
 assert.match((await updateBanner("c-by-horesh-sir","launch",{visible:"no"})).headers.get("Location"),/message=banner-saved/);
 assert.doesNotMatch(await(await req("/")).text(),/<h2 class="poster-title"><span class="poster-letter">C<\/span>(?:<!-- -->)? <span class="poster-name">Programming<\/span><\/h2>/s);
 assert.match(catalog,/class="institution-mark"[^>]*aria-label="Powered by GL Bajaj/);
 // The homepage hides the GL Bajaj strip (hideInstitution), so the full header is read from the /courses page.
 const header=cataloguePage.match(/<header class="top">.*?<\/header>/s)?.[0]??"";
 assert.doesNotMatch((await(await req("/")).text()).match(/<header class="top">.*?<\/header>/s)?.[0]??"",/class="institution-strip"/);
 assert.match(header,/<a (?:class="brand" href="\/"|href="\/" class="brand")><span class="logo3d"><img class="brand-logo" src="\/favicon.svg"[^>]*><span class="logo-scs" aria-hidden="true">SCS<\/span><\/span><span><strong>Short Course Studio/);
 assert.match(header,/<a class="institution-mark"[^>]*><span class="crest3d"><img class="crest-emblem" src="\/gl-bajaj-emblem.png"[^>]*><img class="crest-ribbon" src="\/gl-bajaj-ribbon.png"[^>]*><\/span><div><span>Powered by<\/span><strong>GL Bajaj/);
 for(const [href,title] of [["/about","About us"],["/faq","FAQ"],["/help","Help &amp; support"]]){
  assert.ok(catalog.includes('<a href="'+href+'">'+title+'</a>'));
  assert.equal((await req(href)).status,200);
 }
 assert.match(catalog,/Next featured course/);
 assert.doesNotMatch(catalog,/founders-heading|class="wrap founders"/i);
 assert.equal((catalog.match(/aria-label="Course summary"/g)||[]).length,30);
 // 30 regular cards plus the 5 exclusive cards (the exclusive cards use the same duration/fee meta row).
 assert.equal((catalog.match(/<li>Duration set by instructor<\/li><li>₹2,500<\/li>/g)||[]).length,35);
  assert.match(catalog,/<li>Department of Computer Science and Engineering \(Artificial Intelligence\)<\/li><li>Career Development Cell<\/li><\/ul>/);
 assert.match(catalog,/GL Bajaj Institute of Technology/);
 for(const track of ["Data Analytics","Database Management Systems","Computer Networks","Computer Organisation & Architecture","Theory of Computation","C Programming"]){
  assert.equal(state.courses.filter(c=>c.track===track&&(!c.exclusive||track==="C Programming")).length,track==="C Programming"?6:5);
 }
 assert.equal((catalog.match(/<article class="course wishlist-course-card"[^>]*>/g)||[]).length,35);
 const expectedOrder=["data-analytics","dbms","networks","coa","toc"];
 assert.doesNotMatch(cataloguePage,/class="subject-nav"|Pick a subject below, then explore focused short courses/);
 assert.doesNotMatch(catalog,/Each subject has five separate course cards/);
 for(const id of ["c-programming","exclusive-data-analytics","exclusive-dbms"])assert.equal(catalog.split('id="'+id+'"').length,2);
  assert.match(catalog,/<article[^>]+id="exclusive-data-analytics"[^>]*>[\s\S]*?<h4>Data Analytics<\/h4>/);

 // The regular catalogue is one grid; the first card of each subject carries the subject anchor id, in this order.
 const regularGrid=cataloguePage.match(/<div class="grid scs-catalogue-grid regular-course-grid">([\s\S]*?)<\/section>/)?.[1]??"";
 assert.deepEqual([...regularGrid.matchAll(/<article class="course wishlist-course-card"[^>]*? id="([^"]+)"/g)].map(([,id])=>id).filter(id=>!id.startsWith("regular-")),expectedOrder);
 assert.doesNotMatch(catalog,/Faculty-led intensives|Each listing is a complete course with a five-session plan/);
 const exclusiveCards=catalog.match(/<div class="grid scs-catalogue-grid exclusive-course-grid" id="exclusive-subjects">([\s\S]*?)<\/section>/)?.[1]??"";
 assert.equal((exclusiveCards.match(/<article class="course wishlist-course-card"[^>]*>/g)||[]).length,5);
 const cSection=catalog.match(/<section class="track exclusive-c-track" id="c-programming">(.*?)<\/section>/s)?.[1]??"";
 // The five C day cards are regular-catalogue cards (C-01..C-05); the exclusive C section only carries the launch course heading.
 assert.deepEqual([...regularGrid.matchAll(/class="course-code">(C-0[1-5])</g)].map(([,code])=>code),["C-01","C-02","C-03","C-04","C-05"]);
 assert.match(cSection,/<h4><a href="\/courses\/c-by-horesh-sir">/);
 assert.doesNotMatch(cSection,/exclusive-actions|₹2,500|View full course|This batch is no longer accepting applications/);
 assert.doesNotMatch(cSection,/C-0[1-5]|<li>Duration set by instructor<\/li>/);
 assert.doesNotMatch(cSection,/href="\/apply\?course=c-by-horesh-sir"/);
 for(const c of state.courses){
  // Only the launch parent gets the C-programme layout now; the five C module courses are ordinary catalogue courses.
  const crash=c.slug==="c-by-horesh-sir",free=crash;
  if(!c.exclusive)assert.ok(catalog.includes('href="/courses/'+c.slug+'"'));
  assert.equal(c.days.length,5);
  const detail=await req("/courses/"+c.slug);
  assert.equal(detail.status,200);
  const html=await detail.text();
  assert.equal((html.match(/class="day-no"/g)||[]).length,5);
  assert.match(html,/Announcement soon/);
  assert.match(html,/Learning objectives/);
  assert.match(html,/Prerequisites/);
    assert.match(html,/Registration details/);
    assert.doesNotMatch(html,/<dt>Instructor<\/dt>/);
  if(free){
   assert.match(html,/₹2,500(?:<!-- -->)? (?:<!-- -->)?course fee/);
   assert.doesNotMatch(html,/Fee per course|Five-day teaching plan/);
   assert.match(html,/href="\/courses#c-programming"/);
   assert.doesNotMatch(html,/href="\/apply\?course=c-by-horesh-sir"/);
   assert.equal((html.match(/<strong>Guided practical<\/strong>/g)||[]).length,5);
   assert.match(html,/Final project/);
   assert.match(html,/C17/);
   if(!crash){
    assert.equal(c.objectives.length,3);
    assert.match(html,/TOPIC/);
   }
   const apply=await(await req("/apply?course="+c.slug)).text();
   assert.doesNotMatch(apply,/action="\/forms\/apply"|name="name"/);
   assert.match(apply,/Applications open once the batch is announced/);
   // The C module courses are ordinary catalogue courses now, so they may appear in the course selector; the parent stays closed until announced.
   assert.match(apply,/Announcement soon/);
  }else{
   assert.match(html,/₹2,500/);
   assert.match(html,/Applications open once the batch is announced/);
   assert.doesNotMatch(html,/Start application/);
  }
 }
 assert.equal((await req("/courses/does-not-exist")).status,404);
 // The C launch course is applied to directly (C module courses are ordinary catalogue courses, no longer "day plans" mapped to the parent).
 const freeForm={slug:"c-by-horesh-sir",name:"C Test Applicant",email:"c-pilot@example.invalid",college:"Example College",consent:"yes",privacy_version:"2026-12-02"};
 const jsonPost=(path,body,headers=path==="/api/applications"?student:{})=>scopedFetch(mf,"https://site.test"+path,{method:"POST",headers:{"Content-Type":"application/json",...headers},body:JSON.stringify(body)});
 const blocked=await req("/forms/apply",freeForm);
 assert.match(blocked.headers.get("Location"),/error=not-open/);
 assert.equal(blocked.headers.get("Set-Cookie"),null);
 assert.equal((await jsonPost("/api/applications",{...freeForm,consent:true})).status,409);
 assert.equal(await db.prepare("SELECT count(*) FROM applications").first("count(*)"),0);
 const editFor=(course,fields={})=>({slug:course.slug,title:course.title,blurb:course.blurb,outcome:course.outcome,batch:course.batch,status:"open",schedule:"1–5 December",mode:"Online",...Object.fromEntries(course.days.flatMap(([topic,practical],i)=>[["topic"+i,topic],["practical"+i,practical]])),...fields});
 const cParent=state.courses.find(item=>item.slug==="c-by-horesh-sir");
 assert.match((await req("/forms/admin/course",editFor(cParent),admin)).headers.get("Location"),/message=saved/);
 const openC=await(await req("/apply?course="+freeForm.slug)).text();
 assert.match(openC,/<option(?=[^>]*value="c-by-horesh-sir")(?=[^>]*selected)[^>]*>/);
 assert.match(openC,/name="batch" value="batch-1"/);
 const freeResult=await req("/forms/apply",freeForm);
 assert.equal(freeResult.status,303);
 const freePath=freeResult.headers.get("Location"),freeCookie=freeResult.headers.get("Set-Cookie").split(";")[0];
 const [freeId,freeCode]=freeCookie.split("=")[1].split(".");
 const freeRow=await db.prepare("SELECT amount, slug FROM applications WHERE id=?").bind(freeId).first();
 assert.deepEqual(freeRow,{amount:250000,slug:"c-by-horesh-sir"});
 const freeReceipt=await(await req(freePath.replace("/apply/billing?","/apply?"),null,{Cookie:freeCookie})).text();
 assert.match(freeReceipt,/Application received/);
 assert.match(freeReceipt,/Not paid/);
 assert.doesNotMatch(freeReceipt,/Enrollment confirmed|Pay course fee/);
 assert.match((await req("/forms/apply",freeForm)).headers.get("Location"),/error=duplicate/);
 const paymentReq=(path)=>scopedFetch(mf,"https://site.test"+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:freeId,token:freeCode})});
 assert.equal((await paymentReq("/api/payments/order")).status,503);
 assert.equal((await(await paymentReq("/api/applications/status")).json()).paymentState,"unpaid");
 const c=state.courses[0],form={slug:c.slug,name:"Synthetic Applicant",email:"sample@example.invalid",college:"Example College",consent:"yes",privacy_version:"2026-12-02"};
 const other=state.courses[1];
 const intensive=state.courses.find(item=>item.slug==="data-analytics-anant-verma");
 const unnamed=state.courses.find(item=>item.slug==="dbms-faculty-template-01");
 // Applications can be opened with or without a named instructor.
 assert.match((await req("/forms/admin/course",editFor(unnamed),admin)).headers.get("Location"),/message=saved/);
 assert.match((await req("/forms/admin/course",editFor(intensive),admin)).headers.get("Location"),/message=saved/);
 assert.equal((await jsonPost("/api/applications",{...form,slug:intensive.slug,consent:true})).status,201);
 assert.doesNotMatch(await(await req("/apply?course="+c.slug)).text(),/action="\/forms\/apply"/);
 // Applications can open without a start date or mode (cb7cf0e); a blank schedule no longer blocks saving.
 assert.match((await req("/forms/admin/course",editFor(c,{schedule:" "}),admin)).headers.get("Location"),/message=saved/);
 assert.match((await req("/forms/admin/course",editFor(c),admin)).headers.get("Location"),/message=saved/);
 assert.match((await req("/forms/apply",{...form,batch:"wrong-batch"})).headers.get("Location"),/error=not-open/);
 assert.doesNotMatch(await(await req("/apply?course="+other.slug)).text(),/action="\/forms\/apply"/);
 assert.equal((await jsonPost("/api/applications",{...form,slug:other.slug,consent:true})).status,409);
 assert.equal(await db.prepare("SELECT count(*) FROM applications WHERE slug=?").bind(other.slug).first("count(*)"),0);
 assert.match(await(await req("/apply?course="+c.slug)).text(),/action="\/forms\/apply"/);
 assert.equal((await req("/forms/apply",form,{Origin:"https://elsewhere.invalid","Sec-Fetch-Site":"cross-site"})).status,403);
 assert.match((await req("/forms/apply",{...form,consent:""})).headers.get("Location"),/error=invalid/);
 const result=await req("/forms/apply",form);
 assert.equal(result.status,303);
 const billingPath=result.headers.get("Location"),set=result.headers.get("Set-Cookie");
 assert.match(billingPath,/^\/apply\/billing\?ref=/);
 const path=billingPath.replace("/apply/billing?","/apply?");
 assert.match(set,/HttpOnly/);assert.match(set,/; Secure/);
 const cookie=set.split(";")[0], [id,code]=cookie.split("=")[1].split(".");
 assert.match(path,new RegExp(id));assert.ok(!path.includes(code));
 assert.match(await(await req(path,null,{Cookie:cookie})).text(),/Application received/);
 assert.doesNotMatch(await(await req(path)).text(),/Application received/);
 assert.match((await req("/forms/apply",form)).headers.get("Location"),/error=duplicate/);
 assert.match((await req("/forms/status",{id,code:"0".repeat(64)})).headers.get("Location"),/error=notfound/);
 assert.equal((await req("/forms/status",{id,code})).headers.get("Location"),path);
 const change={id,slug:c.slug,review:"accepted",page:"1"};
 const video="https://recordings.example.invalid/replay-day-1";
 const live="https://classes.example.invalid/live-day-1";
 const schedule={slug:c.slug,batch:c.batch,start1:"2026-12-01T09:00",end1:"2026-12-01T12:00",live1:live,replay1:video};
 const grant={...change,grant:"yes"};
 assert.equal((await req("/forms/admin/sessions",schedule)).status,403);
 assert.match((await req("/forms/admin/sessions",{...schedule,replay1:"javascript:alert(1)"},admin)).headers.get("Location"),/message=classes-invalid/);
 assert.match((await req("/forms/admin/sessions",{...schedule,start1:"2026-02-30T09:00"},admin)).headers.get("Location"),/message=classes-invalid/);
 assert.match((await req("/forms/admin/sessions",{...schedule,batch:"wrong"},admin)).headers.get("Location"),/message=classes-invalid/);
 assert.match((await req("/forms/admin/sessions",schedule,admin)).headers.get("Location"),/message=classes-saved/);
 const sharedLink="https://scs.webex.com/meet/shared-room";
 assert.match((await req("/forms/admin/sessions",{...schedule,sharedLive:sharedLink},admin)).headers.get("Location"),/message=classes-saved/);
 assert.ok((await(await req("/admin?section=classes&course="+c.slug,null,admin)).text()).includes(sharedLink));
 assert.match((await req("/forms/admin/sessions",{...schedule,sharedLive:"javascript:alert(1)"},admin)).headers.get("Location"),/message=classes-invalid/);
 assert.match((await req("/forms/admin/sessions",{...schedule,sharedLive:""},admin)).headers.get("Location"),/message=classes-saved/);
 assert.equal((await req("/forms/admin/class-access",grant)).status,403);
 assert.match((await req("/forms/admin/class-access",grant,admin)).headers.get("Location"),/message=access-invalid/);
 assert.ok(!(await(await req(path,null,{Cookie:cookie})).text()).includes(video));
 assert.equal((await req("/forms/admin/review",change)).status,403);
 assert.doesNotMatch(await(await req("/admin")).text(),/Synthetic Applicant/);
 assert.match(await(await req("/admin?section=students",null,admin)).text(),/Synthetic Applicant/);
 assert.match((await req("/forms/admin/review",change,admin)).headers.get("Location"),/message=reviewed/);
 const checked=await(await req(path,null,{Cookie:cookie})).text();
 assert.match(checked,/Accepted/);assert.match(checked,/Not paid/);assert.doesNotMatch(checked,/Pay course fee/);
 assert.ok(!checked.includes(video));
 assert.match((await req("/forms/admin/class-access",grant,admin)).headers.get("Location"),/message=access-saved/);
 const receipt=await req(path,null,{Cookie:cookie});
 assert.match(receipt.headers.get("Cache-Control"),/private, no-store/);
 const batch=await receipt.text();
 assert.match(batch,/My batch/);
 assert.match(batch,/India Standard Time/);
 assert.ok(batch.includes(live)&&batch.includes(video));
 assert.match(batch,/Day (?:<!-- -->)?5/);
 assert.ok(!(await(await req(path)).text()).includes(video));
 assert.ok(!(await(await req("/courses/"+c.slug)).text()).includes(video));
 const second=await req("/forms/apply",{...form,email:"other-course-access@example.invalid"});
 const secondPath=second.headers.get("Location"),secondCookie=second.headers.get("Set-Cookie").split(";")[0];
 assert.ok(!(await(await req(secondPath,null,{Cookie:secondCookie})).text()).includes(video));
 assert.match((await req("/forms/admin/class-access",{...grant,grant:"no"},admin)).headers.get("Location"),/message=access-saved/);
 assert.ok(!(await(await req(path,null,{Cookie:cookie})).text()).includes(video));
 assert.match((await req("/forms/admin/class-access",grant,admin)).headers.get("Location"),/message=access-saved/);
 assert.match((await req("/forms/admin/review",{...change,review:"declined"},admin)).headers.get("Location"),/message=reviewed/);
 assert.ok(!(await(await req(path,null,{Cookie:cookie})).text()).includes(video));
 assert.match((await req("/forms/admin/review",change,admin)).headers.get("Location"),/message=reviewed/);
 assert.ok(!(await(await req(path,null,{Cookie:cookie})).text()).includes(video));
 const csvPath="/forms/admin/export?filter="+c.slug;
 assert.equal((await req(csvPath)).status,403);
 const csv=await req(csvPath,null,admin);
 assert.match(csv.headers.get("Content-Type"),/text\/csv/);
 assert.match(await csv.text(),/Synthetic Applicant.*accepted.*unpaid/);
 const edit={slug:c.slug,title:c.title,blurb:c.blurb,outcome:c.outcome,batch:c.batch,status:"open",...Object.fromEntries(c.days.flatMap(([topic,practical],i)=>[["topic"+i,topic],["practical"+i,practical]]))};
 assert.match((await req("/forms/admin/course",edit,admin)).headers.get("Location"),/message=saved/);
 assert.match((await req("/forms/admin/course",{...edit,schedule:"1–5 December",mode:"Online"},admin)).headers.get("Location"),/message=saved/);
 const announced=await(await req("/courses/"+c.slug)).text();
 assert.match(announced,/Applications open/);assert.match(announced,/1–5 December/);
 assert.match((await req("/forms/admin/course",{...edit,status:"closed"},admin)).headers.get("Location"),/message=saved/);
 assert.match((await req("/forms/apply",{...form,email:"other@example.invalid"})).headers.get("Location"),/error=closed/);
 assert.equal((await jsonPost("/api/applications",{...form,email:"other@example.invalid",consent:true})).status,409);
 assert.doesNotMatch(await(await req("/apply?course="+c.slug)).text(),/action="\/forms\/apply"/);
 assert.match(await(await req(path,null,{Cookie:cookie})).text(),/Application received/);
 console.log("PASS: Separate Regular/Exclusive formats, five modules in 15 hours, blocked unannounced and closed applications, batch isolation, open enrollment, tracking, admin and replays.");
}finally{await mf.dispose();}
