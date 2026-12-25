import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFile, readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";

const O = "https://site.test";
const root = "dist/server";
const owner = {"oai-authenticated-user-id": "test-owner", "oai-authenticated-user-email": "owner@example.invalid"};
const stu = (n) => ({"oai-authenticated-user-id": "stu-" + n, "oai-authenticated-user-email": n + "@example.invalid"});
const fac = (n) => ({"oai-authenticated-user-id": "fac-" + n, "oai-authenticated-user-email": n + ".faculty@example.invalid"});
const staffAcademic = {"oai-authenticated-user-id": "academic-staff", "oai-authenticated-user-email": "academic@example.invalid"};
const staffOther = {"oai-authenticated-user-id": "admissions", "oai-authenticated-user-email": "admissions@example.invalid"};
const SLUG = "dbms", BATCH = "batch-1", CERT = "SCS-DBMS-2612-B1-0001";
const ALL_FLAGS = ["marks_dispute", "question_void_rescore", "makeup_extension", "proctoring_review", "student_feedback", "certificate_lifecycle", "device_check"];

test("swarm2 academic extras: flags OFF hide everything; each feature works with permissions, audit and idempotency", async (t) => {
 const modules = ["index.js", ...(await readdir(root, {recursive: true})).filter((p) => /\.m?js$/.test(p) && p !== "index.js")].map((p) => ({type: "ESModule", path: root + "/" + p}));
 const mf = new Miniflare({modulesRoot: root, modules, compatibilityDate: "2026-05-15", compatibilityFlags: ["nodejs_compat"], d1Databases: ["DB"], r2Buckets: ["BUCKET"], bindings: {SITE_ADMIN_EMAIL: "owner@example.invalid"}});
 const req = (path, headers = {}, opts = {}) => scopedFetch(mf, O + path, {redirect: "manual", ...opts, headers: {...headers, ...opts.headers}});
 const get = async (path, headers) => req(path, headers);
 const text = async (path, headers) => (await (await get(path, headers)).text()).replace(/<!--.*?-->/g, "").replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "");
 const post = (path, fields, headers, extra = {}) => req(path, headers, {method: "POST", headers: {"content-type": "application/x-www-form-urlencoded", origin: O, ...extra}, body: new URLSearchParams(fields)});
 const postJson = (path, body, headers, extra = {}) => req(path, headers, {method: "POST", headers: {"content-type": "application/json", origin: O, ...extra}, body: JSON.stringify(body)});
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
  const app = (id, n, extra = {}) => run("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,payment_state,class_access,student_user_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)", id, "h-" + id, extra.slug ?? SLUG, extra.batch ?? BATCH, "Student " + n.toUpperCase(), n + "@example.invalid", "College", now, 0, "accepted", "paid", 1, "stu-" + n);
  await app("app-a", "a"); await app("app-b", "b"); await app("app-c", "c"); await app("app-d", "d");
  await run("INSERT INTO faculty_profiles(id,email,name,department,designation,created_at,active) VALUES(?,?,?,?,?,?,1)", "f-1", "one.faculty@example.invalid", "Faculty One", "CS", "Lecturer", now);
  await run("INSERT INTO faculty_profiles(id,email,name,department,designation,created_at,active) VALUES(?,?,?,?,?,?,1)", "f-2", "two.faculty@example.invalid", "Faculty Two", "CS", "Lecturer", now);
  await run("INSERT INTO faculty_assignments(slug,batch,faculty_id) VALUES(?,?,?)", SLUG, BATCH, "f-1");
  await run("INSERT INTO admin_staff(email,role,active,updated_at) VALUES(?,?,1,?)", "academic@example.invalid", "academic", now);
  await run("INSERT INTO admin_staff(email,role,active,updated_at) VALUES(?,?,1,?)", "admissions@example.invalid", "admissions", now);
  const questions = [0, 1, 2].map((answer, i) => ({q: "Question " + (i + 1), options: ["one", "two", "three"], answer}));
  await run("INSERT INTO assessments(slug,batch,day,title,questions,pass_percent,duration_minutes,updated_at) VALUES(?,?,1,'Day one test',?,50,30,1)", SLUG, BATCH, JSON.stringify(questions));
  const attempt = (id, answers, correct, violations = 0, status = "submitted") => run("INSERT INTO assessment_attempts(application_id,slug,batch,day,answers,correct,total,score_percent,submitted_at,status,violations) VALUES(?,?,?,1,?,?,3,?,?,?,?)", id, SLUG, BATCH, JSON.stringify(answers), correct, Math.round(correct * 100 / 3), 1, status, violations);
  await attempt("app-a", [0, 1, 0], 2, 1);       // wrong on Q3, one proctoring warning
  await attempt("app-b", [1, 1, 2], 2);          // Q1 would become right after the re-score
  await attempt("app-c", [2, 0, 0], 0);          // unaffected by Q1 changes
  await run("INSERT INTO learning_records(application_id,attendance,score,result,certificate_id,issued_at,issued_name,issued_course) VALUES('app-a','[]',80,'passed',?,?,?,?)", CERT, "2026-12-20T00:00:00.000Z", "Student A", "DBMS");

  const scoreOf = async (id) => (await one("SELECT correct,total,score_percent FROM assessment_attempts WHERE application_id=? AND day=1", id));
  const counts = async () => Object.fromEntries(await Promise.all(["marks_disputes", "assessment_question_adjustments", "makeup_requests", "proctoring_flag_reviews", "course_feedback", "certificate_lifecycle", "device_check_logs"].map(async (n) => [n, (await one("SELECT COUNT(*) AS n FROM " + n)).n])));
  const assessmentUrl = "/student/assessment?course=app-a&day=1";

  await t.test("flags OFF: nothing new is visible and every endpoint refuses", async () => {
   await setFlags([]);
   const page = await text(assessmentUrl, stu("a"));
   assert.match(page, /Day one test/);
   assert.doesNotMatch(page, /Ask about your marks|Make-up or extension|Check your device|Academic desk/);
   for (const [path, fields, who] of [
    ["/student/academic/act", {intent: "dispute", course: "app-a", day: "1", note: "Please check this"}, stu("a")],
    ["/student/academic/act", {intent: "makeup", course: "app-a", day: "1", kind: "makeup", reason: "I was ill"}, stu("a")],
    ["/student/academic/act", {intent: "feedback", course: "app-a", rating: "5"}, stu("a")],
    ["/faculty/academic/act", {intent: "dispute-resolve", id: "x", decision: "resolved", note: "ok ok"}, fac("one")],
    ["/admin/academic/act", {intent: "adjust", slug: SLUG, batch: BATCH, day: "1", question: "1", action: "void", reason: "bad question"}, owner],
    ["/admin/academic/act", {intent: "cert", application: "app-a", action: "hold", reason: "checking it"}, owner],
   ]) assert.equal((await post(path, fields, who)).status, 404, path + " " + fields.intent);
   assert.equal((await postJson("/student/assessment/device-check/log", {camera: true}, stu("a"))).status, 404);
   assert.equal((await get("/student/feedback?course=app-a", stu("a"))).status, 404);
   assert.equal((await get("/student/assessment/device-check?course=app-a", stu("a"))).status, 404);
   assert.equal((await get("/faculty/academic", fac("one"))).status, 404);
   assert.equal((await get("/admin/academic", owner)).status, 404);
   assert.doesNotMatch(await text("/faculty", fac("one")), /Academic desk/);
   assert.doesNotMatch(await text("/admin", owner), /Academic desk/);
   assert.ok(Object.values(await counts()).every((n) => n === 0));
   // a certificate with a lifecycle row looks unchanged while the flag is OFF
   const before = await text("/certificate?id=" + CERT);
   await run("INSERT INTO certificate_lifecycle(certificate_id,application_id,state,reason,actor,updated_at) VALUES(?,?,?,?,?,?)", CERT, "app-a", "held", "test", "x", now);
   assert.equal(await text("/certificate?id=" + CERT), before);
   await run("DELETE FROM certificate_lifecycle");
  });

  await setFlags(ALL_FLAGS);

  await t.test("flags ON: entry points appear", async () => {
   const page = await text(assessmentUrl, stu("a"));
   assert.match(page, /Ask about your marks/);
   assert.match(page, /Make-up or extension/);
   assert.match(page, /Course feedback/);
   assert.match(await text("/faculty", fac("one")), /Academic desk/);
   assert.match(await text("/admin", owner), /Academic desk/);
   assert.match(await text("/faculty/academic", fac("one")), /Marks questions/);
  });

  await t.test("origin and sign-in checks", async () => {
   const bad = await post("/student/academic/act", {intent: "dispute", course: "app-a", day: "1", note: "Please check this"}, stu("a"), {origin: "https://evil.test", "sec-fetch-site": "cross-site"});
   assert.equal(bad.status, 403);
   assert.equal((await postJson("/student/assessment/device-check/log", {camera: true}, {})).status, 401);
   assert.equal((await post("/faculty/academic/act", {intent: "dispute-resolve", id: "x", decision: "resolved", note: "fine"}, stu("a"))).status, 403);
  });

  let disputeId;
  await t.test("marks question: ownership, double submit, faculty scope, resolve once", async () => {
   const fields = {intent: "dispute", course: "app-a", day: "1", question: "3", note: "Option three was right"};
   assert.equal((await post("/student/academic/act", fields, stu("a"))).status, 303);
   await post("/student/academic/act", fields, stu("a"));
   assert.equal((await one("SELECT COUNT(*) AS n FROM marks_disputes")).n, 1);
   // student B cannot touch A's application
   assert.equal((await post("/student/academic/act", fields, stu("b"))).status, 403);
   assert.equal((await one("SELECT COUNT(*) AS n FROM marks_disputes")).n, 1);
   // no result yet means nothing to question
   await run("DELETE FROM assessment_attempts WHERE application_id='app-d'");
   await post("/student/academic/act", {...fields, course: "app-d"}, stu("d"));
   assert.equal((await one("SELECT COUNT(*) AS n FROM marks_disputes")).n, 1);
   disputeId = (await one("SELECT id FROM marks_disputes")).id;
   assert.match(await text("/faculty/academic", fac("one")), /Option three was right/);
   assert.doesNotMatch(await text("/faculty/academic", fac("two")).catch(() => ""), /Option three was right/);
   const resolve = {intent: "dispute-resolve", id: disputeId, decision: "resolved", note: "Checked and fixed"};
   assert.equal((await post("/faculty/academic/act", resolve, fac("two"))).status, 403);
   assert.equal((await one("SELECT status FROM marks_disputes")).status, "open");
   assert.equal((await post("/student/academic/act", {intent: "dispute-resolve"}, stu("a"))).status, 404);
   assert.equal((await post("/faculty/academic/act", resolve, fac("one"))).status, 303);
   await post("/faculty/academic/act", {...resolve, note: "Second click"}, fac("one"));
   const row = await one("SELECT status,resolution_note,resolved_by FROM marks_disputes");
   assert.deepEqual([row.status, row.resolution_note], ["resolved", "Checked and fixed"]);
   assert.match(await text(assessmentUrl, stu("a")), /Teacher reply: Checked and fixed/);
   assert.equal((await one("SELECT COUNT(*) AS n FROM student_notifications WHERE title LIKE 'Your marks question%'")).n, 1);
   const auditRow = await one("SELECT actor,action,previous,next FROM admin_audit WHERE action='resolve marks dispute'");
   assert.deepEqual(auditRow, {actor: "faculty:one.faculty@example.invalid", action: "resolve marks dispute", previous: "open", next: "resolved"});
   assert.equal((await one("SELECT COUNT(*) AS n FROM admin_audit WHERE action='resolve marks dispute'")).n, 1);
  });

  await t.test("void and re-score: permissions, only affected attempts change, audit kept, no deletes", async () => {
   const rescore = {intent: "adjust", slug: SLUG, batch: BATCH, day: "1", question: "1", action: "rescore", answer: "1", reason: "Key was wrong"};
   assert.equal((await post("/faculty/academic/act", rescore, fac("one"))).status, 403);
   assert.equal((await post("/staff/academic/act", rescore, staffOther)).status, 403);
   assert.equal((await one("SELECT COUNT(*) AS n FROM assessment_question_adjustments")).n, 0);
   assert.equal((await post("/admin/academic/act", rescore, owner)).status, 303);
   await post("/admin/academic/act", rescore, owner); // double submit
   assert.deepEqual(await scoreOf("app-a"), {correct: 1, total: 3, score_percent: 33});
   assert.deepEqual(await scoreOf("app-b"), {correct: 3, total: 3, score_percent: 100});
   assert.deepEqual(await scoreOf("app-c"), {correct: 0, total: 3, score_percent: 0});
   const rows = await all("SELECT action,previous_answer,new_answer,affected_attempts,actor FROM assessment_question_adjustments");
   assert.equal(rows.length, 1);
   assert.deepEqual([rows[0].action, rows[0].previous_answer, rows[0].new_answer, rows[0].affected_attempts], ["rescore", "0", "1", 2]);
   assert.equal((await one("SELECT COUNT(*) AS n FROM admin_audit WHERE action='re-score test question'")).n, 1);
   assert.equal((await one("SELECT COUNT(*) AS n FROM assessment_attempts")).n, 3);
   // academic staff may void; scores re-compute out of the remaining two questions
   assert.equal((await post("/staff/academic/act", {...rescore, action: "void", question: "3", reason: "Question was unclear"}, staffAcademic)).status, 303);
   assert.deepEqual(await scoreOf("app-a"), {correct: 1, total: 2, score_percent: 50});
   assert.deepEqual(await scoreOf("app-b"), {correct: 2, total: 2, score_percent: 100});
   assert.equal((await one("SELECT COUNT(*) AS n FROM admin_audit WHERE action='void test question'")).n, 1);
   // the last two questions can't both be voided down to nothing
   await post("/admin/academic/act", {...rescore, action: "void", question: "2", reason: "Remove question two"}, owner);
   await post("/admin/academic/act", {...rescore, action: "void", question: "1", reason: "Remove question one"}, owner);
   assert.equal((await one("SELECT COUNT(*) AS n FROM assessment_question_adjustments")).n, 3);
   assert.match(await text("/admin/academic", owner), /Void or re-score a question/);
  });

  await t.test("make-up and extension requests", async () => {
   const fields = {intent: "makeup", course: "app-a", day: "1", kind: "makeup", reason: "I had a fever that day"};
   await post("/student/academic/act", fields, stu("a"));
   await post("/student/academic/act", fields, stu("a"));
   assert.equal((await one("SELECT COUNT(*) AS n FROM makeup_requests")).n, 1);
   assert.equal((await post("/student/academic/act", fields, stu("b"))).status, 403);
   const id = (await one("SELECT id FROM makeup_requests")).id, decide = {intent: "makeup-decide", id, decision: "approved", note: "Approved for next week"};
   assert.equal((await post("/faculty/academic/act", decide, fac("two"))).status, 403);
   assert.equal((await post("/faculty/academic/act", decide, fac("one"))).status, 303);
   await post("/faculty/academic/act", {...decide, decision: "rejected", note: "Changed my mind"}, fac("one"));
   const row = await one("SELECT status,decision_note FROM makeup_requests");
   assert.deepEqual([row.status, row.decision_note], ["approved", "Approved for next week"]);
   assert.match(await text(assessmentUrl, stu("a")), /Reply: Approved for next week/);
   const makeupAudit = await one("SELECT actor,action,previous,next FROM admin_audit WHERE action='decide makeup request'");
   assert.deepEqual(makeupAudit, {actor: "faculty:one.faculty@example.invalid", action: "decide makeup request", previous: "pending", next: "approved"});
   assert.equal((await one("SELECT COUNT(*) AS n FROM admin_audit WHERE action='decide makeup request'")).n, 1);
  });

  await t.test("proctoring flag review: faculty opens, student replies, only the owner may reply", async () => {
   const open = {intent: "flag-open", application: "app-a", day: "1"};
   assert.equal((await post("/faculty/academic/act", open, fac("two"))).status, 403);
   assert.equal((await one("SELECT COUNT(*) AS n FROM proctoring_flag_reviews")).n, 0, "unassigned faculty cannot open");
   await post("/faculty/academic/act", open, fac("one"));
   await post("/faculty/academic/act", open, fac("one"));
   assert.equal((await one("SELECT COUNT(*) AS n FROM proctoring_flag_reviews")).n, 1);
   // a test with no warnings can't be flagged
   await post("/faculty/academic/act", {...open, application: "app-b"}, fac("one"));
   assert.equal((await one("SELECT COUNT(*) AS n FROM proctoring_flag_reviews")).n, 1);
   const id = (await one("SELECT id FROM proctoring_flag_reviews")).id;
   await post("/student/academic/act", {intent: "flag-reply", course: "app-b", day: "1", review: id, reply: "Not my review"}, stu("b"));
   assert.equal((await one("SELECT student_reply FROM proctoring_flag_reviews")).student_reply, "");
   assert.equal((await post("/student/academic/act", {intent: "flag-reply", course: "app-a", day: "1", review: id, reply: "My connection dropped"}, stu("b"))).status, 403);
   await post("/student/academic/act", {intent: "flag-reply", course: "app-a", day: "1", review: id, reply: "My connection dropped"}, stu("a"));
   assert.deepEqual(await one("SELECT status,student_reply FROM proctoring_flag_reviews"), {status: "replied", student_reply: "My connection dropped"});
   assert.match(await text("/faculty/academic", fac("one")), /My connection dropped/);
   const decide = {intent: "flag-decide", id, decision: "cleared", note: "Network issue accepted"};
   assert.equal((await post("/faculty/academic/act", decide, fac("two"))).status, 403);
   await post("/faculty/academic/act", decide, fac("one"));
   await post("/faculty/academic/act", {...decide, decision: "upheld"}, fac("one"));
   assert.equal((await one("SELECT status FROM proctoring_flag_reviews")).status, "cleared");
   // existing rules unchanged: attempts are never altered by a review
   assert.equal((await one("SELECT violations FROM assessment_attempts WHERE application_id='app-a'")).violations, 1);
   const flagAudit = await one("SELECT actor,action,previous,next FROM admin_audit WHERE action='decide proctoring review'");
   assert.deepEqual(flagAudit, {actor: "faculty:one.faculty@example.invalid", action: "decide proctoring review", previous: "replied", next: "cleared"});
   assert.equal((await one("SELECT COUNT(*) AS n FROM admin_audit WHERE action='decide proctoring review'")).n, 1);
  });

  await t.test("feedback: only after completion, one per student, anonymous summary for faculty", async () => {
   await post("/student/academic/act", {intent: "feedback", course: "app-d", rating: "5"}, stu("d"));
   assert.equal((await one("SELECT COUNT(*) AS n FROM course_feedback")).n, 0, "d has no attempts yet");
   const fields = {intent: "feedback", course: "app-a", rating: "4", pace: "3", comment: "Clear explanations"};
   await post("/student/academic/act", fields, stu("a"));
   await post("/student/academic/act", {...fields, rating: "1"}, stu("a"));
   assert.equal((await post("/student/academic/act", {...fields, course: "app-b"}, stu("b"))).status, 303);
   assert.equal((await one("SELECT COUNT(*) AS n FROM course_feedback WHERE application_id='app-b'")).n, 1);
   assert.deepEqual(await all("SELECT application_id,rating FROM course_feedback ORDER BY application_id"), [{application_id: "app-a", rating: 4}, {application_id: "app-b", rating: 4}]);
   assert.equal((await post("/student/academic/act", {...fields, course: "app-a", rating: "9"}, stu("c"))).status, 403);
   const faculty = await text("/faculty/academic", fac("one"));
   assert.match(faculty, /Clear explanations/);
   assert.match(faculty, /Average by batch/);
   assert.doesNotMatch(faculty, /Student A|a@example/);
   assert.match(await text("/student/feedback?course=app-a", stu("a")), /Thank you/);
  });

  await t.test("certificate lifecycle: hold, correct, reissue show on the public verify page", async () => {
   const plain = await text("/certificate?id=" + CERT);
   assert.match(plain, /Certificate of Completion/);
   const cert = (fields, who = owner, path = "/admin/academic/act") => post(path, {intent: "cert", application: "app-a", reason: "Registrar check", ...fields}, who);
   assert.equal((await cert({action: "hold"}, staffOther, "/staff/academic/act")).status, 403);
   assert.equal((await cert({action: "hold"}, fac("one"), "/faculty/academic/act")).status, 403);
   assert.equal((await one("SELECT COUNT(*) AS n FROM certificate_lifecycle")).n, 0);
   await cert({action: "hold"}); await cert({action: "hold"});
   assert.equal((await one("SELECT COUNT(*) AS n FROM admin_audit WHERE action='hold certificate'")).n, 1);
   assert.match(await text("/certificate?id=" + CERT), /on hold/);
   await cert({action: "release"}, staffAcademic, "/staff/academic/act");
   { const again = await text("/certificate?id=" + CERT); let i = 0; while (i < again.length && again[i] === plain[i]) i++; assert.equal(again, plain, "released certificate reads the same as before @" + i + " " + JSON.stringify(plain.slice(i - 40, i + 80)) + " VS " + JSON.stringify(again.slice(i - 40, i + 80))); }
   await cert({action: "correct", name: "Student Aa Corrected"});
   const corrected = await text("/certificate?id=" + CERT);
   assert.match(corrected, /Student Aa Corrected/);
   assert.match(corrected, /was corrected on/);
   await cert({action: "reissue"}); await cert({action: "reissue"});
   const fresh = (await one("SELECT certificate_id FROM learning_records WHERE application_id='app-a'")).certificate_id;
   assert.notEqual(fresh, CERT);
   assert.match(fresh, /^SCS-DBMS-2612-B1-\d{4}$/);
   assert.equal((await one("SELECT COUNT(*) AS n FROM admin_audit WHERE action='reissue certificate'")).n, 1);
   const old = await text("/certificate?id=" + CERT);
   assert.match(old, /Certificate replaced/);
   assert.ok(old.includes(fresh));
   const next = await text("/certificate?id=" + fresh);
   assert.match(next, /Student Aa Corrected/);
   assert.ok(next.includes(CERT));
   // a certificate with no lifecycle row is unchanged by the flag
   await run("INSERT INTO learning_records(application_id,attendance,score,result,certificate_id,issued_at,issued_name,issued_course) VALUES('app-b','[]',70,'passed',?,?,?,?)", "SCS-DBMS-2612-B1-0007", "2026-12-21T00:00:00.000Z", "Student B", "DBMS");
   const withFlag = await text("/certificate?id=SCS-DBMS-2612-B1-0007");
   await setFlags(ALL_FLAGS.filter((f) => f !== "certificate_lifecycle"));
   assert.equal(await text("/certificate?id=SCS-DBMS-2612-B1-0007"), withFlag);
   await setFlags(ALL_FLAGS);
  });

  await t.test("device check is advisory, logged once, and never blocks the test", async () => {
   assert.equal((await get("/student/assessment/device-check?course=app-a&day=1", stu("a"))).status, 200);
   const before = (await one("SELECT COUNT(*) AS n FROM device_check_logs")).n;
   const r = await postJson("/student/assessment/device-check/log", {course: "app-a", camera: true, mic: false, fullscreen: true, network: true}, stu("a"));
   assert.equal(r.status, 200);
   await postJson("/student/assessment/device-check/log", {course: "app-a", camera: true, mic: true, fullscreen: true, network: true}, stu("a"));
   assert.equal((await one("SELECT COUNT(*) AS n FROM device_check_logs")).n, before + 1);
   assert.deepEqual(await one("SELECT camera_ok,mic_ok FROM device_check_logs"), {camera_ok: 1, mic_ok: 0});
   assert.equal((await postJson("/student/assessment/device-check/log", {course: "app-a", camera: true}, stu("b"))).status, 403);
   // the test page itself still loads for a student who skipped the check
   assert.match(await text("/student/assessment?course=app-d&day=1", stu("d")), /Day one test/);
  });

  await t.test("rate limiting: student submits and device check log enforce D1 limits", async () => {
   // Use an isolated RFC 5737 test IP so prior subtests' hits on 127.0.0.1 do not trip ipLimit=30 on Linux CI.
   const rlIp = {"cf-connecting-ip": "198.51.100.77"};
   const formFields = {intent: "makeup", course: "app-c", day: "1", kind: "extension", reason: "Need extra time for test"};
   for (let i = 0; i < 20; i++) {
    const res = await post("/student/academic/act", formFields, stu("c"), rlIp);
    assert.equal(res.status, 303, "student submit #" + (i + 1) + " should be allowed");
   }
   const blockedForm = await post("/student/academic/act", formFields, stu("c"), rlIp);
   assert.equal(blockedForm.status, 429);
   assert.equal(blockedForm.headers.get("retry-after"), "900");

   for (let i = 0; i < 15; i++) {
    const res = await postJson("/student/assessment/device-check/log", {course: "app-c", camera: true, mic: true, fullscreen: true, network: true}, stu("c"), rlIp);
    assert.equal(res.status, 200, "device check #" + (i + 1) + " should be allowed");
   }
   const blockedDevice = await postJson("/student/assessment/device-check/log", {course: "app-c", camera: true, mic: true, fullscreen: true, network: true}, stu("c"), rlIp);
   assert.equal(blockedDevice.status, 429);
   assert.equal(blockedDevice.headers.get("retry-after"), "900");
  });

 } finally {
  await mf.dispose();
 }
});
