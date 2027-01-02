// Wording rule: the word "Faculty" is never shown to people. Public and portal screens say "Instructor".
// URLs, route paths (/faculty...), roles and other stored values keep their old names, so those must still work.
import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";

const O="https://site.test";
const owner={"oai-authenticated-user-id":"admin","oai-authenticated-user-email":"admin@example.invalid"};
const teacher={"oai-authenticated-user-id":"teach-1","oai-authenticated-user-email":"teacher@example.invalid"};
const WORD=/\b(?:faculty|faculties)\b/i;
const entities={"&amp;":"&","&lt;":"<","&gt;":">","&quot;":"\"","&#x27;":"'","&#39;":"'","&apos;":"'","&nbsp;":" "};
const decode=s=>s.replace(/&(?:amp|lt|gt|quot|apos|nbsp|#x27|#39);/g,m=>entities[m]);

// Everything a person can read or hear: text nodes, <title>, meta text, aria-label, title, placeholder, alt.
// Left out on purpose: script/style/JSON payloads, href/action/value/name/id/class attributes.
export function visibleText(html){
  const parts=[];
  const body=html.replace(/<!--[\s\S]*?-->/g,"").replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi,"");
  for(const m of body.matchAll(/\s(?:aria-label|aria-description|aria-placeholder|title|placeholder|alt)="([^"]*)"/gi))parts.push(m[1]);
  for(const m of body.matchAll(/<meta\b[^>]*>/gi)){
    const tag=m[0];
    if(/\b(?:name|property)="(?:description|keywords|og:[a-z:_]+|twitter:[a-z:_]+)"/i.test(tag)){const c=/\bcontent="([^"]*)"/i.exec(tag);if(c)parts.push(c[1]);}
  }
  parts.push(body.replace(/<[^>]*>/g," "));
  // a URL or route path written out as text (for example "https://site/faculty?view=teaching") is not wording, and neither is a course slug that carries a number (fixture ids)
  return decode(parts.join("\n")).replace(/https?:\/\/\S+/gi," ").replace(/\b[a-z0-9-]*faculty[a-z0-9-]*\d[a-z0-9-]*\b/g," ").replace(/(^|[\s"'(])\/faculty[\w\-/?=&.#%]*/gi,"$1 ");
}

test("visibleText ignores URLs, classes, values and script payloads but reads visible text", () => {
  const html=`<html><head><title>Teach here</title><meta name="description" content="About faculty"><script>{"role":"faculty"}</script></head><body class="faculty-shell"><a href="/faculty/login" aria-label="Instructor login">Go</a><p>Open https://site.test/faculty?view=teaching or /faculty/live now</p><select><option value="faculty">Instructor</option></select><input placeholder="Faculty name"></body></html>`;
  const t=visibleText(html);
  assert.match(t,/Teach here/);assert.match(t,/Instructor login/);
  assert.match(t,/About faculty/);assert.match(t,/Faculty name/);
  assert.equal(t.match(new RegExp(WORD,"gi")).length,2,"only the meta text and the placeholder count");
  assert.doesNotMatch(visibleText(html.replace("About faculty","About").replace("Faculty name","Name")),WORD);
});

test("no visible 'Faculty' on public, admin and portal screens; /faculty routes still respond", async (t) => {
  const root="dist/server";
  const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
  const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid",SITE_URL:O}});
  try{
    const db=await mf.getD1Database("DB");
    for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
    await seedFixtureCourses(db);
    const now=new Date().toISOString(),slug="python-for-data-analytics";
    await db.prepare("INSERT INTO faculty_profiles (id,name,email,department,designation,bio,active,created_at) VALUES (?,?,?,?,?,?,?,?)").bind("fac-t1","Dr Teacher","teacher@example.invalid","CSE","Professor","Teaches.",1,now).run();
    await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,?,'open','','online') ON CONFLICT(slug) DO UPDATE SET batch=excluded.batch,status='open'").bind(slug,"batch-1").run();
    await db.prepare("INSERT INTO faculty_assignments (slug,batch,faculty_id,earned,paid) VALUES (?,?,?,?,?)").bind(slug,"batch-1","fac-t1",0,0).run();
    const get=(path,h={})=>scopedFetch(mf,O+path,{headers:h,redirect:"manual"});

    const pages=[
      // public
      ["/"],["/courses"],["/courses/"+slug],["/programs/step"],["/help"],["/faq"],["/terms"],["/privacy"],["/contact"],["/host"],["/experts/register"],["/about"],
      ["/login"],["/forgot-password"],["/session-expired"],["/application-status"],["/fee-policy"],["/guidelines/students"],
      // admin
      ["/admin",owner],["/admin?section=students",owner],["/admin?section=courses&view=admissions&course="+slug,owner],["/admin?section=courses&view=batch&course="+slug,owner],
      ["/admin?section=courses&view=syllabus&course="+slug,owner],["/admin?section=classes&view=schedule&course="+slug,owner],
      ["/admin?section=faculty&view=directory",owner],["/admin?section=faculty&view=proposals&course="+slug,owner],["/admin?section=faculty&view=assignments&course="+slug,owner],["/admin?section=faculty&view=payouts",owner],
      ["/admin?section=staff",owner],["/admin?section=finance",owner],["/admin?section=permissions",owner],["/admin?section=permissions&permissionAssign=faculty",owner],
      ["/admin?section=website&view=messages",owner],["/admin?section=reports&view=summary",owner],["/admin?section=reports&view=audit",owner],
      ["/admin/add-course",owner],["/admin/batches?course="+slug,owner],["/admin/programmes",owner],["/admin/message-previews",owner],["/admin/message-previews?role=faculty",owner],
      ["/admin/experts",owner],["/admin/engagements",owner],["/admin/conduct-reports",owner],["/admin/conduct-cases",owner],["/admin/programme-reports",owner],["/admin/batches/room?course="+slug+"&batch=batch-1",owner],
      // staff and student
      ["/staff",owner],["/staff/proctoring",owner],["/staff/today",owner],["/student",owner],["/student/feedback",owner],["/profile",owner],
    ];
    let checked=0;const unread=[];
    for(const [path,h] of pages){
      const r=await get(path,h||{});
      assert.ok(r.status<500,`${path} answered ${r.status}`);
      if(r.status!==200){unread.push(path+" "+r.status);continue;} // redirects, flag-gated 404s and sign-in walls have no page body to read
      const text=visibleText(await r.text());
      const hit=WORD.exec(text);
      assert.ok(!hit,`${path} still shows "${hit&&text.slice(Math.max(0,hit.index-50),hit.index+60).replace(/\s+/g," ")}"`);
      checked++;
    }
    // Second pass: pages that only exist while their feature flag is on.
    const flags=["conduct_reports","backup_class_link","test_preview","office_hours","final_result_link","support_templates","support_threads","staff_today","faculty_invites","faculty_agreement","proctoring_review","marks_dispute","student_feedback","forgot_password","conduct_cases","admin_oversight","batch_postpone_cancel","bulk_messages","mail_center","staff_handover","student_data_requests","reports_insights","payout_tds_statements","certificate_lifecycle","makeup_extension"];
    await db.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(Object.fromEntries(flags.map(k=>[k,true]))),now).run();
    const gated=[["/forgot-password?role=faculty"],["/forgot-password?role=admin"],["/admin/conduct-reports",owner],["/admin/conduct-cases",owner],["/admin/oversight",owner],["/admin/batch-ops",owner],["/admin/mail",owner],["/admin/data-requests",owner],["/admin/support-threads",owner],["/admin?section=reports&view=launch",owner],["/staff/proctoring",owner],["/staff/today",owner],["/staff/handover",owner],["/staff/mail",owner],["/student/feedback",owner],["/student/notifications",owner]];
    const gatedUnread=[];
    for(const [path,h] of gated){
      const r=await get(path,h||{});
      assert.ok(r.status<500,`${path} answered ${r.status}`);
      if(r.status!==200){gatedUnread.push(path+" "+r.status);continue;}
      const text=visibleText(await r.text());
      const hit=WORD.exec(text);
      assert.ok(!hit,`${path} still shows "${hit&&text.slice(Math.max(0,hit.index-50),hit.index+60).replace(/\s+/g," ")}"`);
      checked++;
    }
    t.diagnostic("flag pages not readable: "+(gatedUnread.join(", ")||"none"));
    t.diagnostic("read "+checked+" pages; not readable (redirect, gated or sign-in wall): "+(unread.join(", ")||"none"));
    assert.ok(checked>=25,`only ${checked} pages could be read`);

    // The renamed word never changes a route: /faculty paths answer as before and are still linked.
    let r=await get("/faculty/login");assert.equal(r.status,200);
    r=await get("/faculty",teacher);assert.equal(r.status,200);
    assert.equal((await get("/faculty/does-not-exist",teacher)).status,404);
    const contact=await (await get("/contact")).text();
    assert.match(contact,/href="\/faculty(?:\/login)?"/,"the instructor portal link still points to /faculty");
    assert.match(visibleText(contact),/Instructor Portal/);
    // Stored roles and form values keep their names; only labels change.
    const perms=await (await get("/admin?section=permissions",owner)).text();
    assert.match(perms,/<option value="faculty">Instructor<\/option>/);
    assert.match(visibleText(perms),/Instructor Portal/);
  }finally{await mf.dispose();}
});
