import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { Miniflare, createFetchMock } from "miniflare";
import { activatePortal, scopedFetch } from "./helpers/scoped-fetch.mjs";

const root = "dist/server";
const origin = "https://site.test";
const ownerEmail = "owner@example.invalid";

async function loadModules() {
 return [
  "index.js",
  ...(await readdir(root, { recursive: true })).filter((f) => /\.m?js$/.test(f) && f !== "index.js"),
 ].map((path) => ({ type: "ESModule", path: root + "/" + path }));
}

async function migrate(db) {
 for (const f of (await readdir("drizzle")).filter((x) => x.endsWith(".sql")).sort()) {
  for (const s of (await readFile("drizzle/" + f, "utf8")).split("--> statement-breakpoint")) {
   if (s.trim()) await db.prepare(s.trim()).run();
  }
 }
 await seedFixtureCourses(db);
}

const formPost = (mf, path, data, headers = {}, requestOrigin = origin) =>
 scopedFetch(mf, origin + path, {
  method: "POST",
  redirect: "manual",
  headers: {
   ...(requestOrigin !== undefined ? { Origin: requestOrigin } : {}),
   "Content-Type": "application/x-www-form-urlencoded",
   ...headers,
  },
  body: new URLSearchParams(data).toString(),
 });

const jsonPost = (mf, path, body, headers = {}, requestOrigin = origin) =>
 scopedFetch(mf, origin + path, {
  method: "POST",
  redirect: "manual",
  headers: {
   ...(requestOrigin !== undefined ? { Origin: requestOrigin } : {}),
   "Content-Type": "application/json",
   ...headers,
  },
  body: JSON.stringify(body),
 });

