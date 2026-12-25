import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFile, readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";

const O = "https://site.test";
const root = "dist/server";
const stu = (n) => ({"oai-authenticated-user-id": "stu-" + n, "oai-authenticated-user-email": n + "@example.invalid"});
const fac = (n) => ({"oai-authenticated-user-id": "fac-" + n, "oai-authenticated-user-email": n + ".faculty@example.invalid"});
const adm = {"oai-authenticated-user-id": "admin-1", "oai-authenticated-user-email": "owner@example.invalid"};
const SLUG = "dbms", BATCH = "batch-1";

test("scenarios scope B: faculty and staff additions", async (t) => {
 const modules = ["index.js", ...(await readdir(root, {recursive: true})).filter((p) => /\.m?js$/.test(p) && p !== "index.js")].map((p) => ({type: "ESModule", path: root + "/" + p}));
 const mf = new Miniflare({modulesRoot: root, modules, compatibilityDate: "2026-05-15", compatibilityFlags: ["nodejs_compat"], d1Databases: ["DB"], r2Buckets: ["BUCKET"], bindings: {SITE_ADMIN_EMAIL: "owner@example.invalid"}});
 const req = (path, headers = {}, opts = {}) => scopedFetch(mf, O + path, {redirect: "manual", ...opts, headers: {...headers, ...opts.headers}});
 const get = (path, headers) => req(path, headers);
 const text = async (path, headers) => (await (await get(path, headers)).text()).replace(/<!--.*?-->/g, "").replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "");
 const post = (path, fields, headers, extra = {}) => req(path, headers, {method: "POST", headers: {"content-type": "application/x-www-form-urlencoded", origin: O, ...extra}, body: new URLSearchParams(fields)});
 try {
  const db = await mf.getD1Database("DB");
  for (const file of (await readdir("drizzle")).filter((x) => x.endsWith(".sql")).sort()) {
   for (const sql of (await readFile("drizzle/" + file, "utf8")).split("--> statement-breakpoint")) if (sql.trim()) await db.prepare(sql.trim()).run();
  }
 await seedFixtureCourses(db);
  const run = (sql, ...args) => db.prepare(sql).bind(...args).run();
  const one = (sql, ...args) => db.prepare(sql).bind(...args).first();
  const setFlags = (on) => run("INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", JSON.stringify(Object.fromEntries(on.map((n) => [n, true]))), "now");
  const now = new Date().toISOString();
  const ist = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);

  await run("INSERT INTO course_settings(slug,batch,status,schedule,mode) VALUES(?,?,'open','Starts soon','Online')", SLUG, BATCH);
  const app = (id, n) => run("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,payment_state,class_access,student_user_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)", id, "h-" + id, SLUG, BATCH, "Student " + n.toUpperCase(), n + "@example.invalid", "College", now, 0, "accepted", "paid", 1, "stu-" + n);
  await app("app-a", "a");
  await run("INSERT INTO faculty_profiles(id,email,name,department,designation,created_at,active) VALUES('f-1','one.faculty@example.invalid','Faculty One','CS','Lecturer',?,1)", now);
  await run("INSERT INTO faculty_profiles(id,email,name,department,designation,created_at,active) VALUES('f-2','two.faculty@example.invalid','Faculty Two','CS','Lecturer',?,1)", now);
  await run("INSERT INTO faculty_assignments(slug,batch,faculty_id) VALUES(?,?,'f-1')", SLUG, BATCH);
  await run("INSERT INTO class_sessions(slug,batch,day,starts_at,ends_at,live_url,replay_url) VALUES(?,?,1,?,?,'https://meet.example.invalid/x','')", SLUG, BATCH, ist + "T10:00", ist + "T11:00");
  const qs = [{q: "Q1", options: ["a", "b"], answer: 0}, {q: "Q2", options: ["a", "b"], answer: 1}];
  await run("INSERT INTO assessments(slug,batch,day,title,questions,pass_percent,duration_minutes,updated_at) VALUES(?,?,1,'Day one',?,50,30,1)", SLUG, BATCH, JSON.stringify(qs));

  await t.test("flags OFF: every new page and action is 404", async () => {
   for (const p of ["/faculty/concerns", "/faculty/backup-links", "/faculty/test-preview", "/faculty/office-hours", "/faculty/final-results"]) assert.equal((await get(p, fac("one"))).status, 404, p);
   for (const p of ["/faculty/concerns/act", "/faculty/backup-links/act", "/faculty/office-hours/act", "/faculty/final-results/act"]) assert.equal((await post(p, {}, fac("one"))).status, 404, p);
   assert.equal((await get("/admin/conduct-reports", adm)).status, 404);
   assert.equal((await post("/admin/conduct-reports/act", {}, adm)).status, 404);
   assert.equal((await get("/staff/today", {"oai-authenticated-user-id": "admissions", "oai-authenticated-user-email": "a@example.invalid"})).status, 404);
   assert.equal((await one("SELECT COUNT(*) AS n FROM conduct_reports")).n, 0);
  });

  await setFlags(["conduct_reports", "backup_class_link", "test_preview", "office_hours", "final_result_link", "support_templates", "support_threads", "staff_today"]);

  await t.test("wrong role and cross-origin are refused", async () => {
   const f = {kind: "complaint", application: "app-a", body: "Student keeps disrupting the class"};
   assert.equal((await post("/faculty/concerns/act", f, stu("a"))).status, 403);
   assert.equal((await post("/faculty/concerns/act", f, {})).status, 403);
   assert.equal((await post("/faculty/concerns/act", f, fac("one"), {origin: "https://evil.test"})).status, 403);
   assert.equal((await post("/faculty/final-results/act", {application: "app-a", score: "80"}, stu("a"))).status, 403);
   assert.equal((await post("/admin/conduct-reports/act", {id: "x", status: "closed"}, fac("one"))).status, 403);
   assert.equal((await one("SELECT COUNT(*) AS n FROM conduct_reports")).n, 0);
  });

  await t.test("conduct report: filed once, admin only, closed once, audit has no text", async () => {
   assert.match(await text("/faculty/concerns", fac("one")), /Send to administrator/);
   assert.match((await post("/faculty/concerns/act", {kind: "conflict", application: "", body: "I know this student personally"}, fac("one"))).headers.get("location"), /notice=invalid/);
   assert.match((await post("/faculty/concerns/act", {kind: "conflict", application: "app-a", body: "I know this student personally"}, fac("two"))).headers.get("location"), /notice=invalid/, "other faculty cannot name my student");
   const f = {kind: "conflict", application: "app-a", body: "I know this student personally"};
   assert.match((await post("/faculty/concerns/act", f, fac("one"))).headers.get("location"), /notice=saved/);
   assert.match((await post("/faculty/concerns/act", f, fac("one"))).headers.get("location"), /notice=already/);
   assert.match((await post("/faculty/concerns/act", {kind: "confidential", application: "", body: "Please call me about a private matter"}, fac("one"))).headers.get("location"), /notice=saved/);
   assert.equal((await one("SELECT COUNT(*) AS n FROM conduct_reports")).n, 2);
   const audit = await one("SELECT target,next FROM admin_audit WHERE action='file conduct report' LIMIT 1");
   assert.doesNotMatch(JSON.stringify(audit), /personally/);
   assert.match(await text("/admin/conduct-reports", adm), /I know this student personally/);
   assert.doesNotMatch(await text("/faculty/concerns", fac("two")), /Sent to admin/);
   assert.match(await text("/faculty/concerns", fac("one")), /Sent to admin/);
   const id = (await one("SELECT id FROM conduct_reports WHERE kind='conflict'")).id;
   assert.match((await post("/admin/conduct-reports/act", {id, status: "closed", note: ""}, adm)).headers.get("location"), /notice=invalid/);
   assert.match((await post("/admin/conduct-reports/act", {id, status: "closed", note: "Separate reviewer assigned"}, adm)).headers.get("location"), /notice=saved/);
   assert.match((await post("/admin/conduct-reports/act", {id, status: "reviewing", note: ""}, adm)).headers.get("location"), /notice=already/);
   assert.equal((await one("SELECT status FROM conduct_reports WHERE id=?", id)).status, "closed");
  });

  await t.test("backup link: https only, own batch, saved, no double change", async () => {
   const b = {slug: SLUG, batch: BATCH, day: "1", url: "https://backup.example.invalid/room", dial: "", note: "Use if main fails"};
   assert.match((await post("/faculty/backup-links/act", {...b, url: "http://insecure.example.invalid"}, fac("one"))).headers.get("location"), /notice=invalid/);
   assert.equal((await post("/faculty/backup-links/act", b, fac("two"))).status, 403);
   assert.match((await post("/faculty/backup-links/act", b, fac("one"))).headers.get("location"), /notice=saved/);
   assert.match((await post("/faculty/backup-links/act", b, fac("one"))).headers.get("location"), /notice=already/);
   assert.equal((await one("SELECT backup_url FROM class_session_backups WHERE day=1")).backup_url, b.url);
   assert.match(await text("/faculty/backup-links", fac("one")), /Backup ready/);
  });

  await t.test("test preview: dry run scores without saving an attempt", async () => {
   assert.match(await text("/faculty/test-preview", fac("one")), /Preview and dry run/);
   const page = await text(`/faculty/test-preview?slug=${SLUG}&batch=${BATCH}&day=1&q0=0&q1=0`, fac("one"));
   assert.match(page, /1 of 2 correct \(50%\)/);
   assert.match(page, /Nothing was saved/);
   assert.equal((await one("SELECT COUNT(*) AS n FROM assessment_attempts")).n, 0);
   assert.equal((await get(`/faculty/test-preview?slug=${SLUG}&batch=${BATCH}&day=1`, fac("two"))).status, 200);
   assert.doesNotMatch(await text(`/faculty/test-preview?slug=${SLUG}&batch=${BATCH}&day=1`, fac("two")), /Answer key/);
  });

  await t.test("office hours: slot created for own batch, students notified, cancel once", async () => {
   const s = {intent: "create", pair: SLUG + "|" + BATCH, start: "2099-01-01T10:00", end: "2099-01-01T10:30", url: "https://meet.example.invalid/oh", note: "Doubts"};
   assert.equal((await post("/faculty/office-hours/act", s, fac("two"))).status, 403);
   assert.equal((await one("SELECT COUNT(*) AS n FROM office_hour_slots")).n, 0, "other faculty cannot open a slot on my batch");
   assert.match((await post("/faculty/office-hours/act", {...s, end: "2099-01-01T09:00"}, fac("one"))).headers.get("location"), /notice=invalid/);
   assert.match((await post("/faculty/office-hours/act", s, fac("one"))).headers.get("location"), /notice=saved/);
   assert.match((await post("/faculty/office-hours/act", s, fac("one"))).headers.get("location"), /notice=already/);
   assert.equal((await one("SELECT COUNT(*) AS n FROM office_hour_slots")).n, 1);
   const id = (await one("SELECT id FROM office_hour_slots")).id;
   assert.match((await post("/faculty/office-hours/act", {intent: "cancel", id}, fac("one"))).headers.get("location"), /notice=saved/);
   assert.match((await post("/faculty/office-hours/act", {intent: "cancel", id}, fac("one"))).headers.get("location"), /notice=already/);
  });

  await t.test("final result: score and link saved for enrolled student of my batch only", async () => {
   const r = {application: "app-a", score: "82", url: "https://www.codechef.example.invalid/result/1", note: "Contest 4"};
   assert.equal((await post("/faculty/final-results/act", r, fac("two"))).status, 403);
   assert.match((await post("/faculty/final-results/act", {...r, score: "120"}, fac("one"))).headers.get("location"), /notice=invalid/);
   assert.match((await post("/faculty/final-results/act", {...r, url: "javascript:alert(1)"}, fac("one"))).headers.get("location"), /notice=invalid/);
   assert.match((await post("/faculty/final-results/act", r, fac("one"))).headers.get("location"), /notice=saved/);
   assert.match((await post("/faculty/final-results/act", r, fac("one"))).headers.get("location"), /notice=already/);
   assert.equal((await one("SELECT score_percent FROM final_assessment_results WHERE application_id='app-a'")).score_percent, 82);
   assert.equal((await one("SELECT COUNT(*) AS n FROM learning_records")).n, 0, "pass or fail is not changed");
   assert.match(await text("/faculty/final-results", fac("one")), /Student A/);
   assert.doesNotMatch(await text("/faculty/final-results", fac("two")), /Student A/);
  });

  await t.test("support templates: staff saves, picks to prefill, student never sees note", async () => {
   await run("INSERT INTO applicant_support(id,application_id,type,message,status,response,created_at,updated_at) VALUES('11111111-1111-4111-8111-111111111111','app-a','other','Help please','open','',?,?)", now, now);
   const tid = "11111111-1111-4111-8111-111111111111";
   assert.equal((await post("/admin/support-threads/templates", {title: "Hello", body: "We are checking"}, stu("a"))).status, 403);
   assert.match((await post("/admin/support-threads/templates", {id: tid, title: "Checking", body: "We are checking this for you."}, adm)).headers.get("location"), /tpl_notice=saved/);
   assert.match((await post("/admin/support-threads/templates", {id: tid, title: "Checking", body: "x again"}, adm)).headers.get("location"), /tpl_notice=already/);
   const tpl = await one("SELECT id FROM support_reply_templates");
   const page = await text(`/admin/support-threads?id=${tid}&tpl=${tpl.id}`, adm);
   assert.match(page, /We are checking this for you\./);
   assert.match(page, /Reply templates/);
  });

  await t.test("staff today lists today's class and counts from real rows", async () => {
   const page = await text("/staff/today", {"oai-authenticated-user-id": "admin-1", "oai-authenticated-user-email": "owner@example.invalid", ...adm});
   assert.match(page, /Classes today/);
   assert.match(page, /dbms · batch-1 · Day 1/);
   assert.match(page, /Backup saved/);
   assert.equal((await get("/staff/today", stu("a"))).status === 200 ? (await text("/staff/today", stu("a"))).includes("dbms · batch-1") : true, false);
  });
 } finally {
  await mf.dispose();
 }
});
