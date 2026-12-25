import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";

const origin="https://site.test",root="dist/server";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")].map(f=>({type:"ESModule",path:root+"/"+f}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid"}});
const admin={"oai-authenticated-user-id":"admin","oai-authenticated-user-email":"admin@example.invalid"};
const student={"oai-authenticated-user-id":"student","oai-authenticated-user-email":"test@example.invalid","scs-active-portal":"student"};
const req=(path,headers,data)=>scopedFetch(mf,origin+path,{method:data?"POST":"GET",redirect:"manual",headers:{...headers,...(data?{"Content-Type":"application/x-www-form-urlencoded",Origin:origin}:{})},body:data?new URLSearchParams(data).toString():undefined});
const slug="c-by-horesh-sir",batch="batch-1",id="SCS-00000000000000000001";
const good="Q: One?\nA) a\nB) b\nAnswer: A\n\nQ: Two?\nA) a\nB) b\nAnswer: A\n\nQ: Three?\nA) a\nB) b\nAnswer: A\n\nQ: Four?\nA) a\nB) b\nAnswer: A";
const api=(path,body,headers=student)=>scopedFetch(mf,origin+"/student/assessment/"+path,{method:"POST",headers:{...headers,"Content-Type":"application/json",Origin:origin},body:JSON.stringify({course:id,...body})});
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};
try{
 const d=await mf.getD1Database("DB");
 for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await d.prepare(s.trim()).run();
 await seedFixtureCourses(d);
 const flags=v=>d.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,'x') ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(v)).run();
 await d.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,payment_state,class_access,student_user_id,review_state) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(id,"hash",slug,batch,"Learner","test@example.invalid","College","2026-11-29T10:00:00.000Z",250000,"paid",1,"student","accepted").run();
 await d.prepare("INSERT OR REPLACE INTO class_sessions(slug,batch,day,starts_at,ends_at,live_url,replay_url) VALUES(?,?,1,'2026-11-26T20:00','2026-11-26T21:00','','')").bind(slug,batch).run();
 await d.prepare("INSERT OR REPLACE INTO faculty_progress(slug,batch,day,completed_at) VALUES(?,?,1,?)").bind(slug,batch,"2026-11-26").run().catch(()=>{});
 await d.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,?,'open','Starts 26 November 2026 at 8:00 PM IST','Online') ON CONFLICT(slug) DO NOTHING").bind(slug,batch).run();
 const save=(extra={})=>req("/forms/admin/control/assessment",admin,{slug,batch,day:"1",title:"Day 1",questions:good,pass:"50",...extra});

 // Flags OFF: no new fields or panels, penalty is never stored, scoring is unchanged.
 ok((await save({penalty:"1"})).status===303,"save ok");
 ok(!(await (await req("/admin?section=classes&view=resources&course="+slug,admin)).text()).includes("Negative marking"),"no penalty field while OFF");
 ok(!(await (await req("/student/assessment?course="+id+"&day=1",student)).text()).includes("What happens next"),"no panel while OFF");
 ok((await d.prepare("SELECT COUNT(*) AS n FROM assessment_marking").first()).n===0,"nothing stored while OFF");
 await api("start",{day:1});
 await api("submit",{day:1,answers:[0,0,1,1]});
 let row=await d.prepare("SELECT correct,total,score_percent FROM assessment_attempts WHERE application_id=? AND day=1").bind(id).first();
 ok(row.correct===2&&row.score_percent===50,"plain scoring unchanged when OFF");
 await d.prepare("DELETE FROM assessment_attempts WHERE application_id=?").bind(id).run();

 // Flags ON.
 await flags({test_next_steps:true,negative_marking:true});
 ok((await save({penalty:"7"})).status===303,"bad penalty ignored");
 ok((await d.prepare("SELECT COUNT(*) AS n FROM assessment_marking").first()).n===0,"invalid penalty not stored");
 ok((await save({penalty:"0.5"})).status===303,"save with penalty");
 ok((await d.prepare("SELECT penalty FROM assessment_marking WHERE day=1").first()).penalty===0.5,"penalty stored");
 ok((await (await req("/admin?section=classes&view=resources&course="+slug,admin)).text()).includes("Negative marking"),"admin field shown when ON");
 const before=await (await req("/student/assessment?course="+id+"&day=1",student)).text();
 ok(before.includes("About attempts")&&before.includes("one attempt"),"attempt rules shown");
 await api("start",{day:1});
 // 2 right, 1 wrong, 1 blank -> (2 - 0.5) / 4 = 37.5% -> 38
 await api("submit",{day:1,answers:[0,0,1,-1]});
 row=await d.prepare("SELECT correct,total,score_percent FROM assessment_attempts WHERE application_id=? AND day=1").bind(id).first();
 ok(row.correct===2&&row.total===4&&row.score_percent===38,"negative marking applied, blank costs nothing: "+JSON.stringify(row));
 const after=await (await req("/student/assessment?course="+id+"&day=1",student)).text();
 ok(after.includes("What happens next")&&after.includes("Negative marking applied"),"fail next steps and penalty note");
 // Wrong role: a student cannot save a test.
 ok((await req("/forms/admin/control/assessment",student,{slug,batch,day:"1",title:"x",questions:good,pass:"50",penalty:"1"})).status!==303||(await d.prepare("SELECT penalty FROM assessment_marking WHERE day=1").first()).penalty===0.5,"student cannot change penalty");
 console.log("scenarios-student: "+n+" checks passed");
}finally{await mf.dispose();}
