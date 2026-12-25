import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { Miniflare, createFetchMock } from "miniflare";
import { scopedFetch } from "./helpers/scoped-fetch.mjs";

const root = "dist/server";
const origin = "https://site.test";
const json = { "content-type": "application/json" };
const keySecret = "synthetic-key-secret";
const webhookSecret = "synthetic-webhook-secret";
const admin = {
 "oai-authenticated-user-id": "test-owner",
 "oai-authenticated-user-email": "owner@example.invalid",
};
const hmac = (value, secret) => createHmac("sha256", secret).update(value).digest("hex");

async function loadModules() {
 return ["index.js", ...(await readdir(root, { recursive: true })).filter(f => /\.m?js$/.test(f) && f !== "index.js")]
  .map(path => ({ type: "ESModule", path: root + "/" + path }));
}

async function migrate(db) {
 for (const f of (await readdir("drizzle")).filter(x => x.endsWith(".sql")).sort()) {
  for (const s of (await readFile("drizzle/" + f, "utf8")).split("--> statement-breakpoint")) {
   if (s.trim()) await db.prepare(s.trim()).run();
  }
 }
 await seedFixtureCourses(db,{cOpen:false});
}

async function createAppAndBilling(request, db, student, slug, email) {
 const created = await request("/api/applications", {
  method: "POST",
  headers: { ...json, ...student },
  body: JSON.stringify({ slug, name: "Prod Tester", email, college: "External Institute", consent: true }),
 });
 assert.equal(created.status, 201, await created.clone().text());
 const { id, token } = await created.json();
 const cookie = `scs_application=${id}.${token}`;
 const savedBilling = await request("/apply/billing/save", {
  method: "POST",
  headers: { cookie, "Content-Type": "application/x-www-form-urlencoded", Origin: origin },
  body: new URLSearchParams({
   ref: id, consent: "yes", privacy_version: "2026-12-02",
   name: "Prod Tester", addressLine: "42 Park Avenue", addressExtra: "",
   city: "Greater Noida", state: "Uttar Pradesh", pin: "201310",
  }),
 });
 assert.equal(savedBilling.headers.get("Location"), "/apply/payment?ref=" + id);
 const row = await db.prepare("SELECT amount FROM applications WHERE id=?").bind(id).first();
 return { id, token, cookie, ref: { id, token }, amount: row.amount };
}

