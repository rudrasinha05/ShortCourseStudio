import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { Miniflare } from "miniflare";
import { scopedFetch } from "./helpers/scoped-fetch.mjs";

const O = "https://site.test";
const root = "dist/server";
const admin = { "oai-authenticated-user-id": "test-owner", "oai-authenticated-user-email": "owner@example.invalid" };
const student = { "oai-authenticated-user-id": "stu-uxb", "oai-authenticated-user-email": "uxb.student@example.invalid" };
const financeUser = { "oai-authenticated-user-id": "finance-staff", "oai-authenticated-user-email": "fin.uxb@example.invalid" };
const admissionsUser = { "oai-authenticated-user-id": "admissions", "oai-authenticated-user-email": "adm.uxb@example.invalid" };

const ref = (n) => "SCS-" + n.toString(16).toUpperCase().padStart(20, "0");

test("Admin UX-B: unified application view, disabled-with-reason, exception journeys, college IDs, bulk/delete scope, and permissions", async () => {
 const modules = ["index.js", ...(await readdir(root, { recursive: true })).filter(f => /\.m?js$/.test(f) && f !== "index.js")]
  .map(f => ({ type: "ESModule", path: root + "/" + f }));
 const mf = new Miniflare({
  modulesRoot: root,
  modules,
  compatibilityDate: "2026-05-15",
  compatibilityFlags: ["nodejs_compat"],
  d1Databases: ["DB"],
  r2Buckets: ["BUCKET"],
  bindings: {
   SITE_ADMIN_EMAIL: "owner@example.invalid",
   PAYMENTS_MODE: "live",
   RAZORPAY_KEY_ID: "rzp_live_synthetic",
   RAZORPAY_KEY_SECRET: "synthetic-key-secret",
   RAZORPAY_WEBHOOK_SECRET: "synthetic-webhook-secret",
  },
 });

 const req = (path, data = null, headers = admin) => scopedFetch(mf, O + path, {
  method: data ? "POST" : "GET",
  headers: { ...headers, ...(data ? { "content-type": "application/x-www-form-urlencoded", origin: O } : {}) },
  body: data ? new URLSearchParams(data).toString() : undefined,
  redirect: "manual",
 });
 const html = async (path, headers = admin) => {
  const r = await req(path, null, headers);
  assert.equal(r.status, 200, path);
  return r.text();
 };

 try {
  const db = await mf.getD1Database("DB");
  const bucket = await mf.getR2Bucket("BUCKET");
  for (const file of (await readdir("drizzle")).filter(p => p.endsWith(".sql")).sort()) {
   for (const stmt of (await readFile("drizzle/" + file, "utf8")).split("--> statement-breakpoint")) {
    if (stmt.trim()) await d1Run(db, stmt.trim());
   }
  }

  // Assign Finance and Admissions staff for permission & disabled-with-reason checks.
  await db.prepare("INSERT INTO admin_staff(email,role,active,updated_at) VALUES (?,?,1,?)").bind("fin.uxb@example.invalid", "finance", new Date().toISOString()).run();
  await db.prepare("INSERT INTO admin_staff(email,role,active,updated_at) VALUES (?,?,1,?)").bind("adm.uxb@example.invalid", "admissions", new Date().toISOString()).run();

  // Seed applications covering every exception and lifecycle state:
  // 1: Unaccepted & unpaid (wrong-mode test order on live checkout)
  // 2: Accepted & unpaid (awaiting online capture in live mode) -> will be resolved via offline payment -> attendance/cert
  // 3: Declined & paid (refund review needed)
  // 4: Enrolled with proctoring violations (terminated test) + open support request
  // 5: Unpaid & unaccepted deletable student (with CSV formula name to verify sanitization)
  const app1 = ref(1), app2 = ref(2), app3 = ref(3), app4 = ref(4), app5 = ref(5);
  const insertApp = (id, slug, name, email, review, payment, access, extra = {}) =>
   db.prepare(`INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,payment_state,class_access,order_id,payment_order_mode,payment_id,student_user_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .bind(id, "private-hash", slug, "batch-1", name, email, "Test Institute", new Date().toISOString(), 250000, review, payment, access, extra.orderId ?? null, extra.orderMode ?? null, extra.paymentId ?? null, extra.userId ?? null).run();

  await insertApp(app1, "c-by-horesh-sir", "Wrong Mode Student", "wrong@example.invalid", "submitted", "unpaid", 0, { orderId: "order_TestMode01", orderMode: "test" });
  await insertApp(app2, "python-for-data-analytics", "Awaiting Capture Student", "uxb.student@example.invalid", "accepted", "unpaid", 0, { orderId: "order_LiveAwait02", orderMode: "live", userId: "student:stu-uxb" });
  await insertApp(app3, "dbms", "Refund Due Student", "refund@example.invalid", "declined", "paid", 0, { orderId: "order_Refund03", orderMode: "live", paymentId: "pay_Refund03" });
  await insertApp(app4, "computer-networks", "Learning Exception Student", "uxb.student@example.invalid", "accepted", "paid", 1, { orderId: "order_Learn04", orderMode: "live", paymentId: "pay_Learn04", userId: "student:stu-uxb" });
  await insertApp(app5, "dbms", "=Formula Name", "deletable@example.invalid", "submitted", "unpaid", 0);

  await db.prepare("INSERT INTO assessment_attempts(application_id,slug,batch,day,answers,correct,total,score_percent,submitted_at,status,violations) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
   .bind(app4, "computer-networks", "batch-1", 1, "[0,1]", 1, 2, 50, Date.now(), "terminated", 3).run();
  await db.prepare("INSERT INTO applicant_support(id,application_id,type,message,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?)")
   .bind("11111111-1111-4111-8111-111111111111", app4, "payment", "Need receipt copy please.", "open", new Date().toISOString(), new Date().toISOString()).run();

  // 1. Overview surfaces all exception queues cleanly without breaking PR #76 Actionable queues.
  const overview = await html("/admin");
  assert.match(overview, /Actionable queues/);
  assert.match(overview, /Exception queues/);
  assert.match(overview, /Wrong-mode payment orders(?:<!-- -->)? \((?:<!-- -->)?1(?:<!-- -->)?\)/);
  assert.match(overview, /Awaiting online captures(?:<!-- -->)? \((?:<!-- -->)?2(?:<!-- -->)?\)/);
  assert.match(overview, /Declined paid refunds(?:<!-- -->)? \((?:<!-- -->)?1(?:<!-- -->)?\)/);
  assert.match(overview, /Learning &amp; test exceptions(?:<!-- -->)? \((?:<!-- -->)?1(?:<!-- -->)?\)/);
  assert.match(overview, /Open support requests(?:<!-- -->)? \((?:<!-- -->)?1(?:<!-- -->)?\)/);

  // 2. Unified per-application screen & disabled-with-reason checks on app1 (submitted + unpaid + wrong-mode).
  const detail1 = await html(`/admin?section=students&view=applications&application=${app1}`);
  assert.match(detail1, /Unified application status/);
  assert.match(detail1, /Review status<\/dt><dd>Submitted/);
  assert.match(detail1, /Payment status<\/dt><dd>Unpaid/);
  assert.match(detail1, /Class access<\/dt><dd>Not granted/);
  assert.match(detail1, /Wrong-mode payment order/);
  assert.match(detail1, /disabled=""[^>]*>Grant class access<\/button>/);
  assert.match(detail1, /Why disabled &amp; where to fix:/);
  assert.match(detail1, /disabled=""[^>]*>Save attendance and result<\/button>/);
  assert.match(detail1, /disabled=""[^>]*>Issue certificate<\/button>/);
  assert.match(detail1, /disabled=""[^>]*>Deletion unavailable \(protected records\)/);

  // Backend permission checks remain enforced even though UI explains disabled reasons.
  assert.equal((await req("/forms/admin/class-access", { id: app1, slug: "c-by-horesh-sir", grant: "yes" }, admin)).headers.get("location").includes("access-invalid"), true);
  assert.equal((await req("/forms/admin/control/learning", { id: app1, result: "passed" }, admin)).headers.get("location").includes("controlMessage=invalid"), true);
  assert.equal((await req("/forms/admin/control/certificate", { id: app1, operation: "issue" }, admin)).headers.get("location").includes("controlMessage=invalid"), true);
  assert.equal((await req("/forms/admin/class-access", { id: app2, slug: "python-for-data-analytics", grant: "yes" }, admissionsUser)).status, 403);
  assert.equal((await req("/forms/admin/class-access", { id: app2, slug: "python-for-data-analytics", grant: "yes" }, student)).status, 403);

  // Resolve wrong-mode order on app1 via /admin/payments/reset (blocked for finance staff, allowed for admin).
  assert.equal((await req("/admin/payments/reset", { id: app1, reason: "Wrong mode" }, financeUser)).status, 403);
  const staffFinanceWrongMode = await html("/staff?financeView=finance-ledger&financeCheck=wrong-mode", financeUser);
  assert.match(staffFinanceWrongMode, /Resetting wrong-mode order .* requires an Administrator/);
  assert.match(staffFinanceWrongMode, /disabled=""[^>]*>Reset payment order \(Admin only\)<\/button>/);

  const resetRes = await req("/admin/payments/reset", { id: app1, reason: "Reset test order", financeQ: app1 }, admin);
  assert.equal(resetRes.status, 303);
  assert.match(resetRes.headers.get("location"), /financeMessage=order-reset/);
  const app1AfterReset = await db.prepare("SELECT order_id, payment_order_mode FROM applications WHERE id=?").bind(app1).first();
  assert.equal(app1AfterReset.order_id, null);
  assert.equal(app1AfterReset.payment_order_mode, null);
  const detail1AfterReset = await html(`/admin?section=students&view=applications&application=${app1}`);
  assert.match(detail1AfterReset, /reset wrong-mode payment order/);
  assert.doesNotMatch(detail1AfterReset, /Wrong-mode payment order:/);

  // 3. Finance workspace filters + declined paid refund exception + offline payment resolution.
  const financeOverview = await html("/admin?section=finance");
  assert.match(financeOverview, /Wrong-mode payment orders: (?:<!-- -->)?0/);
  assert.match(financeOverview, /Online orders awaiting payment: (?:<!-- -->)?1/);
  assert.match(financeOverview, /Declined paid applications \(refund review\): (?:<!-- -->)?1/);

  const refundLedger = await html("/admin?section=finance&view=finance-ledger&financeCheck=refund-due");
  assert.match(refundLedger, new RegExp(app3));
  assert.match(refundLedger, /Refund review required: application declined after payment/);
  assert.match(refundLedger, /disabled=""[^>]*>Offline payment disabled<\/button>/);
  assert.doesNotMatch(refundLedger, /Refund Due Student/); // Never leak student names in Finance ledger

  const detail3 = await html(`/admin?section=students&view=applications&application=${app3}`);
  assert.match(detail3, /Refund review required:/);
  assert.match(detail3, /disabled=""[^>]*>Record verified offline payment<\/button>/);

  // Resolve awaiting capture app2 via verified offline payment & verify outcome.
  const awaitingApps = await html("/admin?section=students&view=applications&exception=awaiting");
  assert.match(awaitingApps, new RegExp(app2));
  assert.match(awaitingApps, /disabled=""[^>]*>Download page as CSV<\/button>/);
  const offlineRes = await req("/forms/admin/control/offline-payment", {
   slug: "python-for-data-analytics", id: app2, reference: "UXB-CASH-02", amount: "2500", returnApplication: app2,
  }, financeUser);
  assert.equal(offlineRes.status, 303);
  const app2Row = await db.prepare("SELECT payment_state, class_access, review_state FROM applications WHERE id=?").bind(app2).first();
  assert.deepEqual(app2Row, { payment_state: "paid", class_access: 1, review_state: "accepted" });

  // Enrolled app2 with pending result has Issue certificate disabled with reason until Result=Passed.
  const detail2Pending = await html(`/admin?section=students&view=applications&application=${app2}`);
  assert.match(detail2Pending, /Class access<\/dt><dd>Granted \(Enrolled\)/);
  assert.match(detail2Pending, /disabled=""[^>]*>Issue certificate<\/button>/);
  assert.match(detail2Pending, /Result is currently <strong>pending<\/strong>/);

  // 4. Learning exception + Support request + Attendance + Certificate issue & revoke on app4.
  const learningQueue = await html("/admin?section=students&view=applications&exception=learning");
  assert.match(learningQueue, new RegExp(app4));
  assert.match(learningQueue, /Learning\/test alert/);

  const detail4 = await html(`/admin?section=students&view=applications&application=${app4}`);
  assert.match(detail4, /Day (?:<!-- -->)?1(?:<!-- -->)?: (?:<!-- -->)?1(?:<!-- -->)?\/(?:<!-- -->)?2(?:<!-- -->)? \((?:<!-- -->)?50(?:<!-- -->)?%\)/);
  assert.match(detail4, /Proctoring violations: (?:<!-- -->)?3/);
  assert.match(detail4, /Need receipt copy please\./);

  // Reset Day 1 test attempt -> verify attempt deleted and exception cleared.
  const resetAttemptRes = await req("/forms/admin/control/assessment-reset", {
   slug: "computer-networks", id: app4, day: "1", returnApplication: app4,
  }, admin);
  assert.equal(resetAttemptRes.status, 303);
  assert.match(resetAttemptRes.headers.get("location"), new RegExp(`application=${app4}`));
  assert.equal(await db.prepare("SELECT 1 FROM assessment_attempts WHERE application_id=?").bind(app4).first(), null);

  // Reply to open support request -> verify resolved.
  const supportRes = await req("/forms/admin/control/support", {
   id: "11111111-1111-4111-8111-111111111111", response: "Receipt sent to your Student Portal.", status: "resolved",
  }, admissionsUser);
  assert.equal(supportRes.status, 303);
  const detail4Support = await html(`/admin?section=students&view=applications&application=${app4}`);
  assert.match(detail4Support, /0(?:<!-- -->)? open · (?:<!-- -->)?1(?:<!-- -->)? total/);
  assert.match(detail4Support, /Receipt sent to your Student Portal\./);

  // Record attendance + passed result -> issue certificate -> revoke certificate -> verify audit & public verification.
  await req("/forms/admin/control/learning", { id: app4, present1: "yes", present2: "yes", score: "92", result: "passed", returnApplication: app4 }, admin);
  const detail4ReadyCert = await html(`/admin?section=students&view=applications&application=${app4}`);
  assert.match(detail4ReadyCert, /Ready for certificate issue/);
  await req("/forms/admin/control/certificate", { id: app4, operation: "issue", returnApplication: app4 }, admin);
  const certRow = await db.prepare("SELECT certificate_id FROM learning_records WHERE application_id=?").bind(app4).first();
  assert.ok(certRow?.certificate_id);
  const detail4Issued = await html(`/admin?section=students&view=applications&application=${app4}`);
  assert.match(detail4Issued, new RegExp(certRow.certificate_id));
  await req("/forms/admin/control/certificate", { id: app4, operation: "revoke", returnApplication: app4 }, admin);
  const detail4Revoked = await html(`/admin?section=students&view=applications&application=${app4}`);
  assert.match(detail4Revoked, /Previous certificate revoked/);
  assert.match(detail4Revoked, /revoke certificate/);

  // 5. Directory, CSV formula escaping, Bulk scope attributes, Student Delete disabled-with-reason vs allowed scope.
  const roster = await html("/admin?section=students&view=roster");
  assert.match(roster, /data-protected="yes"/);
  assert.match(roster, /Protected \(view why\)/);
  assert.match(roster, /Delete student/);
  const csvExport = await html("/forms/admin/export?reference=" + app5);
  assert.match(csvExport, /"'=Formula Name"/);

  const protectedProfile = await html(`/admin?section=students&view=roster&student=${app3}`);
  assert.match(protectedProfile, /disabled=""[^>]*>Delete student unavailable<\/button>/);
  const protectedDeletePage = await html(`/admin/students/delete?application=${app3}`);
  assert.match(protectedDeletePage, /disabled=""[^>]*>Deletion blocked \(protected records\)<\/button>/);
  assert.doesNotMatch(protectedDeletePage, /Permanently delete student/);
  assert.match(protectedDeletePage, /Scope of records for (?:<!-- -->)?refund@example\.invalid/);

  const deletableDeletePage = await html(`/admin/students/delete?application=${app5}`);
  assert.match(deletableDeletePage, /Scope of records for (?:<!-- -->)?deletable@example\.invalid/);
  assert.match(deletableDeletePage, /Permanently delete student/);

  // 6. College ID verification: filter tabs, search, disabled buttons with reason on non-pending IDs, and 409/403 enforcement.
  const cidVerified = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
  const cidPending = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
  await db.prepare("INSERT INTO student_accounts(id,username,email,full_name,password,created_at) VALUES (?,?,?,?,?,?)")
   .bind(cidVerified, "cidver", "cid.ver@glbajaj.invalid", "Verified GLB Student", "hash", Date.now()).run();
  await db.prepare("INSERT INTO student_accounts(id,username,email,full_name,password,created_at) VALUES (?,?,?,?,?,?)")
   .bind(cidPending, "cidpen", "cid.pen@glbajaj.invalid", "Pending GLB Student", "hash", Date.now()).run();
  await bucket.put(`college-ids/${cidVerified}/id.png`, new Uint8Array([1, 2, 3]), { httpMetadata: { contentType: "image/png" } });
  await bucket.put(`college-ids/${cidPending}/id.png`, new Uint8Array([1, 2, 3]), { httpMetadata: { contentType: "image/png" } });
  const nowIso = new Date().toISOString();
  await db.prepare("INSERT INTO student_onboarding(student_id,college_type,college_name,programme,academic_year,college_id_key,id_status,completed_at,reviewed_at) VALUES (?,?,?,?,?,?,?,?,?)")
   .bind(cidVerified, "glbajaj", "GL Bajaj", "B.Tech CSE", "3", `college-ids/${cidVerified}/id.png`, "verified", nowIso, nowIso).run();
  await db.prepare("INSERT INTO student_onboarding(student_id,college_type,college_name,programme,academic_year,college_id_key,id_status,completed_at) VALUES (?,?,?,?,?,?,?,?)")
   .bind(cidPending, "glbajaj", "GL Bajaj", "MCA", "2", `college-ids/${cidPending}/id.png`, "pending", nowIso).run();

  const cidAll = await html("/admin/college-ids");
  assert.match(cidAll, /Pending \(1\)/);
  assert.match(cidAll, /Verified \(1\)/);
  assert.match(cidAll, /disabled=""[^>]*>Approve verified ID<\/button>/);
  assert.match(cidAll, /This ID is already (?:<!-- -->)?verified/);

  const cidFilterPending = await html("/admin/college-ids?filter=pending");
  assert.match(cidFilterPending, /Pending GLB Student/);
  assert.doesNotMatch(cidFilterPending, /Verified GLB Student/);

  assert.equal((await req(`/admin/college-ids/${cidVerified}`, { decision: "reject" }, admin)).status, 409);
  assert.equal((await req(`/admin/college-ids/${cidPending}`, { decision: "verify" }, financeUser)).status, 403);
  const cidApprove = await req(`/admin/college-ids/${cidPending}`, { decision: "verify" }, admin);
  assert.equal(cidApprove.status, 303);
  assert.equal(cidApprove.headers.get("location"), "/admin/college-ids?status=verified");
  const cidNoticeHtml = await html("/admin/college-ids?status=verified");
  assert.match(cidNoticeHtml, /College ID marked as verified/);
 } finally {
  await mf.dispose();
 }
});

async function d1Run(db, sql) {
 await db.prepare(sql).run();
}
