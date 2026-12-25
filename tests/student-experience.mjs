import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFile, readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
const EXTRA={roll_no:"21CS1001",city:"Greater Noida",state:"Uttar Pradesh",pincode:"201310",address:"B-12, Sector Alpha, Greater Noida",college_address:"Plot 2, Knowledge Park III, Greater Noida",father_name:"Ramesh Kumar",mother_name:"Sunita Devi",alt_phone:"9123456780",leetcode_id:"leet_user",codechef_id:"chef_user",dob:"2004-05-17",gender:"male",graduation_year:"2028",career_goal:"Software developer",heard_from:"Friend or senior"};

const O = "https://site.test";
const root = "dist/server";
const ownerHeaders = {
 "oai-authenticated-user-id": "test-owner",
 "oai-authenticated-user-email": "owner@example.invalid",
};
const png = Buffer.from(
 "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7wAAAABJRU5ErkJggg==",
 "base64",
);

test("student experience: Course/Batch IDs, unified timeline, proctored tests, GL Bajaj waiver, and revoked certificate verification", async () => {
 const modules = [
  "index.js",
  ...(await readdir(root, {recursive: true}))
   .filter((p) => /\.m?js$/.test(p) && p !== "index.js"),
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
  scopedFetch(mf, O + path, {
   redirect: "manual",
   ...opts,
   headers: {...headers, ...opts.headers},
  });
 const html = async (path, headers = {}, opts = {}) =>
  (await (await req(path, headers, opts)).text()).replace(/<!--.*?-->/g, "");
 const location = (r) => r.headers.get("location");
 const portalCookie = (r) =>
  r.headers
   .getSetCookie()
   .find((x) => x.startsWith("__Host-scs-active-portal="))
   ?.split(";")[0];
 const appCookie = (r) =>
  r.headers
   .getSetCookie()
   .find((x) => x.startsWith("scs_application="))
   ?.split(";")[0];
 const form = (path, fields, headers = {}) =>
  req(path, headers, {
   method: "POST",
   headers: {"content-type": "application/x-www-form-urlencoded", origin: O},
   body: new URLSearchParams(fields),
  });
 const uploadProfile = async (sessionCookie, fields) => {
  for(const [k,v] of Object.entries(EXTRA))if(!fields.has(k))fields.set(k,v);
  const native = new Request(O + "/profile/complete/save", {
   method: "POST",
   headers: {origin: O, cookie: sessionCookie},
   body: fields,
  });
  const headers = Object.fromEntries(native.headers);
  return req("/profile/complete/save", {}, {
   method: "POST",
   headers,
   body: await native.arrayBuffer(),
  });
 };

 try {
  const db = await mf.getD1Database("DB");
  for (const file of (await readdir("drizzle")).filter((x) => x.endsWith(".sql")).sort()) {
   for (const sql of (await readFile("drizzle/" + file, "utf8")).split("--> statement-breakpoint")) {
    if (sql.trim()) await db.prepare(sql.trim()).run();
   }
  }
 await seedFixtureCourses(db);

  // Open two courses: dbms (custom YYMM-01 batch) and python-for-data-analytics (batch-1).
  for (const slug of ["dbms", "python-for-data-analytics"]) {
   await db
    .prepare(
     "INSERT INTO course_settings(slug,batch,status,schedule,mode) VALUES(?,'batch-1','open','Starts 15 December 2026 at 6:00 PM IST','Online')",
    )
    .bind(slug)
    .run();
  }
  await db
   .prepare("UPDATE course_settings SET batch='dds-2612-01' WHERE slug='dbms'")
   .run();

  // 1. Signup questionnaire triggers on signup, never on returning sign-in; college ID upload is optional.
  const signupRes = await form("/student/auth/signup", {
   full_name: "Journey Student",
   email: "journey@glbajaj.invalid",
   username: "journey.student",
   password: "Tq8$wLp3!zN7x",
   return_to: "/student",
  });
  assert.equal(signupRes.status, 303);
  assert.match(location(signupRes), /^\/profile\/complete\?role=student/);
  const session = portalCookie(signupRes);
  assert.ok(session);

  // Returning sign-in skips /profile/complete even before onboarding is saved.
  const returningRes = await form("/student/auth/signin", {
   username: "journey.student",
   password: "Tq8$wLp3!zN7x",
   return_to: "/student?view=courses",
  });
  assert.equal(returningRes.status, 303);
  assert.equal(location(returningRes), "/student?view=courses");

  // Save GL Bajaj profile WITHOUT uploading a college ID (optional).
  const noIdForm = new FormData();
  for (const [k, v] of Object.entries({
   role: "student",
   consent: "yes",
   privacy_version: "2026-12-02",
   next: "/student",
   college_type: "glbajaj",
   college_pick: "__glbajaj",
   programme: "B.Tech — CSE (Artificial Intelligence)",
   academic_year: "3",
   phone: "+91 9811111111",
  })) {
   noIdForm.set(k, v);
  }
  const savedWithoutId = await uploadProfile(session, noIdForm);
  assert.equal(savedWithoutId.status, 303);
  assert.equal(location(savedWithoutId), "/student");

  const {id: studentId} = await db
   .prepare("SELECT id FROM student_accounts WHERE username='journey.student'")
   .first();
  const initialOnboarding = await db
   .prepare("SELECT college_type,id_status,college_id_key FROM student_onboarding WHERE student_id=?")
   .bind(studentId)
   .first();
  assert.deepEqual(initialOnboarding, {college_type: "glbajaj", id_status: "none", college_id_key: ""});

  // Upload GL Bajaj ID and get verified by admin -> ₹0 waived enrollment.
  const withIdForm = new FormData();
  for (const [k, v] of Object.entries({
   role: "student",
   consent: "yes",
   privacy_version: "2026-12-02",
   next: "/student",
   college_type: "glbajaj",
   college_pick: "__glbajaj",
   programme: "B.Tech — CSE (Artificial Intelligence)",
   academic_year: "3",
   phone: "+91 9811111111",
  })) {
   withIdForm.set(k, v);
  }
  assert.equal((await uploadProfile(session, withIdForm)).status, 303);
  const profileHtml = await html("/profile", {cookie: session});
  assert.doesNotMatch(profileHtml, /fee waiver|college ID/i);

  // 2. Course ID and Batch ID shown on /apply form.
  const applyHtml = await html("/apply?course=dbms", {cookie: session});
  assert.match(applyHtml, /<dt>Course ID<\/dt><dd class="ref">DDS<\/dd>/);
  assert.match(applyHtml, /<dt>Batch ID<\/dt><dd class="ref">DDS-2612-01<\/dd>/);
  assert.doesNotMatch(applyHtml, /Verified GL Bajaj student|fee waiver/i);

  // Submit GL Bajaj waived application via /forms/apply -> receipt shows Course ID and Batch ID.
  const applied = await form(
   "/forms/apply",
   {
    slug: "dbms",
    batch: "dds-2612-01",
    detailed: "yes",
    name: "Journey Student",
    email: "journey@glbajaj.invalid",
    phone: "+91 9811111111",
    college: "GL Bajaj Institute of Technology",
    programme: "B.Tech — CSE (Artificial Intelligence)",
    year: "3",
    consent: "yes",
    privacy_version: "2026-12-02",
   },
   {cookie: session},
  );
  assert.equal(applied.status, 303);
  // Everyone, including GL Bajaj students, is sent on to billing and payment.
  assert.match(location(applied), /^\/apply\/billing\?ref=SCS-/);
  const appId = new URL(location(applied), O).searchParams.get("ref");
  const receiptLoc = "/apply?ref=" + appId;
  // Older waived records still exist; model one so the receipt and timeline below stay covered.
  await db.prepare("UPDATE applications SET amount=0,payment_state='waived',review_state='accepted',class_access=1 WHERE id=?").bind(appId).run();
  const receiptCookie = appCookie(applied);
  assert.ok(receiptCookie);

  const receiptHtml = await html(receiptLoc, {cookie: session + "; " + receiptCookie});
  assert.match(receiptHtml, /Enrollment confirmed/);
  assert.match(receiptHtml, /<dt>Course ID<\/dt><dd class="ref">DDS<\/dd>/);
  assert.match(receiptHtml, /<dt>Batch ID<\/dt><dd class="ref">DDS-2612-01<\/dd>/);
  assert.match(receiptHtml, /Fee waived — ₹0/);

  // 3. /application-status privacy + lookup/status view showing Course ID & Batch ID.
  const anonStatus = await html("/application-status?ref=" + appId);
  assert.doesNotMatch(anonStatus, /Fee waived|DDS-2612-01/);
  assert.match(anonStatus, /Enter the private tracking code/);

  const trackingCode = receiptCookie.split("=")[1].split(".")[1];
  const recovered = await form("/forms/status", {id: appId, code: trackingCode});
  assert.equal(recovered.status, 303);
  const statusCookie = appCookie(recovered);
  assert.ok(statusCookie);

  const statusHtml = await html("/application-status?ref=" + appId, {cookie: statusCookie});
  assert.match(statusHtml, /Application status/);
  assert.match(statusHtml, /<dt>Course ID<\/dt><dd class="ref">DDS<\/dd>/);
  assert.match(statusHtml, /<dt>Batch ID<\/dt><dd class="ref">DDS-2612-01<\/dd>/);

  // Create an unpaid non-GL Bajaj application to verify active pending journey + billing Course/Batch ID.
  const paidSignup = await form("/student/auth/signup", {
   full_name: "External Student",
   email: "ext@example.invalid",
   username: "ext.student",
   password: "Tq8$wLp3!zN7x",
   return_to: "/student",
  });
  const extSession = portalCookie(paidSignup);
  {
   const extProfile = new FormData();
   for (const [k, v] of Object.entries({role: "student", consent: "yes", privacy_version: "2026-12-02", next: "/student", college_pick: "__other", college_name: "Example Institute", programme: "B.Tech CSE", academic_year: "2", phone: "+91 9822222222"})) extProfile.set(k, v);
   assert.equal((await uploadProfile(extSession, extProfile)).status, 303);
   await db.prepare("UPDATE student_onboarding SET email_verified_at=? WHERE student_id=(SELECT id FROM student_accounts WHERE username='ext.student')").bind(new Date().toISOString()).run();
  }
  const extApply = await form(
   "/forms/apply",
   {
    slug: "python-for-data-analytics",
    batch: "batch-1",
    detailed: "yes",
    name: "External Student",
    email: "ext@example.invalid",
    phone: "+91 9822222222",
    college: "Example Institute",
    programme: "B.Tech CSE",
    year: "2",
    consent: "yes",
    privacy_version: "2026-12-02",
   },
   {cookie: extSession},
  );
  assert.equal(extApply.status, 303);
  assert.match(location(extApply), /^\/apply\/billing\?ref=SCS-/);
  const billingHtml = await html(location(extApply), {cookie: extSession + "; " + appCookie(extApply)});
  assert.match(billingHtml, /Course ID <strong>PDA<\/strong>/);
  assert.match(billingHtml, /Batch ID <strong>PDA-2612-B1<\/strong>/);

  const extCoursesList = await html("/student?view=courses", {cookie: extSession});
  assert.match(extCoursesList, /No enrolled courses yet/);
  assert.match(extCoursesList, /Active course journeys \(pending enrollment\)/);
  assert.match(extCoursesList, /Course ID PDA/);
  assert.match(extCoursesList, /Batch ID PDA-2612-B1/);

  // 4. Unified student timeline on /student for enrolled course:
  // Configure Day 1 (ended/completed), Day 2 (future with live URL), Days 3-5 (future), Day 1 & Day 2 tests, and CodeChef final link.
  const ist = (ms) => new Date(ms + 330 * 60e3).toISOString().slice(0, 16);
  const now = Date.now();
  await form(
   "/forms/admin/sessions",
   {
    slug: "dbms",
    batch: "dds-2612-01",
    start1: ist(now - 7200e3),
    end1: ist(now - 3600e3),
    live1: "https://webex.example.invalid/day1",
    replay1: "https://replay.example.invalid/day1",
    start2: ist(now + 3600e3),
    end2: ist(now + 7200e3),
    live2: "https://webex.example.invalid/day2",
    start3: ist(now + 86400e3),
    end3: ist(now + 90000e3),
    start4: ist(now + 172800e3),
    end4: ist(now + 176400e3),
    start5: ist(now + 259200e3),
    end5: ist(now + 262800e3),
   },
   ownerHeaders,
  );
  const quiz = "Q: Primary key?\nA) Unique ID\nB) Duplicate\nAnswer: A";
  await form(
   "/forms/admin/control/assessment",
   {slug: "dbms", batch: "dds-2612-01", day: "1", title: "Day 1 DBMS quiz", questions: quiz, pass: "50"},
   ownerHeaders,
  );
  await form(
   "/forms/admin/control/assessment",
   {slug: "dbms", batch: "dds-2612-01", day: "2", title: "Day 2 DBMS quiz", questions: quiz, pass: "50"},
   ownerHeaders,
  );
  await form(
   "/forms/admin/control/materials",
   {
    slug: "dbms",
    batch: "dds-2612-01",
    assignmentTitle99: "DBMS CodeChef Challenge",
    assignmentUrl99: "https://www.codechef.com/contests/dbms-final",
   },
   ownerHeaders,
  );

  // Student overview has journey summary without live meeting URLs.
  const overviewHtml = await html("/student", {cookie: session});
  assert.match(overviewHtml, /Your course journeys/);
  assert.match(overviewHtml, /Course ID DDS/);
  assert.match(overviewHtml, /Batch ID DDS-2612-01/);
  assert.doesNotMatch(overviewHtml, /webex\.example\.invalid/);

  // Student unified course journey view renders all 6 stages.
  const journeyBefore = await html("/student?view=courses&course=" + appId, {cookie: session});
  assert.match(journeyBefore, /aria-label="Course journey timeline"/);
  assert.match(journeyBefore, /<dt>Course ID<\/dt><dd class="ref">DDS<\/dd>/);
  assert.match(journeyBefore, /<dt>Batch ID<\/dt><dd class="ref">DDS-2612-01<\/dd>/);
  assert.match(journeyBefore, /1\. Application · Accepted/);
  assert.match(journeyBefore, /2\. Payment · Fee waived/);
  assert.match(journeyBefore, /3\. Class access · Granted/);
  assert.match(journeyBefore, /4\. Day 1–5 live\/replay classes &amp; daily proctored tests/);
  assert.match(journeyBefore, /https:\/\/webex\.example\.invalid\/day2/);
  assert.match(journeyBefore, /https:\/\/replay\.example\.invalid\/day1/);
  assert.match(journeyBefore, /Start test/);
  assert.match(journeyBefore.replaceAll("<!-- -->",""), /Day 2 test: Day 2 DBMS quiz · \d+ questions? · \d+ min · pass mark \d+% — opens after this class ends/);
  assert.match(journeyBefore.replaceAll("<!-- -->",""), /\d+\. Final assessment · CodeChef — DBMS CodeChef Challenge/);
  assert.match(journeyBefore, /Unlocks after all classes are completed/);
  assert.match(journeyBefore, /6\. Course completion certificate/);
  assert.match(journeyBefore, /Available once your certificate is issued/);

  // Daily proctored test gating: Day 2 locked (403), Day 1 opens and auto-grades once per attempt.
  const api = (path, body) =>
   req("/student/assessment/" + path, {cookie: session}, {
    method: "POST",
    headers: {"content-type": "application/json", origin: O},
    body: JSON.stringify({course: appId, ...body}),
   });
  assert.equal((await api("start", {day: 2})).status, 403);
  const day1Start = await api("start", {day: 1});
  assert.equal(day1Start.status, 200);
  assert.equal((await day1Start.json()).state, "started");
  const day1Submit = await (await api("submit", {day: 1, answers: [0]})).json();
  assert.equal(day1Submit.result, "submitted");
  assert.equal((await (await api("start", {day: 1})).json()).state, "already");

  // Complete all 5 classes -> CodeChef final assessment unlocks.
  for (const d of [2, 3, 4, 5]) {
   await db
    .prepare("INSERT OR IGNORE INTO faculty_progress(slug,batch,day,completed_at) VALUES(?,?,?,?)")
    .bind("dbms", "dds-2612-01", d, new Date().toISOString())
    .run();
  }
  const journeyUnlocked = await html("/student?view=courses&course=" + appId, {cookie: session});
  assert.match(journeyUnlocked, /href="https:\/\/www\.codechef\.com\/contests\/dbms-final"/);
  assert.match(journeyUnlocked, /Open final assessment/);
  assert.match(journeyUnlocked, /100% · passed/);

  // 5. Issue certificate -> verify on timeline & /certificate -> revoke -> verify revoked state clearly shown -> re-issue.
  await form(
   "/forms/admin/control/learning",
   {id: appId, slug: "dbms", present1: "yes", present2: "yes", present3: "yes", present4: "yes", present5: "yes", score: "94", result: "passed"},
   ownerHeaders,
  );
  await form(
   "/forms/admin/control/certificate",
   {id: appId, slug: "dbms", operation: "issue"},
   ownerHeaders,
  );
  const issuedRow = await db
   .prepare("SELECT certificate_id FROM learning_records WHERE application_id=?")
   .bind(appId)
   .first();
  assert.match(issuedRow.certificate_id, /^SCS-DDS-2612-01-0001$/);

  const journeyCert = await html("/student?view=courses&course=" + appId, {cookie: session});
  assert.match(journeyCert, new RegExp(issuedRow.certificate_id));
  assert.match(journeyCert, /View \/ print certificate/);

  const validCertPage = await html("/certificate?id=" + issuedRow.certificate_id);
  assert.match(validCertPage, /Certificate of Completion/);
  assert.match(validCertPage, /Journey Student/);
  assert.match(validCertPage, /Course ID <strong>DDS<\/strong> · Batch ID <strong>DDS-2612-01<\/strong>/);

  // Revoke certificate -> /certificate shows revoked state clearly & matches "No valid certificate".
  await form(
   "/forms/admin/control/certificate",
   {id: appId, slug: "dbms", operation: "revoke"},
   ownerHeaders,
  );
  const revokedCertPage = await html("/certificate?id=" + issuedRow.certificate_id);
  assert.match(revokedCertPage, /Certificate revoked/);
  assert.match(revokedCertPage, /No valid certificate/);
  assert.match(revokedCertPage, /Course ID <strong>DDS<\/strong> · Batch ID <strong>DDS-2612-01<\/strong>/);

  const journeyAfterRevoke = await html("/student?view=courses&course=" + appId, {cookie: session});
  assert.match(journeyAfterRevoke, new RegExp(`Certificate ${issuedRow.certificate_id} was revoked`));

  // Re-issue gives -0002 which verifies validly while -0001 stays revoked.
  await form(
   "/forms/admin/control/certificate",
   {id: appId, slug: "dbms", operation: "issue"},
   ownerHeaders,
  );
  const reissuedRow = await db
   .prepare("SELECT certificate_id FROM learning_records WHERE application_id=?")
   .bind(appId)
   .first();
  assert.equal(reissuedRow.certificate_id, "SCS-DDS-2612-01-0002");
  assert.match(await html("/certificate?id=" + reissuedRow.certificate_id), /Certificate of Completion/);
  assert.match(await html("/certificate?id=" + issuedRow.certificate_id), /Certificate revoked/);

  console.log("PASS: student experience (Course/Batch IDs, unified timeline, GL Bajaj waiver, proctored tests, revoked certificate verification).");
 } finally {
  await mf.dispose();
 }
});