test("production payment lifecycle, duplicate/failed/refund/offline, test_paid live isolation, wrong-mode reset", async () => {
 const modules = await loadModules();
 const fetchMock = createFetchMock();
 fetchMock.disableNetConnect();
 const provider = fetchMock.get("https://api.razorpay.com");
 const mf = new Miniflare({
  modulesRoot: root,
  modules,
  compatibilityDate: "2026-05-15",
  compatibilityFlags: ["nodejs_compat"],
  d1Databases: ["DB"],
  fetchMock,
  bindings: {
   SITE_ADMIN_EMAIL: "owner@example.invalid",
   PAYMENTS_MODE: "live",
   RAZORPAY_KEY_ID: "rzp_live_synthetic",
   RAZORPAY_KEY_SECRET: keySecret,
   RAZORPAY_WEBHOOK_SECRET: webhookSecret,
  },
 });

 try {
  const db = await mf.getD1Database("DB");
  await migrate(db);
  for (const slug of ["c-by-horesh-sir", "python-for-data-analytics"]) {
   await db.prepare("INSERT INTO course_settings (slug, batch, status, schedule, mode) VALUES (?,?,?,?,?)")
    .bind(slug, "batch-1", "open", "20 December 2026, 8 pm IST", "Online").run();
  }
  const request = (path, options = {}) => scopedFetch(mf, origin + path, { redirect: "manual", ...options });
  const studentA = { "oai-authenticated-user-id": "prod-stu-a", "oai-authenticated-user-email": "proda@example.invalid" };
  const studentB = { "oai-authenticated-user-id": "prod-stu-b", "oai-authenticated-user-email": "prodb@example.invalid" };
  const studentC = { "oai-authenticated-user-id": "prod-stu-c", "oai-authenticated-user-email": "prodc@example.invalid" };
  const studentD = { "oai-authenticated-user-id": "prod-stu-d", "oai-authenticated-user-email": "prodd@example.invalid" };

  // 1. Order creation, failed/pending payment, signature verify, duplicate capture
  const appA = await createAppAndBilling(request, db, studentA, "c-by-horesh-sir", "proda@example.invalid");
  const orderA = "order_LiveProdA1", payA = "pay_LiveProdA1";
  provider.intercept({ path: "/v1/orders", method: "POST" }).reply(200, { id: orderA, amount: appA.amount, currency: "INR", status: "created" }, { headers: json });
  const orderResp1 = await request("/api/payments/order", { method: "POST", headers: json, body: JSON.stringify(appA.ref) });
  assert.equal(orderResp1.status, 200);
  const orderJson1 = await orderResp1.json();
  assert.equal(orderJson1.orderId, orderA);
  assert.equal(orderJson1.mode, "live");
  assert.equal((await db.prepare("SELECT payment_order_mode FROM applications WHERE id=?").bind(appA.id).first()).payment_order_mode, "live");
  // Idempotent order creation returns existing order without hitting Razorpay again.
  const orderResp2 = await request("/api/payments/order", { method: "POST", headers: json, body: JSON.stringify(appA.ref) });
  assert.equal((await orderResp2.json()).orderId, orderA);

  // Failed reconcile & bad signature
  provider.intercept({ path: `/v1/orders/${orderA}/payments`, method: "GET" })
   .reply(200, { items: [{ id: payA, order_id: orderA, amount: appA.amount, currency: "INR", status: "failed" }] }, { headers: json });
  assert.equal((await (await request("/api/payments/reconcile", { method: "POST", headers: json, body: JSON.stringify(appA.ref) })).json()).paymentState, "unpaid");
  assert.equal((await request("/api/payments/verify", {
   method: "POST", headers: json,
   body: JSON.stringify({ ...appA.ref, razorpay_order_id: orderA, razorpay_payment_id: payA, razorpay_signature: "0".repeat(64) }),
  })).status, 400);

  // Valid signature verify with captured payment
  provider.intercept({ path: `/v1/payments/${payA}`, method: "GET" })
   .reply(200, { id: payA, order_id: orderA, amount: appA.amount, currency: "INR", status: "captured" }, { headers: json });
  const verified = await request("/api/payments/verify", {
   method: "POST", headers: json,
   body: JSON.stringify({ ...appA.ref, razorpay_order_id: orderA, razorpay_payment_id: payA, razorpay_signature: hmac(`${orderA}|${payA}`, keySecret) }),
  });
  assert.equal(verified.status, 200);
  assert.equal((await verified.json()).paymentState, "paid");

  // Duplicate verify & duplicate payment with a different payment_id via webhook
  const dupVerify = await request("/api/payments/verify", {
   method: "POST", headers: json,
   body: JSON.stringify({ ...appA.ref, razorpay_order_id: orderA, razorpay_payment_id: payA, razorpay_signature: hmac(`${orderA}|${payA}`, keySecret) }),
  });
  assert.equal((await dupVerify.json()).paymentState, "paid");
  const dupHookSame = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: payA, order_id: orderA, amount: appA.amount, currency: "INR", status: "captured" } } } });
  assert.equal((await request("/api/payments/webhook", { method: "POST", headers: { ...json, "x-razorpay-signature": hmac(dupHookSame, webhookSecret) }, body: dupHookSame })).status, 200);
  const dupHookOther = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_LiveDupOther", order_id: orderA, amount: appA.amount, currency: "INR", status: "captured" } } } });
  assert.equal((await request("/api/payments/webhook", { method: "POST", headers: { ...json, "x-razorpay-signature": hmac(dupHookOther, webhookSecret) }, body: dupHookOther })).status, 409);

  // 2. Webhook capture + partial refund + full refund
  const appB = await createAppAndBilling(request, db, studentB, "python-for-data-analytics", "prodb@example.invalid");
  const orderB = "order_LiveProdB1", payB = "pay_LiveProdB1";
  provider.intercept({ path: "/v1/orders", method: "POST" }).reply(200, { id: orderB, amount: appB.amount, currency: "INR", status: "created" }, { headers: json });
  assert.equal((await request("/api/payments/order", { method: "POST", headers: json, body: JSON.stringify(appB.ref) })).status, 200);
  const hookB = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: payB, order_id: orderB, amount: appB.amount, currency: "INR", status: "captured" } } } });
  assert.equal((await request("/api/payments/webhook", { method: "POST", headers: { ...json, "x-razorpay-signature": hmac(hookB, webhookSecret) }, body: hookB })).status, 200);
  assert.equal((await db.prepare("SELECT payment_state, class_access FROM applications WHERE id=?").bind(appB.id).first()).class_access, 1);

  // Partial refund keeps access and paid state
  const partialRefund = JSON.stringify({ event: "refund.processed", payload: { refund: { entity: { id: "rfnd_Part1", payment_id: payB, amount: 5000, currency: "INR", status: "processed" } } } });
  assert.equal((await request("/api/payments/webhook", { method: "POST", headers: { ...json, "x-razorpay-signature": hmac(partialRefund, webhookSecret) }, body: partialRefund })).status, 200);
  assert.equal((await db.prepare("SELECT payment_state, class_access FROM applications WHERE id=?").bind(appB.id).first()).payment_state, "paid");
  assert.equal((await db.prepare("SELECT payment_state, class_access FROM applications WHERE id=?").bind(appB.id).first()).class_access, 1);

  // Full refund ends access and marks refunded
  const fullRefund = JSON.stringify({ event: "refund.processed", payload: { refund: { entity: { id: "rfnd_Full1", payment_id: payB, amount: appB.amount, currency: "INR", status: "processed" } } } });
  assert.equal((await request("/api/payments/webhook", { method: "POST", headers: { ...json, "x-razorpay-signature": hmac(fullRefund, webhookSecret) }, body: fullRefund })).status, 200);
  const refundedB = await db.prepare("SELECT payment_state, class_access FROM applications WHERE id=?").bind(appB.id).first();
  assert.equal(refundedB.payment_state, "refunded");
  assert.equal(refundedB.class_access, 0);

  // 3. Reconcile + Offline payment
  const appC = await createAppAndBilling(request, db, studentC, "python-for-data-analytics", "prodc@example.invalid");
  const orderC = "order_LiveProdC1", payC = "pay_LiveProdC1";
  provider.intercept({ path: "/v1/orders", method: "POST" }).reply(200, { id: orderC, amount: appC.amount, currency: "INR", status: "created" }, { headers: json });
  assert.equal((await request("/api/payments/order", { method: "POST", headers: json, body: JSON.stringify(appC.ref) })).status, 200);
  provider.intercept({ path: `/v1/orders/${orderC}/payments`, method: "GET" })
   .reply(200, { items: [{ id: payC, order_id: orderC, amount: appC.amount, currency: "INR", status: "captured" }] }, { headers: json });
  const reconciled = await request("/api/payments/reconcile", { method: "POST", headers: json, body: JSON.stringify(appC.ref) });
  assert.equal((await reconciled.json()).paymentState, "paid");

  const appD = await createAppAndBilling(request, db, studentD, "python-for-data-analytics", "prodd@example.invalid");
  const offlineRes = await request("/forms/admin/control/offline-payment", {
   method: "POST",
   headers: { ...admin, "Content-Type": "application/x-www-form-urlencoded", Origin: origin },
   body: new URLSearchParams({ id: appD.id, reference: "OFFLINE-PROD-01", amount: String(appD.amount / 100) }).toString(),
  });
  assert.match(offlineRes.headers.get("Location"), /controlMessage=saved/);
  assert.equal((await db.prepare("SELECT payment_state, class_access FROM applications WHERE id=?").bind(appD.id).first()).payment_state, "paid");

  // 4. test_paid NEVER grants live access when PAYMENTS_MODE=live
  const testPaidId = "SCS-11111111111111111101";
  const testStudent = { "oai-authenticated-user-id": "prod-stu-testonly", "oai-authenticated-user-email": "testonly@example.invalid" };
  await db.prepare(`INSERT INTO applications
   (id,token_hash,slug,batch,name,email,college,created_at,amount,order_id,payment_order_mode,payment_id,payment_state,review_state,class_access,student_user_id)
   VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
   .bind(testPaidId, hmac("", "unused"), "c-by-horesh-sir", "batch-1", "Test Capture", "testonly@example.invalid", "External", new Date().toISOString(), 250000, "order_TestCap01", "test", "pay_TestCap01", "test_paid", "accepted", 1, testStudent["oai-authenticated-user-id"])
   .run();
  const statusCheck = await request("/api/applications/status", {
   method: "POST",
   headers: { ...json, ...testStudent },
   body: JSON.stringify({ id: testPaidId }),
  });
  assert.equal(statusCheck.status, 200);
  assert.equal((await statusCheck.json()).enrolled, false);
  const studentHome = await (await request("/student", { headers: testStudent })).text();
  assert.match(studentHome, /<span>Enrolled courses<\/span><strong>0<\/strong>/);

  // A webhook capture for a test-mode order on a live site must NOT mark it paid or grant access.
  const wrongWebhookOrder = "SCS-11111111111111111102";
  await db.prepare(`INSERT INTO applications
   (id,token_hash,slug,batch,name,email,college,created_at,amount,order_id,payment_order_mode,payment_state)
   VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
   .bind(wrongWebhookOrder, "0".repeat(64), "python-for-data-analytics", "batch-1", "Test Order", "wronghook@example.invalid", "External", new Date().toISOString(), 175050, "order_TestHook01", "test", "unpaid")
   .run();
  const wrongHookPayload = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_TestHook01", order_id: "order_TestHook01", amount: 175050, currency: "INR", status: "captured" } } } });
  assert.equal((await request("/api/payments/webhook", { method: "POST", headers: { ...json, "x-razorpay-signature": hmac(wrongHookPayload, webhookSecret) }, body: wrongHookPayload })).status, 200);
  const afterWrongHook = await db.prepare("SELECT payment_state, class_access FROM applications WHERE id=?").bind(wrongWebhookOrder).first();
  assert.equal(afterWrongHook.payment_state, "unpaid");
  assert.equal(afterWrongHook.class_access, 0);

  // 5. Wrong-mode order UX on /apply?ref=... and /apply/payment?ref=... + safe /admin/payments/reset
  const stuWrong = { "oai-authenticated-user-id": "prod-stu-wrong", "oai-authenticated-user-email": "wrongmode@example.invalid" };
  const appWrong = await createAppAndBilling(request, db, stuWrong, "python-for-data-analytics", "wrongmode@example.invalid");
  await db.prepare("UPDATE applications SET order_id='order_WrongTest01', payment_order_mode='test' WHERE id=?").bind(appWrong.id).run();

  const receiptWrong = await (await request("/apply?ref=" + appWrong.id, { headers: { Cookie: appWrong.cookie } })).text();
  assert.match(receiptWrong, /created in test mode/i);
  assert.match(receiptWrong, /reset your pending order/i);

  const paymentWrong = await (await request("/apply/payment?ref=" + appWrong.id, { headers: { Cookie: appWrong.cookie } })).text();
  assert.match(paymentWrong, /Checkout order needs a reset before payment/);
  assert.match(paymentWrong, /created in test mode/i);
  assert.match(paymentWrong, /href="\/contact"/);
  assert.match(paymentWrong, /href="\/help"/);
  assert.doesNotMatch(paymentWrong, /Run test checkout|Pay ₹/);
  assert.equal((await request("/api/payments/order", { method: "POST", headers: json, body: JSON.stringify(appWrong.ref) })).status, 409);

  // Finance ledger displays wrong-mode warning and reset form to admins
  const ledgerHtml = await (await request("/admin?section=finance&view=finance-ledger&financeQ=" + appWrong.id, { headers: admin })).text();
  assert.match(ledgerHtml, /Wrong payment mode/);
  assert.match(ledgerHtml, /action="\/admin\/payments\/reset"/);

  // Security checks on /admin/payments/reset: admin-only + origin-checked + blocked on paid/waived/refunded
  const resetBody = new URLSearchParams({ id: appWrong.id, reason: "Switched to live" }).toString();
  const staffEmail = "finance-only@example.invalid";
  await db.prepare("INSERT INTO admin_staff(email,role,active,updated_at) VALUES(?,'finance',1,?)").bind(staffEmail, new Date().toISOString()).run();
  const financeStaff = { "oai-authenticated-user-id": "staff-fin", "oai-authenticated-user-email": staffEmail };
  assert.equal((await request("/admin/payments/reset", { method: "POST", headers: { ...stuWrong, "Content-Type": "application/x-www-form-urlencoded", Origin: origin }, body: resetBody })).status, 403);
  assert.equal((await request("/admin/payments/reset", { method: "POST", headers: { ...financeStaff, "Content-Type": "application/x-www-form-urlencoded", Origin: origin }, body: resetBody })).status, 403);
  assert.equal((await request("/admin/payments/reset", { method: "POST", headers: { ...admin, "Content-Type": "application/x-www-form-urlencoded" }, body: resetBody })).status, 403);
  assert.equal((await request("/admin/payments/reset", { method: "POST", headers: { ...admin, "Content-Type": "application/x-www-form-urlencoded", Origin: "https://evil.invalid" }, body: resetBody })).status, 403);

  // Origin: null + Sec-Fetch-Site: same-origin works, and paid/waived/refunded are blocked with 409
  const waivedId = "SCS-22222222222222222201";
  await db.prepare("INSERT INTO applications (id,token_hash,slug,batch,name,email,college,created_at,amount,order_id,payment_state) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
   .bind(waivedId, "0".repeat(64), "c-by-horesh-sir", "batch-1", "Waived", "waived@example.invalid", "GL Bajaj", new Date().toISOString(), 0, "order_Waived1", "waived").run();
  for (const blockedId of [appA.id, appB.id, waivedId, testPaidId]) {
   const blockedRes = await request("/admin/payments/reset", {
    method: "POST",
    headers: { ...admin, "Content-Type": "application/x-www-form-urlencoded", Origin: origin },
    body: new URLSearchParams({ id: blockedId }).toString(),
   });
   assert.equal(blockedRes.status, 409, "Expected reset blocked for " + blockedId);
  }

  // Successful reset clears order_id and payment_order_mode, logs admin_audit, and allows new live order
  const resetOk = await request("/admin/payments/reset", {
   method: "POST",
   headers: { ...admin, "Content-Type": "application/x-www-form-urlencoded", Origin: "null", "Sec-Fetch-Site": "same-origin" },
   body: resetBody,
  });
  assert.equal(resetOk.status, 303);
  assert.match(resetOk.headers.get("Location"), /financeMessage=order-reset/);
  const afterReset = await db.prepare("SELECT order_id, payment_order_mode FROM applications WHERE id=?").bind(appWrong.id).first();
  assert.equal(afterReset.order_id, null);
  assert.equal(afterReset.payment_order_mode, null);
  const resetAudit = await db.prepare("SELECT action, previous, next FROM admin_audit WHERE target=? ORDER BY id DESC LIMIT 1").bind(appWrong.id).first();
  assert.match(resetAudit.action, /reset wrong-mode payment order \(test -> live\): Switched to live/);
  assert.match(resetAudit.previous, /order_WrongTest01/);

  // Student can now open /apply/payment?ref=... and create a new live order
  const paymentAfterReset = await (await request("/apply/payment?ref=" + appWrong.id, { headers: { Cookie: appWrong.cookie } })).text();
  assert.match(paymentAfterReset, /Pay ₹/);
  const newOrderId = "order_LiveReissue01";
  provider.intercept({ path: "/v1/orders", method: "POST" }).reply(200, { id: newOrderId, amount: appWrong.amount, currency: "INR", status: "created" }, { headers: json });
  const reissued = await request("/api/payments/order", { method: "POST", headers: json, body: JSON.stringify(appWrong.ref) });
  assert.equal(reissued.status, 200);
  assert.equal((await reissued.json()).orderId, newOrderId);
  assert.equal((await db.prepare("SELECT payment_order_mode FROM applications WHERE id=?").bind(appWrong.id).first()).payment_order_mode, "live");

  // JSON reset on stuck unpaid order in same mode
  const resetJsonRes = await request("/admin/payments/reset", {
   method: "POST",
   headers: { ...admin, ...json, Origin: origin },
   body: JSON.stringify({ id: appWrong.id, reason: "Stuck checkout" }),
  });
  assert.equal(resetJsonRes.status, 200);
  assert.equal((await resetJsonRes.json()).previousOrderId, newOrderId);

  // Payment unavailable/paused failure state on /apply/payment shows message, retry path, and support links
  await db.prepare("INSERT INTO batch_rules(slug,batch,application_limit,closes_at,payment_paused,fee_paise,form_fields,form_version) VALUES('python-for-data-analytics','batch-1',0,'',1,NULL,'[]',0)").run();
  const pausedHtml = await (await request("/apply/payment?ref=" + appWrong.id, { headers: { Cookie: appWrong.cookie } })).text();
  assert.match(pausedHtml, /not accepting online payments right now/);
  assert.match(pausedHtml, /Check again/);
  assert.match(pausedHtml, /href="\/contact"/);
  assert.match(pausedHtml, /href="\/help"/);

  // Past the batch close date, a pending payment is refused too.
  await db.prepare("UPDATE batch_rules SET payment_paused=0, closes_at='2020-01-01T00:00:00.000Z' WHERE slug='python-for-data-analytics' AND batch='batch-1'").run();
  const closedHtml = await (await request("/apply/payment?ref=" + appWrong.id, { headers: { Cookie: appWrong.cookie } })).text();
  assert.match(closedHtml, /closed, so payment is no longer accepted/);
  const closedOrder = await request("/api/payments/order", { method: "POST", headers: json, body: JSON.stringify(appWrong.ref) });
  assert.equal(closedOrder.status, 409);
 } finally {
  await mf.dispose();
  await fetchMock.close();
 }
});