test("security hardening: auth, ownership, CSRF/origin, rate limits, validation, 404/error, audit log", async () => {
 const fetchMock = createFetchMock();
 fetchMock.disableNetConnect();
 const modules = await loadModules();
 const mf = new Miniflare({
  modulesRoot: root,
  modules,
  compatibilityDate: "2026-05-15",
  compatibilityFlags: ["nodejs_compat"],
  d1Databases: ["DB"],
  r2Buckets: ["BUCKET"],
  fetchMock,
  bindings: {
   SITE_ADMIN_EMAIL: ownerEmail,
   ADMIN_PASSWORD: "synthetic-bearer-admin-secret-value",
   PAYMENTS_MODE: "test",
   RAZORPAY_KEY_ID: "rzp_test_synthetic123",
   RAZORPAY_KEY_SECRET: "synthetic-rzp-key-secret",
   RAZORPAY_WEBHOOK_SECRET: "synthetic-webhook-secret",
   RESEND_API_KEY: "re_synthetic_key",
   OTP_EMAIL_FROM: "verify@example.invalid",
  },
 });

 try {
  const db = await mf.getD1Database("DB");
  await migrate(db);

  // Seed an open course so application and payment flows can be tested.
  const slug = "python-for-data-analytics";
  await db
   .prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,'batch-1','open','10-14 December 2026','Online')")
   .bind(slug)
   .run();

  const adminActor = { "oai-authenticated-user-id": "owner-1", "oai-authenticated-user-email": ownerEmail };
  const studentA = { "oai-authenticated-user-id": "student-a", "oai-authenticated-user-email": "alice.student@example.invalid" };
  const studentB = { "oai-authenticated-user-id": "student-b", "oai-authenticated-user-email": "bob.student@example.invalid" };
  const facultyActor = { "oai-authenticated-user-id": "faculty-1", "oai-authenticated-user-email": "prof@example.invalid" };
  const admissionsActor = { "oai-authenticated-user-id": "admissions", "oai-authenticated-user-email": "admissions.staff@example.invalid" };

  // Seed active faculty and admissions staff.
  const facultyId = "11111111-1111-4111-8111-111111111111";
  const facultyAccountId = "22222222-2222-4222-8222-222222222222";
  await db
   .prepare("INSERT INTO faculty_profiles (id,email,name,department,designation,qualification,bio,active,created_at) VALUES (?,?,?,?,?,?,?,1,?)")
   .bind(facultyId, "prof@example.invalid", "Prof Test", "CSE", "Professor", "PhD", "Bio", new Date().toISOString())
   .run();
  await db
   .prepare("INSERT INTO faculty_accounts (id,username,email,first_name,last_name,verified_at,created_at) VALUES (?,?,?,?,?,?,?)")
   .bind(facultyAccountId, "proftest", "prof@example.invalid", "Prof", "Test", Date.now(), Date.now())
   .run();
  await db
   .prepare("INSERT INTO admin_staff (email,role,active,updated_at) VALUES (?,'admissions',1,?)")
   .bind("admissions.staff@example.invalid", new Date().toISOString())
   .run();

  const adminSession = (await activatePortal(mf, adminActor, "/admin")).cookie;
  const studentASession = (await activatePortal(mf, studentA, "/student")).cookie;
  const studentBSession = (await activatePortal(mf, studentB, "/student")).cookie;
  const facultySession = (await activatePortal(mf, facultyActor, "/faculty")).cookie;
  const staffSession = (await activatePortal(mf, admissionsActor, "/staff")).cookie;

  // 1. Header spoofing without portal cookie & unauthenticated access checks.
  const spoofedAdminApi = await mf.dispatchFetch(origin + "/api/admin", {
   headers: { ...adminActor, "scs-active-portal": "admin", "scs-owner-auth-method": "password" },
  });
  assert.equal(spoofedAdminApi.status, 401);
  const spoofedBody = await spoofedAdminApi.json();
  assert.equal(spoofedBody.error, "Admin access denied.");
  assert.doesNotMatch(spoofedBody.error, /ADMIN_PASSWORD|configured/i);

  assert.equal((await mf.dispatchFetch(origin + "/api/applications", {
   method: "POST",
   headers: { ...studentA, Origin: origin, "Content-Type": "application/json" },
   body: JSON.stringify({ slug, name: "Spoof", email: "alice.student@example.invalid", college: "Test College", consent: true }),
  })).status, 401);

  assert.equal((await mf.dispatchFetch(origin + "/forms/admin/course", {
   method: "POST",
   headers: { ...adminActor, Origin: origin, "Content-Type": "application/x-www-form-urlencoded" },
   body: new URLSearchParams({ slug }).toString(),
  })).status, 403);

  assert.equal((await mf.dispatchFetch(origin + "/admin/payments/reset", {
   method: "POST",
   headers: { ...adminActor, Origin: origin, "Content-Type": "application/json" },
   body: JSON.stringify({ id: "SCS-AAAAAAAAAAAAAAAAAAAA" }),
  })).status, 403);

  assert.equal((await mf.dispatchFetch(origin + "/admin/payout-bank/reveal", {
   method: "POST",
   headers: { ...adminActor, Origin: origin, "Content-Type": "application/x-www-form-urlencoded" },
   body: new URLSearchParams({ faculty: facultyId }).toString(),
  })).status, 403);

  assert.equal((await mf.dispatchFetch(origin + "/jobs/class-reminders", { method: "POST" })).status, 404);

  // 2. Role isolation across student, faculty, staff, delegated admin, owner admin.
  assert.equal((await mf.dispatchFetch(origin + "/api/admin", { headers: { Cookie: adminSession } })).status, 401);
  assert.equal((await mf.dispatchFetch(origin + "/api/admin", { headers: { Cookie: adminSession, ...adminActor } })).status, 200);
  assert.equal((await mf.dispatchFetch(origin + "/admin/security", { redirect: "manual", headers: { Cookie: studentBSession } })).headers.get("location"), "/admin/login");
  assert.equal((await mf.dispatchFetch(origin + "/api/admin", { headers: { Cookie: studentASession } })).status, 401);
  assert.equal((await mf.dispatchFetch(origin + "/api/admin", { headers: { Cookie: facultySession } })).status, 401);
  assert.equal((await mf.dispatchFetch(origin + "/api/admin", { headers: { Cookie: staffSession } })).status, 401);
  assert.equal((await mf.dispatchFetch(origin + "/forms/admin/course", {
   method: "POST",
   headers: { Cookie: studentASession, Origin: origin, "Content-Type": "application/x-www-form-urlencoded" },
   body: new URLSearchParams({ slug }).toString(),
  })).status, 403);
  assert.equal((await mf.dispatchFetch(origin + "/admin/payments/reset", {
   method: "POST",
   headers: { Cookie: staffSession, Origin: origin, "Content-Type": "application/json" },
   body: JSON.stringify({ id: "SCS-AAAAAAAAAAAAAAAAAAAA" }),
  })).status, 403);
  assert.equal((await mf.dispatchFetch(origin + "/forms/admin/control/offline-payment", {
   method: "POST",
   headers: { Cookie: staffSession, Origin: origin, "Content-Type": "application/x-www-form-urlencoded" },
   body: new URLSearchParams({ id: "SCS-AAAAAAAAAAAAAAAAAAAA", reference: "REF123", amount: "2500" }).toString(),
  })).status, 403);
  assert.equal((await mf.dispatchFetch(origin + "/forms/admin/class-access", {
   method: "POST",
   headers: { Cookie: staffSession, Origin: origin, "Content-Type": "application/x-www-form-urlencoded" },
   body: new URLSearchParams({ id: "SCS-AAAAAAAAAAAAAAAAAAAA", slug, grant: "yes" }).toString(),
  })).status, 403);

  // 3. Specific validation errors on /api/applications and /api/payments/verify.
  const badEmailRes = await jsonPost(mf, "/api/applications", {
   slug,
   name: "Alice Student",
   email: "not-an-email",
   college: "Example College",
   consent: true,
  }, studentA);
  assert.equal(badEmailRes.status, 400);
  assert.match((await badEmailRes.json()).error, /valid email/i);

  const badConsentRes = await jsonPost(mf, "/api/applications", {
   slug,
   name: "Alice Student",
   email: "alice.student@example.invalid",
   college: "Example College",
   consent: false,
  }, studentA);
  assert.equal(badConsentRes.status, 400);
  assert.match((await badConsentRes.json()).error, /privacy consent/i);

  const badPhoneRes = await jsonPost(mf, "/api/applications", {
   slug,
   name: "Alice Student",
   email: "alice.student@example.invalid",
   college: "Example College",
   consent: true,
   details: { phone: "12", programme: "B.Tech", year: "2" },
  }, studentA);
  assert.equal(badPhoneRes.status, 400);
  assert.match((await badPhoneRes.json()).error, /mobile number/i);

  const badVerifyRes = await jsonPost(mf, "/api/payments/verify", {
   id: "SCS-AAAAAAAAAAAAAAAAAAAA",
   razorpay_order_id: "bad_order",
   razorpay_payment_id: "pay_Valid123",
   razorpay_signature: "a".repeat(64),
  }, studentA);
  assert.equal(badVerifyRes.status, 400);
  assert.match((await badVerifyRes.json()).error, /order ID/i);

  // 4. Student ownership checks: Student A creates an application, Student B cannot access/mutate it.
  const createdApp = await jsonPost(mf, "/api/applications", {
   slug,
   name: "Alice Student",
   email: "alice.student@example.invalid",
   college: "Example Institute",
   consent: true,
  }, studentA);
  assert.equal(createdApp.status, 201);
  const { id: appId, token: appToken } = await createdApp.json();

  assert.equal((await jsonPost(mf, "/api/applications/status", { id: appId }, studentB)).status, 404);
  assert.equal((await jsonPost(mf, "/api/payments/order", { id: appId }, studentB)).status, 404);
  assert.equal((await jsonPost(mf, "/api/applications/status", { id: appId }, studentA)).status, 200);
  const supportByB = await formPost(mf, "/forms/student/support", {
   id: appId,
   type: "other",
   message: "Trying to access another student application.",
  }, studentB);
  assert.match(supportByB.headers.get("location") ?? "", /support-unlinked/);

  const claimByB = await formPost(mf, "/forms/student/claim", { id: appId, code: appToken }, studentB);
  assert.match(claimByB.headers.get("location") ?? "", /not-linked/);

  const assessmentByB = await jsonPost(mf, "/student/assessment/start", { course: appId, day: 1 }, studentB);
  assert.equal(assessmentByB.status, 404);

  // 5. Origin & Sec-Fetch-Site CSRF hardening across route families.
  const csrfCases = [
   ["POST", "/forms/apply", studentA, "form", { slug, name: "Alice", email: "alice2@example.invalid", college: "Test", consent: "yes", privacy_version: "2026-12-02" }],
   ["POST", "/forms/admin/course", adminActor, "form", { slug }],
   ["POST", "/forms/student/support", studentA, "form", { id: appId, type: "other", message: "Help needed" }],
   ["POST", "/api/applications", studentA, "json", { slug }],
   ["POST", "/api/payments/order", studentA, "json", { id: appId }],
   ["POST", "/apply/billing/save", studentA, "form", { ref: appId }],
   ["POST", "/admin/payments/reset", adminActor, "json", { id: appId }],
   ["POST", "/admin/auth/password", {}, "form", { email: ownerEmail, password: "wrong" }],
   ["POST", "/student/auth/signin", {}, "form", { username: "nobody", password: "wrong" }],
   ["POST", "/faculty/auth/signin", {}, "form", { username: "nobody", password: "wrong" }],
   ["POST", "/session/logout", studentA, "form", {}],
   ["GET", "/api/admin", adminActor, "none", null],
   ["GET", "/api/faculty-syllabus?id=" + facultyId, adminActor, "none", null],
   ["GET", "/forms/admin/export", adminActor, "none", null],
  ];

  for (const [method, path, actor, kind, body] of csrfCases) {
   const baseHeaders = {
    ...(actor["oai-authenticated-user-id"] ? actor : {}),
    ...(kind === "form" ? { "Content-Type": "application/x-www-form-urlencoded" } : kind === "json" ? { "Content-Type": "application/json" } : {}),
   };
   const payload = kind === "form" ? new URLSearchParams(body).toString() : kind === "json" ? JSON.stringify(body) : undefined;

   // Cross-site request
   const cross = await scopedFetch(mf, origin + path, {
    method,
    redirect: "manual",
    headers: { ...baseHeaders, Origin: "https://evil.invalid", "Sec-Fetch-Site": "cross-site" },
    body: payload,
   });
   assert.equal(cross.status, 403, `${method} ${path} must reject cross-site`);

   // Subdomain / same-site without origin
   const sameSite = await scopedFetch(mf, origin + path, {
    method,
    redirect: "manual",
    headers: { ...baseHeaders, "Sec-Fetch-Site": "same-site" },
    body: payload,
   });
   assert.equal(sameSite.status, 403, `${method} ${path} must reject same-site`);

   // Sandboxed Origin: null without Sec-Fetch-Site: same-origin
   const nullOrigin = await scopedFetch(mf, origin + path, {
    method,
    redirect: "manual",
    headers: { ...baseHeaders, Origin: "null" },
    body: payload,
   });
   assert.equal(nullOrigin.status, 403, `${method} ${path} must reject bare Origin: null`);
  }

  // Webhook ignores Origin and requires valid HMAC signature.
  assert.equal((await mf.dispatchFetch(origin + "/api/payments/webhook", {
   method: "POST",
   headers: { "Content-Type": "application/json", "x-razorpay-signature": "0".repeat(64) },
   body: JSON.stringify({ event: "payment.captured" }),
  })).status, 401);
  const validHookBody = JSON.stringify({ event: "unknown.event" });
  const validSig = createHmac("sha256", "synthetic-webhook-secret").update(validHookBody).digest("hex");
  assert.equal((await mf.dispatchFetch(origin + "/api/payments/webhook", {
   method: "POST",
   headers: { "Content-Type": "application/json", "x-razorpay-signature": validSig },
   body: validHookBody,
  })).status, 200);

  // 6. Rate limits: Login, OTP, Application Submit, Status Lookup.
  const rateIp = { "cf-connecting-ip": "203.0.113.50" };
  for (let i = 0; i < 30; i++) {
   const r = await mf.dispatchFetch(origin + "/admin/auth/password", {
    method: "POST",
    redirect: "manual",
    headers: { ...rateIp, Origin: origin, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ email: ownerEmail, password: "wrong-password-" + i }),
   });
   assert.match(r.headers.get("location") ?? "", /error=invalid/);
  }
  const adminRateHit = await mf.dispatchFetch(origin + "/admin/auth/password", {
   method: "POST",
   redirect: "manual",
   headers: { ...rateIp, Origin: origin, "Content-Type": "application/x-www-form-urlencoded" },
   body: new URLSearchParams({ email: ownerEmail, password: "wrong-password-31" }),
  });
  assert.match(adminRateHit.headers.get("location") ?? "", /error=rate/);

  // Student login rate limit (8 per username, 9th -> error=rate).
  for (let i = 0; i < 8; i++) {
   const r = await mf.dispatchFetch(origin + "/student/auth/signin", {
    method: "POST",
    redirect: "manual",
    headers: { Origin: origin, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ username: "ratelimited.user", password: "wrong-password-" + i }),
   });
   assert.match(r.headers.get("location") ?? "", /error=invalid-login/);
  }
  const studentLoginRateHit = await mf.dispatchFetch(origin + "/student/auth/signin", {
   method: "POST",
   redirect: "manual",
   headers: { Origin: origin, "Content-Type": "application/x-www-form-urlencoded" },
   body: new URLSearchParams({ username: "ratelimited.user", password: "wrong-password-9" }),
  });
  assert.match(studentLoginRateHit.headers.get("location") ?? "", /error=rate/);

  // Student OTP rate limits (native student account + onboarding).
  const otpUser = { full_name: "Rate OTP Student", email: "otp-rate@example.invalid", username: "otp.rate", password: "Kd3#xWvTq!9mZp" };
  const signupRes = await mf.dispatchFetch(origin + "/student/auth/signup", {
   method: "POST",
   redirect: "manual",
   headers: { Origin: origin, "Content-Type": "application/x-www-form-urlencoded" },
   body: new URLSearchParams(otpUser),
  });
  const otpCookie = signupRes.headers.getSetCookie().find((c) => c.startsWith("__Host-scs-active-portal="))?.split(";")[0];
  assert.ok(otpCookie);
  const otpStudentId = (await db.prepare("SELECT id FROM student_accounts WHERE username=?").bind(otpUser.username).first()).id;
  await db.prepare("INSERT INTO student_onboarding (student_id,phone,college_type,college_name,programme,academic_year,college_id_key,id_status,completed_at,reviewed_at,privacy_version) VALUES (?,?,?,?,?,?,'','none',?,'','2026-12-02')")
   .bind(otpStudentId, "+919876543210", "other", "Example College", "B.Tech", "2", new Date().toISOString())
   .run();

  fetchMock.get("https://api.resend.com").intercept({ path: "/emails", method: "POST" }).reply(200, { id: "msg_1" }, { headers: { "content-type": "application/json" } }).times(5);
  for (let i = 0; i < 5; i++) {
   // Backdate sent_at so cooldown passes while testing the 15-min window cap.
   await db.prepare("UPDATE contact_otps SET sent_at=? WHERE student_id=? AND channel='email'").bind(Date.now() - 120_000, otpStudentId).run();
   const sendRes = await mf.dispatchFetch(origin + "/profile/otp/send", {
    method: "POST",
    redirect: "manual",
    headers: { Cookie: otpCookie, Origin: origin, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ channel: "email", next: "/student" }),
   });
   assert.match(sendRes.headers.get("location") ?? "", /result=sent/);
  }
  await db.prepare("UPDATE contact_otps SET sent_at=? WHERE student_id=? AND channel='email'").bind(Date.now() - 120_000, otpStudentId).run();
  const otpWindowBlocked = await mf.dispatchFetch(origin + "/profile/otp/send", {
   method: "POST",
   redirect: "manual",
   headers: { Cookie: otpCookie, Origin: origin, "Content-Type": "application/x-www-form-urlencoded" },
   body: new URLSearchParams({ channel: "email", next: "/student" }),
  });
  assert.match(otpWindowBlocked.headers.get("location") ?? "", /result=too-soon/);

  // Application submit rate limit (20 allowed, 21st -> 429).
  const submitStudent = { "oai-authenticated-user-id": "rate-student", "oai-authenticated-user-email": "rate-apply@example.invalid" };
  for (let i = 0; i < 20; i++) {
   const res = await jsonPost(mf, "/api/applications", { slug, consent: false }, submitStudent);
   assert.equal(res.status, 400);
  }
  const apiRate429 = await jsonPost(mf, "/api/applications", { slug, consent: false }, submitStudent);
  assert.equal(apiRate429.status, 429);
  assert.equal(apiRate429.headers.get("retry-after"), "900");

  const formRate429 = await formPost(mf, "/forms/apply", { slug, name: "Rate Student" }, submitStudent);
  assert.equal(formRate429.status, 429);
  assert.equal(formRate429.headers.get("retry-after"), "900");

  // Status lookup rate limit.
  const statusIp = { "cf-connecting-ip": "198.51.100.77" };
  for (let i = 0; i < 30; i++) {
   const r = await mf.dispatchFetch(origin + "/forms/status", {
    method: "POST",
    redirect: "manual",
    headers: { ...statusIp, Origin: origin, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ id: appId, code: "0".repeat(64) }),
   });
   assert.equal(r.status, 303);
  }
  const status429 = await mf.dispatchFetch(origin + "/forms/status", {
   method: "POST",
   redirect: "manual",
   headers: { ...statusIp, Origin: origin, "Content-Type": "application/x-www-form-urlencoded" },
   body: new URLSearchParams({ id: appId, code: "0".repeat(64) }),
  });
  assert.equal(status429.status, 429);

  // 7. Friendly 404 & Error boundary verification.
  const notFoundPage = await mf.dispatchFetch(origin + "/this-route-does-not-exist");
  assert.equal(notFoundPage.status, 404);
  const notFoundHtml = await notFoundPage.text();
  assert.match(notFoundHtml, /We could not find that page/);
  assert.match(notFoundHtml, /Browse courses/);
  assert.doesNotMatch(notFoundHtml, /RAZORPAY_KEY_SECRET|synthetic-rzp-key-secret|Error:/);

  const notFoundApi = await mf.dispatchFetch(origin + "/api/nonexistent");
  assert.equal(notFoundApi.status, 404);

  const errorSource = await readFile("app/error.tsx", "utf8");
  assert.match(errorSource, /^"use client";/);
  assert.match(errorSource, /Something went wrong/);
  assert.match(errorSource, /Try again/);
  assert.doesNotMatch(errorSource, /error\.stack|error\.message/);

  // 8. Admin audit log coverage for sensitive mutations & absence of secrets.
  const reviewRes = await formPost(mf, "/forms/admin/review", { id: appId, slug, review: "accepted" }, adminActor);
  assert.equal(reviewRes.status, 303);
  const accessRes = await formPost(mf, "/forms/admin/class-access", { id: appId, slug, grant: "yes" }, adminActor);
  assert.equal(accessRes.status, 303);
  await db
   .prepare("INSERT INTO assessment_attempts (application_id,slug,batch,day,answers,correct,total,score_percent,submitted_at,status,violations) VALUES (?,?,?,1,'[]',1,1,100,?,'submitted',0)")
   .bind(appId, slug, "batch-1", Date.now())
   .run();
  const resetAttemptRes = await formPost(mf, "/forms/admin/control/assessment-reset", { id: appId, slug, day: "1" }, adminActor);
  assert.equal(resetAttemptRes.status, 303);

  const auditRows = (await db.prepare("SELECT actor,action,target,previous,next FROM admin_audit").all()).results;
  const actions = auditRows.map((r) => r.action);
  assert.ok(actions.includes("review accepted"), "Expected review audit entry");
  assert.ok(actions.includes("class access yes"), "Expected class access audit entry");
  assert.ok(actions.includes("reset assessment attempt"), "Expected assessment reset audit entry");
  const auditBlob = JSON.stringify(auditRows);
  assert.doesNotMatch(auditBlob, /synthetic-rzp-key-secret|synthetic-webhook-secret|re_synthetic_key|synthetic-bearer/);

  // 9. Client bundle secret & PII scan across dist/client.
  const clientFiles = await readdir("dist/client", { recursive: true });
  const jsAndJson = clientFiles.filter((f) => /\.(m?js|json)$/.test(f));
  assert.ok(jsAndJson.length > 0, "Expected built client assets");
  const secretPatterns = [
   /RAZORPAY_KEY_SECRET/,
   /RAZORPAY_WEBHOOK_SECRET/,
   /ADMIN_PASSWORD/,
   /PAYOUT_BANK_SECRET/,
   /RESEND_API_KEY/,
   /TWILIO_AUTH_TOKEN/,
   /FAST2SMS_API_KEY/,
   /REMINDER_JOB_SECRET/,
   /ADMIN_GOOGLE_CLIENT_SECRET/,
   /FACULTY_GOOGLE_CLIENT_SECRET/,
   /FACULTY_GITHUB_CLIENT_SECRET/,
   /WHATSAPP_ACCESS_TOKEN/,
   /rzp_(?:live|test)_[A-Za-z0-9]{6,}/,
   /pbkdf2-sha256:/,
  ];
  for (const rel of jsAndJson) {
   const content = await readFile(join("dist/client", rel), "utf8");
   for (const pat of secretPatterns) {
    assert.doesNotMatch(content, pat, `Secret pattern ${pat} found in client asset ${rel}`);
   }
  }
 } finally {
  await mf.dispose();
  await fetchMock.close();
 }
});
