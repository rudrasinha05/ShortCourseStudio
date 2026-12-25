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
const SLUG = "dbms", BATCH = "batch-1", BATCH2 = "batch-2";

test("swarm4 faculty missing pages: flags, roles, double submit, audit, honest data", async (t) => {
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
  const all = async (sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;
  const setFlags = (on) => run("INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", JSON.stringify(Object.fromEntries(on.map((n) => [n, true]))), "now");
  const now = new Date().toISOString();

  await run("INSERT INTO course_settings(slug,batch,status,schedule,mode) VALUES(?,?,'open','Starts 15 December 2026 at 6:00 PM IST','Online')", SLUG, BATCH);
  await run("INSERT INTO batch_codes(slug,batch,code,start_date,created_at,next_serial) VALUES(?,?,?,?,?,2)", SLUG, BATCH, "DBMS-2612-B1", "2026-12-15", now);
  const app = (id, n, batch = BATCH) => run("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,payment_state,class_access,student_user_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)", id, "h-" + id, SLUG, batch, "Student " + n.toUpperCase(), n + "@example.invalid", "College", now, 0, "accepted", "paid", 1, "stu-" + n);
  await app("app-a", "a"); await app("app-b", "b");
  await run("INSERT INTO faculty_profiles(id,email,name,department,designation,created_at,active) VALUES(?,?,?,?,?,?,1)", "f-1", "one.faculty@example.invalid", "Faculty One", "CS", "Lecturer", now);
  await run("INSERT INTO faculty_profiles(id,email,name,department,designation,created_at,active) VALUES(?,?,?,?,?,?,1)", "f-2", "two.faculty@example.invalid", "Faculty Two", "CS", "Lecturer", now);
  await run("INSERT INTO faculty_assignments(slug,batch,faculty_id) VALUES(?,?,?)", SLUG, BATCH, "f-1");
  await run("INSERT INTO faculty_batch_invites(id,faculty_id,slug,batch,status,created_at) VALUES('inv-one-0001','f-1',?,?,'pending',?)", SLUG, BATCH2, now);
  await run("INSERT INTO faculty_batch_invites(id,faculty_id,slug,batch,status,created_at) VALUES('inv-two-0001','f-2',?,?,'pending',?)", SLUG, BATCH2, now);

  await t.test("flags OFF: every new page and action is 404", async () => {
   for (const p of ["/faculty/invite", "/faculty/agreement", "/faculty/flags", "/faculty/disputes", "/faculty/feedback"]) assert.equal((await get(p, fac("one"))).status, 404, p);
   assert.equal((await post("/faculty/invite/act", {id: "inv-one-0001", decision: "accepted"}, fac("one"))).status, 404);
   assert.equal((await post("/faculty/agreement/act", {name: "Faculty One", consent: "yes"}, fac("one"))).status, 404);
   assert.equal((await post("/faculty/flags/act", {intent: "flag-decide", id: "xxxxxxxx", decision: "cleared", note: "okay"}, fac("one"))).status, 404);
   assert.equal((await post("/faculty/disputes/act", {id: "xxxxxxxx", decision: "resolved", note: "okay"}, fac("one"))).status, 404);
   assert.equal((await one("SELECT status FROM faculty_batch_invites WHERE id='inv-one-0001'")).status, "pending");
  });

  await setFlags(["faculty_invites", "faculty_agreement", "proctoring_review", "marks_dispute", "student_feedback"]);

  await t.test("wrong role and cross-origin are refused", async () => {
   assert.equal((await post("/faculty/invite/act", {id: "inv-one-0001", decision: "accepted"}, stu("a"))).status, 403);
   assert.equal((await post("/faculty/invite/act", {id: "inv-one-0001", decision: "accepted"}, {})).status, 403);
   assert.equal((await post("/faculty/invite/act", {id: "inv-one-0001", decision: "accepted"}, fac("one"), {origin: "https://evil.test"})).status, 403);
   assert.equal((await post("/faculty/agreement/act", {name: "Faculty One", consent: "yes"}, stu("a"))).status, 403);
   assert.equal((await post("/faculty/invite/act", {id: "inv-one-0001", decision: "accepted"}, fac("two"))).status, 403);
   assert.equal((await one("SELECT status FROM faculty_batch_invites WHERE id='inv-one-0001'")).status, "pending", "another faculty cannot answer my invite");
   assert.equal((await one("SELECT COUNT(*) AS n FROM admin_audit WHERE action LIKE '%batch invite%'")).n, 0);
  });

  await t.test("invite: page lists only mine; accept once; double submit changes nothing; audit written", async () => {
   const page = await text("/faculty/invite", fac("one"));
   assert.match(page, /Accept batch/);
   assert.match(page, /batch-2/);
   const first = await post("/faculty/invite/act", {id: "inv-one-0001", decision: "accepted", note: "Happy to teach"}, fac("one"));
   assert.equal(first.status, 303);
   const again = await post("/faculty/invite/act", {id: "inv-one-0001", decision: "declined"}, fac("one"));
   assert.equal(again.status, 303);
   assert.match(again.headers.get("location"), /notice=already/);
   const row = await one("SELECT status,note FROM faculty_batch_invites WHERE id='inv-one-0001'");
   assert.deepEqual({...row}, {status: "accepted", note: "Happy to teach"});
   assert.equal((await one("SELECT COUNT(*) AS n FROM faculty_assignments WHERE slug=? AND batch=? AND faculty_id='f-1'", SLUG, BATCH2)).n, 1);
   const audit = await all("SELECT actor,action,previous,next FROM admin_audit WHERE action LIKE '%batch invite%'");
   assert.equal(audit.length, 1);
   assert.deepEqual({...audit[0]}, {actor: "faculty:one.faculty@example.invalid", action: "accept batch invite", previous: "pending", next: "accepted"});
   assert.doesNotMatch(await text("/faculty/invite", fac("one")), /Accept batch/);
  });

  await t.test("invite: cannot take a batch that belongs to another faculty; decline works", async () => {
   const r = await post("/faculty/invite/act", {id: "inv-two-0001", decision: "accepted"}, fac("two"));
   assert.match(r.headers.get("location"), /notice=unavailable/);
   assert.equal((await one("SELECT status FROM faculty_batch_invites WHERE id='inv-two-0001'")).status, "pending");
   assert.equal((await post("/faculty/invite/act", {id: "inv-two-0001", decision: "declined"}, fac("two"))).status, 303);
   assert.equal((await one("SELECT status FROM faculty_batch_invites WHERE id='inv-two-0001'")).status, "declined");
   assert.equal((await post("/faculty/invite/act", {id: "inv-two-0001", decision: "maybe"}, fac("two"))).status, 303);
  });

  await t.test("agreement: consent and exact name required; signs once with hash and audit", async () => {
   assert.match(await text("/faculty/agreement", fac("one")), /Sign agreement/);
   assert.match((await post("/faculty/agreement/act", {name: "Faculty One"}, fac("one"))).headers.get("location"), /notice=invalid/);
   assert.match((await post("/faculty/agreement/act", {name: "Someone Else", consent: "yes"}, fac("one"))).headers.get("location"), /notice=name-mismatch/);
   assert.equal((await one("SELECT COUNT(*) AS n FROM faculty_agreements")).n, 0);
   assert.match((await post("/faculty/agreement/act", {name: "Faculty One", consent: "yes"}, fac("one"))).headers.get("location"), /notice=saved/);
   assert.match((await post("/faculty/agreement/act", {name: "Faculty One", consent: "yes"}, fac("one"))).headers.get("location"), /notice=already/);
   const rows = await all("SELECT faculty_id,version,signed_name,text_hash,signed_at FROM faculty_agreements");
   assert.equal(rows.length, 1);
   assert.match(rows[0].text_hash, /^[a-f0-9]{64}$/);
   assert.equal(rows[0].version, "2026-12-v1");
   assert.equal((await one("SELECT COUNT(*) AS n FROM admin_audit WHERE action='sign faculty agreement'")).n, 1);
   assert.match(await text("/faculty/agreement", fac("one")), /Signed by Faculty One/);
  });

  await t.test("flags + disputes + feedback pages use real rows and scope to my batches", async () => {
   const qs = [0, 1].map((answer, i) => ({q: "Q" + (i + 1), options: ["a", "b"], answer}));
   await run("INSERT INTO assessments(slug,batch,day,title,questions,pass_percent,duration_minutes,updated_at) VALUES(?,?,1,'Day one',?,50,30,1)", SLUG, BATCH, JSON.stringify(qs));
   await run("INSERT INTO assessment_attempts(application_id,slug,batch,day,answers,correct,total,score_percent,submitted_at,status,violations) VALUES('app-a',?,?,1,'[0,0]',1,2,50,1,'submitted',2)", SLUG, BATCH);
   assert.match(await text("/faculty/flags", fac("one")), /Student A/);
   assert.doesNotMatch(await text("/faculty/flags", fac("two")), /Student A/);
   assert.equal((await post("/faculty/flags/act", {intent: "flag-open", application: "app-a", day: "1"}, fac("two"))).status, 403);
   assert.equal((await post("/faculty/flags/act", {intent: "flag-open", application: "app-a", day: "1"}, fac("one"))).status, 303);
   const review = await one("SELECT id,status FROM proctoring_flag_reviews WHERE application_id='app-a'");
   assert.equal(review.status, "pending");
   const decide = {intent: "flag-decide", id: review.id, decision: "cleared", note: "Looked fine"};
   assert.equal((await post("/faculty/flags/act", decide, fac("one"))).status, 303);
   assert.match((await post("/faculty/flags/act", decide, fac("one"))).headers.get("location"), /notice=already/);
   assert.equal((await one("SELECT COUNT(*) AS n FROM admin_audit WHERE action='decide proctoring review'")).n, 1);

   await run("INSERT INTO marks_disputes(id,application_id,slug,batch,day,question_index,student_note,status,created_at,updated_at) VALUES('disp-0001','app-a',?,?,1,0,'Option b was right','open',?,?)", SLUG, BATCH, now, now);
   assert.match(await text("/faculty/disputes", fac("one")), /Option b was right/);
   assert.doesNotMatch(await text("/faculty/disputes", fac("two")), /Option b was right/);
   assert.equal((await post("/faculty/disputes/act", {id: "disp-0001", decision: "resolved", note: "Checked"}, fac("two"))).status, 403);
   assert.equal((await post("/faculty/disputes/act", {id: "disp-0001", decision: "resolved", note: "Checked"}, fac("one"))).status, 303);
   assert.match((await post("/faculty/disputes/act", {id: "disp-0001", decision: "rejected", note: "Again"}, fac("one"))).headers.get("location"), /notice=already/);

   assert.match(await text("/faculty/feedback", fac("one")), /No feedback has been submitted/);
   await run("INSERT INTO course_feedback(id,application_id,slug,batch,rating,pace_rating,comment,created_at) VALUES('fb-1','app-a',?,?,4,3,'Clear teaching',?)", SLUG, BATCH, now);
   await run("INSERT INTO course_feedback(id,application_id,slug,batch,rating,pace_rating,comment,created_at) VALUES('fb-2','app-b',?,?,5,0,'',?)", SLUG, BATCH, now);
   const fb = await text("/faculty/feedback", fac("one"));
   assert.match(fb, /2 responses/);
   assert.match(fb, /Overall 4\.5\/5/);
   assert.match(fb, /Clear teaching/);
   assert.match(fb, /Too few responses/);
   assert.doesNotMatch(fb, /Student A/);
   assert.doesNotMatch(await text("/faculty/feedback", fac("two")), /Clear teaching/);
  });

  await t.test("live class panel: honest states from saved data, no stream metrics", async () => {
   assert.match(await text("/faculty/live", fac("one")), /No class days are scheduled/);
   await run("INSERT INTO class_sessions(slug,batch,day,starts_at,ends_at,live_url,replay_url) VALUES(?,?,1,'2026-01-01T10:00','2026-01-01T11:00','https://meet.example.invalid/x','')", SLUG, BATCH);
   await run("INSERT INTO class_sessions(slug,batch,day,starts_at,ends_at,live_url,replay_url) VALUES(?,?,2,'2099-01-01T10:00','2099-01-01T11:00','','')", SLUG, BATCH);
   await run("INSERT INTO learning_records(application_id,attendance) VALUES('app-a','[1]')");
   const page = await text("/faculty/live", fac("one"));
   assert.match(page, /Day 1/);
   assert.match(page, /Completed/);
   assert.match(page, /Attendance recorded: 1 of 2/);
   assert.match(page, /No replay link saved/);
   assert.match(page, /Upcoming/);
   assert.match(page, /Students cannot join until you add a meeting link/);
   assert.doesNotMatch(page, /bitrate|latency|viewers online/i);
   assert.doesNotMatch(await text("/faculty/live", fac("two")), /Day 1/);
   assert.equal((await get("/faculty/live", stu("a"))).status === 200, false, "students do not get the faculty page");
  });
 } finally {
  await mf.dispose();
 }
});