test("launch readiness shows real green/red indicators in test/incomplete vs live/complete setups", async () => {
 const modules = await loadModules();

 // Case 1: Test mode + missing contact/refund/reminders -> red indicators
 const mfRed = new Miniflare({
  modulesRoot: root,
  modules,
  compatibilityDate: "2026-05-15",
  compatibilityFlags: ["nodejs_compat"],
  d1Databases: ["DB"],
  bindings: {
   SITE_ADMIN_EMAIL: "owner@example.invalid",
   PAYMENTS_MODE: "test",
   RAZORPAY_KEY_ID: "rzp_test_synthetic",
   RAZORPAY_KEY_SECRET: keySecret,
   RAZORPAY_WEBHOOK_SECRET: "",
  },
 });
 try {
  const db = await mfRed.getD1Database("DB");
  await migrate(db);
  const res = await scopedFetch(mfRed, origin + "/admin?section=reports&view=launch", { headers: admin });
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /Razorpay checkout \(PAYMENTS_MODE=live\).*?data-status="red"/);
  assert.match(html, /Razorpay key prefix.*?data-status="red".*?rzp_test_/);
  assert.match(html, /Razorpay key secret.*?data-status="green"/);
  assert.match(html, /Razorpay webhook secret.*?data-status="red"/);
  assert.match(html, /Support contact.*?data-status="red"/);
  assert.match(html, /Class reminders.*?data-status="red"/);
 } finally {
  await mfRed.dispose();
 }

 // Case 2: Live mode + all secrets + contact/refund/terms + reminders -> green indicators
 const mfGreen = new Miniflare({
  modulesRoot: root,
  modules,
  compatibilityDate: "2026-05-15",
  compatibilityFlags: ["nodejs_compat"],
  d1Databases: ["DB"],
  bindings: {
   SITE_ADMIN_EMAIL: "owner@example.invalid",
   PAYMENTS_MODE: "live",
   RAZORPAY_KEY_ID: "rzp_live_synthetic",
   RAZORPAY_KEY_SECRET: keySecret,
   RAZORPAY_WEBHOOK_SECRET: webhookSecret,
   RESEND_API_KEY: "re_synthetic",
   REMINDER_EMAIL_FROM: "courses@example.invalid",
   WHATSAPP_ACCESS_TOKEN: "wa_synthetic",
   WHATSAPP_PHONE_NUMBER_ID: "1234567890",
   WHATSAPP_API_VERSION: "v21.0",
   WHATSAPP_TEMPLATE_NAME: "class_reminder",
   WHATSAPP_TEMPLATE_LANGUAGE: "en",
   REMINDER_JOB_SECRET: "r".repeat(32),
  },
 });
 try {
  const db = await mfGreen.getD1Database("DB");
  await migrate(db);
  await db.prepare("INSERT INTO course_settings (slug, batch, status, schedule, mode) VALUES (?,?,?,?,?)")
   .bind("python-for-data-analytics", "batch-1", "open", "20 December 2026, 8 pm IST", "Online").run();
  await db.prepare("INSERT INTO admin_settings (key, value, updated_at) VALUES ('content', ?, ?)")
   .bind(JSON.stringify({
    headline: "", intro: "", catalogue: "", brochure: "", faq: "",
    contact: "support@example.invalid", slides: [], recommendations: [],
    tagline: "", studioLogo: "", instituteLogo: "", cta: "",
    phone: "+91 98765 43210", address: "Greater Noida",
    terms: "Terms apply.", refund: "Refund terms apply.",
   }), new Date().toISOString()).run();

  const res = await scopedFetch(mfGreen, origin + "/admin?section=reports&view=launch", { headers: admin });
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.doesNotMatch(html, /data-status="red"/);
  assert.match(html, /Razorpay checkout \(PAYMENTS_MODE=live\).*?data-status="green"/);
  assert.match(html, /Razorpay key prefix.*?data-status="green".*?rzp_live_/);
  assert.match(html, /Razorpay key secret.*?data-status="green"/);
  assert.match(html, /Razorpay webhook secret.*?data-status="green"/);
  assert.match(html, /Support contact.*?data-status="green"/);
  assert.match(html, /Class reminders.*?data-status="green"/);
 } finally {
  await mfGreen.dispose();
 }
});
