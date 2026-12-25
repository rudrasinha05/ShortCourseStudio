import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFile, readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";

const O = "https://site.test";
const root = "dist/server";
const owner = {"oai-authenticated-user-id": "test-owner", "oai-authenticated-user-email": "owner@example.invalid"};
const stu = {"oai-authenticated-user-id": "stu-a", "oai-authenticated-user-email": "a@example.invalid"};
const staffAcademic = {"oai-authenticated-user-id": "academic-staff", "oai-authenticated-user-email": "academic@example.invalid"};
const staffAdmissions = {"oai-authenticated-user-id": "admissions-staff", "oai-authenticated-user-email": "admissions@example.invalid"};
const SLUG = "dbms";
const BATCH = "batch-1";

test("swarm4 admin & staff missing screens: /status, handover, proctoring, refunds, chargebacks, postpone, insights", async (t) => {
 const modules = [
  "index.js",
  ...(await readdir(root, {recursive: true})).filter((p) => /\.m?js$/.test(p) && p !== "index.js"),
 ].map((p) => ({type: "ESModule", path: root + "/" + p}));
 const mf = new Miniflare({
  modulesRoot: root,
  modules,
  compatibilityDate: "2026-05-15",
  compatibilityFlags: ["nodejs_compat"],
  d1Databases: ["DB"],
  r2Buckets: ["BUCKET"],
  bindings: {SITE_ADMIN_EMAIL: "owner@example.invalid"},
 });
 const req = (path, headers = {}, opts = {}) =>
  scopedFetch(mf, O + path, {redirect: "manual", ...opts, headers: {...headers, ...opts.headers}});
 const get = (path, headers) => req(path, headers);
 const text = async (path, headers) =>
  (await (await get(path, headers)).text())
   .replace(/<!--.*?-->/g, "")
   .replace(/<script[\s\S]*?<\/script>/g, "")
   .replace(/<style[\s\S]*?<\/style>/g, "");
 const post = (path, fields, headers, extra = {}) =>
  req(path, headers, {
   method: "POST",
   headers: {"content-type": "application/x-www-form-urlencoded", origin: O, ...extra},
   body: new URLSearchParams(fields),
  });

 try {
  const db = await mf.getD1Database("DB");
  for (const file of (await readdir("drizzle")).filter((x) => x.endsWith(".sql")).sort()) {
   for (const sql of (await readFile("drizzle/" + file, "utf8")).split("--> statement-breakpoint")) {
    if (sql.trim()) await db.prepare(sql.trim()).run();
   }
  }
 await seedFixtureCourses(db);
  const run = (sql, ...args) => db.prepare(sql).bind(...args).run();
  const one = (sql, ...args) => db.prepare(sql).bind(...args).first();
  const setFlags = (on) =>
   run(
    "INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    JSON.stringify(Object.fromEntries(on.map((n) => [n, true]))),
    "now",
   );
  const now = new Date().toISOString();

  await run("INSERT INTO course_settings(slug,batch,status,schedule,mode) VALUES(?,?,'open','Starts 15 December 2026 at 6:00 PM IST','Online')", SLUG, BATCH);
  await run("INSERT INTO admin_staff(email,role,active,updated_at) VALUES(?,?,1,?)", "academic@example.invalid", "academic", now);
  await run("INSERT INTO admin_staff(email,role,active,updated_at) VALUES(?,?,1,?)", "admissions@example.invalid", "admissions", now);
  await run(
   "INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,payment_state,payment_id,class_access,student_user_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
   "SCS-AAAAAAAAAAAAAAAAAAAA", "h-a", SLUG, BATCH, "Student A", "a@example.invalid", "College", now, 250000, "accepted", "paid", "pay_TEST12345678", 1, "stu-a",
  );
  await run(
   "INSERT INTO assessment_attempts(application_id,slug,batch,day,answers,correct,total,score_percent,submitted_at,status,violations) VALUES(?,?,?,1,'[0,1,2]',2,3,67,1,'submitted',2)",
   "SCS-AAAAAAAAAAAAAAAAAAAA", SLUG, BATCH,
  );
  await run(
   "INSERT INTO payment_refunds(id,application_id,payment_id,amount,kind,status,reason,requested_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
   "rfnd_TEST1", "SCS-AAAAAAAAAAAAAAAAAAAA", "pay_TEST12345678", 125000, "standard", "requested", "Withdrew before start", "owner@example.invalid", now, now,
  );
  await run(
   "INSERT INTO payment_disputes(id,application_id,payment_id,gateway_dispute_id,status,access_paused,notes,opened_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",
   "disp_TEST1", "SCS-AAAAAAAAAAAAAAAAAAAA", "pay_TEST12345678", "disp_GW12345", "open", 1, "", now, now,
  );

  await t.test("24_V_Status: /status reads real site_controls pause & announcement", async () => {
   const normal = await text("/status");
   assert.match(normal, /All systems running/);
   assert.match(normal, /System status/);

   await run("INSERT INTO site_controls(id,intake_paused,announcement) VALUES(1,1,?) ON CONFLICT(id) DO UPDATE SET intake_paused=excluded.intake_paused,announcement=excluded.announcement", "Scheduled maintenance until 8 PM IST.");
   const paused = await text("/status");
   assert.match(paused, /We will be back soon/);
   assert.match(paused, /Paused for update/);
   assert.match(paused, /Scheduled maintenance until 8 PM IST\./);

   await run("UPDATE site_controls SET intake_paused=0,announcement='' WHERE id=1");
  });

  await t.test("flags OFF: new routes and actions return 404 and hide UI", async () => {
   await setFlags([]);
   assert.equal((await get("/staff/handover", staffAcademic)).status, 404);
   assert.equal((await post("/staff/handover/save", {note: "Shift note"}, staffAcademic)).status, 404);
   assert.equal((await get("/staff/proctoring", staffAcademic)).status, 404);
   assert.equal((await post("/staff/proctoring/act", {intent: "flag-open", application: "SCS-AAAAAAAAAAAAAAAAAAAA", day: "1"}, staffAcademic)).status, 404);
   assert.equal((await get("/admin/payments/refunds", owner)).status, 404);
   assert.equal((await get("/admin/payments/chargebacks", owner)).status, 404);
   assert.equal((await get("/admin/batch-ops", owner)).status, 404);
   assert.equal((await get("/admin/reports", owner)).status, 404);
   const staffHome = await text("/staff", staffAcademic);
   assert.doesNotMatch(staffHome, /Handover note for the next shift|Proctoring flags queue/);
  });

  await setFlags(["staff_handover", "proctoring_review", "refund_flow", "chargeback_dispute", "batch_postpone_cancel", "reports_insights"]);

  await t.test("06_StaffToday shift handover: role gate, CSRF, save & audit log", async () => {
   // Wrong role rejected
   assert.equal((await post("/staff/handover/save", {note: "Student trying to post"}, stu)).status, 403);
   assert.equal((await post("/staff/handover/save", {note: "Unauth trying to post"}, {})).status, 403);
   // Cross-site CSRF rejected
   assert.equal((await post("/staff/handover/save", {note: "Cross-site attempt"}, staffAcademic, {origin: "https://evil.test", "sec-fetch-site": "cross-site"})).status, 403);
   // Happy path: academic staff saves note
   const res = await post("/staff/handover/save", {note: "Waiting on gateway settlement for Dev M.", shiftLabel: "Friday morning shift", returnTo: "/staff/handover"}, staffAcademic);
   assert.equal(res.status, 303);
   assert.equal(res.headers.get("location"), "/staff/handover?handover=saved");
   // Verify persisted row + audit log
   const saved = await one("SELECT shift_label,note,author_email,author_role FROM staff_handover_notes LIMIT 1");
   assert.equal(saved.note, "Waiting on gateway settlement for Dev M.");
   assert.equal(saved.author_email, "academic@example.invalid");
   assert.equal(saved.author_role, "academic");
   const auditRow = await one("SELECT actor,action,target FROM admin_audit WHERE action='add shift handover note' ORDER BY id DESC LIMIT 1");
   assert.equal(auditRow.actor, "academic@example.invalid");
   assert.match(auditRow.target, /^staff-handover:ho_/);
   // Visible on /staff/handover and /staff
   assert.match(await text("/staff/handover", staffAcademic), /Waiting on gateway settlement for Dev M\./);
   assert.match(await text("/staff", staffAcademic), /Handover note for the next shift/);
   // Admin can also view and post
   const adminRes = await post("/staff/handover/save", {note: "Admin evening note"}, owner);
   assert.equal(adminRes.status, 303);
   // Double-submit within 60s deduplicates instead of inserting duplicate row
   const dupRes = await post("/staff/handover/save", {note: "Admin evening note"}, owner);
   assert.equal(dupRes.status, 303);
   const dupCount = await one("SELECT COUNT(*) AS n FROM staff_handover_notes WHERE note='Admin evening note'");
   assert.equal(dupCount.n, 1);
   // Lifecycle endpoint rejects Origin: null + Sec-Fetch-Site: same-origin + Sec-Fetch-Mode: cors
   const nullOriginRes = await post("/admin/payments/lifecycle?op=dispute-note", {dispute: "disp_TEST1", note: "Blocked"}, owner, {origin: "null", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors"});
   assert.equal(nullOriginRes.status, 403);
  });

  await t.test("53_T_Flags /staff/proctoring: role gate, CSRF, open & decide + audit log", async () => {
   // Wrong roles rejected
   assert.equal((await post("/staff/proctoring/act", {intent: "flag-open", application: "SCS-AAAAAAAAAAAAAAAAAAAA", day: "1"}, stu)).status, 403);
   assert.equal((await post("/staff/proctoring/act", {intent: "flag-open", application: "SCS-AAAAAAAAAAAAAAAAAAAA", day: "1"}, staffAdmissions)).status, 403);
   // CSRF rejected
   assert.equal((await post("/staff/proctoring/act", {intent: "flag-open", application: "SCS-AAAAAAAAAAAAAAAAAAAA", day: "1"}, staffAcademic, {origin: "https://evil.test", "sec-fetch-site": "cross-site"})).status, 403);
   // Page shows flagged test
   const beforePage = await text("/staff/proctoring", staffAcademic);
   assert.match(beforePage, /Proctoring flags/);
   assert.match(beforePage, /Student A/);
   // Staff opens flag review
   const openRes = await post("/staff/proctoring/act", {intent: "flag-open", application: "SCS-AAAAAAAAAAAAAAAAAAAA", day: "1"}, staffAcademic);
   assert.equal(openRes.status, 303);
   assert.equal(openRes.headers.get("location"), "/staff/proctoring?notice=saved");
   const review = await one("SELECT id,status FROM proctoring_flag_reviews WHERE application_id='SCS-AAAAAAAAAAAAAAAAAAAA' AND day=1");
   assert.equal(review.status, "pending");
   // Admin decides review via /staff/proctoring/act
   const decideRes = await post("/staff/proctoring/act", {intent: "flag-decide", id: review.id, decision: "cleared", note: "Verified webcam disconnect"}, owner);
   assert.equal(decideRes.status, 303);
   assert.equal(decideRes.headers.get("location"), "/staff/proctoring?notice=saved");
   const updated = await one("SELECT status,reviewer_note FROM proctoring_flag_reviews WHERE id=?", review.id);
   assert.equal(updated.status, "cleared");
   const auditRow = await one("SELECT actor,action,next FROM admin_audit WHERE action='decide proctoring review' ORDER BY id DESC LIMIT 1");
   assert.equal(auditRow.actor, "owner@example.invalid");
   assert.equal(auditRow.next, "cleared");
  });

  await t.test("15_AdminRefunds, 62_A_Chargeback, 66_A_Postpone, 70_A_Insights: Kaksha views & backend wiring", async () => {
   // Wrong role blocked on admin-only payment pages & actions
   assert.equal((await get("/admin/payments/refunds", staffAcademic)).status, 307);
   assert.equal((await get("/admin/payments/chargebacks", staffAcademic)).status, 307);
   assert.equal((await post("/admin/payments/lifecycle?op=refund-approve", {refund: "rfnd_TEST1"}, staffAcademic)).status, 403);

   // 15_AdminRefunds: dedicated route + ?section=finance&view=refunds
   const refundsHtml = await text("/admin/payments/refunds", owner);
   assert.match(refundsHtml, /Refunds/);
   assert.match(refundsHtml, /Needs approval/);
   assert.match(refundsHtml, /Withdrew before start/);
   const financeRefundsHtml = await text("/admin?section=finance&view=refunds", owner);
   assert.match(financeRefundsHtml, /Only an admin can approve/);

   const approveRes = await post("/admin/payments/lifecycle?op=refund-approve", {refund: "rfnd_TEST1", returnTo: "/admin/payments/refunds"}, owner);
   assert.equal(approveRes.status, 303);
   assert.equal(approveRes.headers.get("location"), "/admin/payments/refunds?financeMessage=case-saved");
   assert.equal((await one("SELECT status FROM payment_refunds WHERE id='rfnd_TEST1'")).status, "pending");

   // 62_A_Chargeback: dedicated route + ?section=finance&view=chargebacks
   const cbHtml = await text("/admin/payments/chargebacks", owner);
   assert.match(cbHtml, /Chargeback cases/);
   assert.match(cbHtml, /Evidence ready/);
   assert.match(cbHtml, /disp_GW12345/);
   const cbRes = await post("/admin/payments/lifecycle?op=dispute-note", {dispute: "disp_TEST1", note: "Uploaded receipt and attendance", status: "evidence_submitted", returnTo: "/admin/payments/chargebacks"}, owner);
   assert.equal(cbRes.status, 303);
   assert.equal(cbRes.headers.get("location"), "/admin/payments/chargebacks?financeMessage=case-saved");
   assert.equal((await one("SELECT status FROM payment_disputes WHERE id='disp_TEST1'")).status, "evidence_submitted");

   // 66_A_Postpone: /admin/batch-ops Kaksha layout
   const batchOpsHtml = await text("/admin/batch-ops", owner);
   assert.match(batchOpsHtml, /Postpone or cancel a batch/);
   assert.match(batchOpsHtml, /What students can choose/);

   // 70_A_Insights: /admin/reports Kaksha insights
   const reportsHtml = await text("/admin/reports", owner);
   assert.match(reportsHtml, /Where people drop off/);
   assert.match(reportsHtml, /Seats and ratings/);
  });
 } finally {
  await mf.dispose();
 }
});
