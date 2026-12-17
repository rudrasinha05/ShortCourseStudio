import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { Miniflare, createFetchMock } from "miniflare";
import { activatePortal, scopedFetch } from "./helpers/scoped-fetch.mjs";

const origin = "https://site.test";
const root = "dist/server";
const modules = [
  "index.js",
  ...(await readdir(root, { recursive: true }))
    .filter((p) => /\.m?js$/.test(p) && p !== "index.js"),
].map((p) => ({ type: "ESModule", path: `${root}/${p}` }));

const ownerEmail = "owner@example.invalid";
const reminderSecret = "synthetic-reminder-secret-value-for-tests-1234";
const sentEmails = [];
const sentWhatsApp = [];

const fetchMock = createFetchMock();
fetchMock.disableNetConnect();
fetchMock
  .get("https://api.resend.com")
  .intercept({ path: "/emails", method: "POST" })
  .reply((opts) => {
    sentEmails.push(new Response(opts.body).text().then((t) => JSON.parse(t)));
    return { statusCode: 200, data: { id: "mock-email-" + sentEmails.length }, responseOptions: { headers: { "content-type": "application/json" } } };
  })
  .persist();
fetchMock
  .get("https://graph.facebook.com")
  .intercept({ path: "/v23.0/123456/messages", method: "POST" })
  .reply((opts) => {
    sentWhatsApp.push(new Response(opts.body).text().then((t) => JSON.parse(t)));
    return { statusCode: 200, data: { messages: [{ id: "mock-wa-" + sentWhatsApp.length }] }, responseOptions: { headers: { "content-type": "application/json" } } };
  })
  .persist();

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
    ADMIN_PASSWORD: "synthetic-admin-password-test",
    FACULTY_PAYOUT_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
    RESEND_API_KEY: "synthetic-resend-key",
    FACULTY_EMAIL_FROM: "Studio <faculty@example.invalid>",
    REMINDER_EMAIL_FROM: "Studio <reminders@example.invalid>",
    WHATSAPP_ACCESS_TOKEN: "synthetic-wa-token",
    WHATSAPP_PHONE_NUMBER_ID: "123456",
    WHATSAPP_API_VERSION: "v23.0",
    WHATSAPP_TEMPLATE_NAME: "class_reminder",
    WHATSAPP_TEMPLATE_LANGUAGE: "en",
    REMINDER_JOB_SECRET: reminderSecret,
    FACULTY_GOOGLE_CLIENT_ID: "google-id",
    FACULTY_GOOGLE_CLIENT_SECRET: "google-secret",
    FACULTY_GITHUB_CLIENT_ID: "github-id",
    FACULTY_GITHUB_CLIENT_SECRET: "github-secret",
  },
});

const actor = (id, email) => ({
  "oai-authenticated-user-id": id,
  "oai-authenticated-user-email": email,
});
const strip = (s) => s.replace(/<!--.*?-->/g, "");
const digest = (s) => createHash("sha256").update(s).digest("hex");
const cookieOf = (res, name = "__Host-scs-faculty") =>
  res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`))?.split(";")[0] ?? "";

const ownerHeaders = actor("site-owner", ownerEmail);
const studentHeaders = actor("student-u1", "learner@example.invalid");
const student2Headers = actor("student-u2", "locked@example.invalid");
const otherFacultyHeaders = actor("faculty-other", "other.faculty@example.invalid");
const admissionsHeaders = actor("admissions", "admissions.staff@example.invalid");
const academicHeaders = actor("academic-staff", "academic.staff@example.invalid");
const reportsHeaders = actor("reports-staff", "reports.staff@example.invalid");
const disabledStaffHeaders = actor("disabled-staff", "disabled.staff@example.invalid");

const req = (path, headers = {}, body, method) =>
  scopedFetch(mf, `${origin}${path}`, {
    method: method ?? (body ? "POST" : "GET"),
    redirect: "manual",
    headers: body
      ? { origin, "content-type": "application/x-www-form-urlencoded", ...headers }
      : headers,
    body: body ? new URLSearchParams(body).toString() : undefined,
  });

const rawPost = (path, fields, cookie = "") =>
  mf.dispatchFetch(`${origin}${path}`, {
    method: "POST",
    redirect: "manual",
    headers: {
      origin,
      "content-type": "application/x-www-form-urlencoded",
      ...(cookie ? { cookie } : {}),
    },
    body: new URLSearchParams(fields),
  });

const rawUpload = (path, fields, cookie = "") => {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.set(k, v);
  body.set("slidesFile", new File([new Uint8Array([0x50,0x4b,0x03,0x04,1,2,3,4,5,6,7,8,9,10])],"deck.pptx"));
  const r = new Request(`${origin}${path}`, { method: "POST", body });
  return r.arrayBuffer().then((bytes) => mf.dispatchFetch(r.url, { method: "POST", redirect: "manual", headers: { origin, "content-type": r.headers.get("content-type"), ...(cookie ? { cookie } : {}) }, body: bytes }));
};

const rawGet = async (path, cookie = "") => {
  const res = await mf.dispatchFetch(`${origin}${path}`, {
    redirect: "manual",
    headers: cookie ? { cookie } : {},
  });
  return { res, text: strip(await res.text()) };
};

try {
  const db = await mf.getD1Database("DB");
  for (const file of (await readdir("drizzle")).filter((f) => f.endsWith(".sql")).sort()) {
    for (const stmt of (await readFile(`drizzle/${file}`, "utf8")).split("--> statement-breakpoint")) {
      if (stmt.trim()) await db.prepare(stmt.trim()).run();
    }
  }

  // 1. Public course pages & /faculty-courses/[slug] keep faculty identity internal.
  const missingTemplate = await rawGet("/faculty-courses/python-for-data-analytics");
  assert.equal(missingTemplate.res.status, 404);
  assert.match(missingTemplate.text, /<h1>We could not find that page<\/h1>/);
  assert.doesNotMatch(missingTemplate.text, /Python for Data Analytics/);

  const templateCourse = await rawGet("/faculty-courses/data-analytics-anant-verma");
  assert.equal(templateCourse.res.status, 200);
  assert.match(templateCourse.text, /<h1>Data Analytics<\/h1>/);
  assert.match(templateCourse.text, /Batch announcement soon/);
  assert.match(templateCourse.text, /Applications open once the batch is announced\./);
  assert.doesNotMatch(templateCourse.text, /Anant Verma/);

  for (const publicPath of ["/", "/courses", "/courses/c-by-horesh-sir", "/courses/data-analytics-anant-verma"]) {
    const publicHtml = (await rawGet(publicPath)).text;
    for (const hiddenName of ["Horesh", "Anant Verma", "Mr Akul", "Neeraj Khanna"]) {
      assert.ok(!publicHtml.includes(hiddenName), `${publicPath} leaked ${hiddenName}`);
    }
  }

  // 2. /faculty/login states (signin, signup, OAuth options, verify error state).
  const loginHtml = (await rawGet("/faculty/login")).text;
  assert.match(loginHtml, /Sign in with Google/);
  assert.match(loginHtml, /Sign in with GitHub/);
  assert.match((await rawGet("/faculty/login?mode=verify")).text, /Sign in with your faculty account first/);

  // 3. Faculty registration -> onboarding profile -> email verification -> admin activation.
  const facultyEmail = "priya.nair@example.invalid";
  const signupRes = await rawPost("/faculty/auth/signup", {
    first_name: "Priya",
    last_name: "Nair",
    username: "priya.nair",
    phone: "+91 98111 22334",
    email: facultyEmail,
    password: "synthetic-faculty-pass-123",
    view: "",
  });
  assert.equal(signupRes.status, 303);
  assert.match(signupRes.headers.get("location") ?? "", /^\/profile\/complete\?role=faculty&next=%2Ffaculty&auth=email-sent$/);
  const facultyCookie = cookieOf(signupRes);
  assert.ok(facultyCookie);

  // Save onboarding profile.
  const onboardingBody = new FormData();
  onboardingBody.set("role", "faculty");
  onboardingBody.set("next", "/faculty");
  onboardingBody.set("phone", "+91 98111 22334");
  onboardingBody.set("department", "Computer Science");
  onboardingBody.set("designation", "Associate Professor");
  onboardingBody.set("qualification", "Ph.D. in Databases");
  onboardingBody.set("bio", "Teaches relational systems and SQL tuning.");
  const onboardingReq = new Request(`${origin}/profile/complete/save`, { method: "POST", body: onboardingBody });
  const onboardingRes = await mf.dispatchFetch(onboardingReq.url, {
    method: "POST",
    redirect: "manual",
    headers: {
      origin,
      cookie: facultyCookie,
      "content-type": onboardingReq.headers.get("content-type"),
    },
    body: await onboardingReq.arrayBuffer(),
  });
  assert.equal(onboardingRes.status, 303);

  // Unverified faculty sees verification prompt on /faculty and invalid verify-link prompt without token.
  assert.match((await rawGet("/faculty", facultyCookie)).text, /Verify your faculty email/);
  assert.match((await rawGet("/faculty/login?mode=verify", facultyCookie)).text, /This verification link is invalid or incomplete/);

  // Extract verification link from synthetic Resend email and verify.
  assert.equal(sentEmails.length, 1);
  const verifyEmail = await sentEmails[0];
  const verifyUrl = new URL(verifyEmail.text.match(/https:\/\/\S+/)[0]);
  const verifyRes = await rawPost("/faculty/auth/verify", { token: verifyUrl.searchParams.get("token") }, facultyCookie);
  assert.equal(verifyRes.headers.get("location"), "/faculty?auth=email-verified");
  assert.match((await rawGet("/faculty/login?mode=verify", facultyCookie)).text, /already verified/);

  // Release 0.1.3: a verified faculty account that finished onboarding gets its faculty profile automatically.
  const preActivation = (await rawGet("/faculty", facultyCookie)).text;
  assert.match(preActivation, /Faculty Portal/);

  // Admin creates & activates faculty profile + second faculty for isolation tests.
  const addRes = await req("/forms/admin/faculty", ownerHeaders, {
    name: "Priya Nair",
    email: facultyEmail,
    department: "Computer Science",
    designation: "Associate Professor",
    qualification: "Ph.D. in Databases",
    bio: "Teaches relational systems and SQL tuning.",
  });
  assert.match(addRes.headers.get("location") ?? "", /portalMessage=(faculty-added|duplicate-email)/);
  await req("/forms/admin/faculty", ownerHeaders, {
    name: "Other Faculty",
    email: "other.faculty@example.invalid",
    department: "Data Science",
    designation: "Assistant Professor",
    qualification: "M.Tech",
    bio: "",
  });
  const priyaId = (await db.prepare("SELECT id FROM faculty_profiles WHERE email=?").bind(facultyEmail).first()).id;
  const otherId = (await db.prepare("SELECT id FROM faculty_profiles WHERE email=?").bind("other.faculty@example.invalid").first()).id;

  // Empty states across all Faculty Portal tabs before any assignments/proposals.
  const verifiedWelcome = (await rawGet("/faculty?auth=email-verified", facultyCookie)).text;
  assert.match(verifiedWelcome, /Email verified\. Your Faculty Portal access is active\./);
  assert.match(verifiedWelcome, /No batches are assigned to you yet/);
  assert.match((await rawGet("/faculty?view=teaching", facultyCookie)).text, /No batches assigned yet\./);
  assert.match((await rawGet("/faculty?view=proposals", facultyCookie)).text, /No course proposals submitted yet\./);
  const emptyIncome = (await rawGet("/faculty?view=income", facultyCookie)).text;
  assert.match(emptyIncome, /No assigned batches with recorded income yet\./);
  assert.match(emptyIncome, /No income updates recorded yet\./);

  // Admin disables and re-enables faculty -> disabled-with-reason state shown.
  await req("/forms/admin/faculty-active", ownerHeaders, { id: priyaId, active: "no" });
  const disabledFacultyHtml = (await rawGet("/faculty", facultyCookie)).text;
  assert.match(disabledFacultyHtml, /Faculty access is disabled/);
  assert.match(disabledFacultyHtml, /currently inactive/);
  await req("/forms/admin/faculty-active", ownerHeaders, { id: priyaId, active: "yes" });

  // 4. Proposal lifecycle: invalid -> submit -> revision requested -> resubmit -> approve.
  const baseProposal = {
    title: "Applied SQL Systems by Priya Nair",
    track: "Database Management Systems",
    format: "exclusive",
    summary: "Learn relational design, indexing and query tuning in five practical sessions.",
    outcome: "Deliver a normalised SQL schema and tuned reporting queries.",
    level: "Beginner",
    tools: "SQLite and DB Browser",
    syllabusUrl: "https://syllabus.example.invalid/sql.pdf",
    ...Object.fromEntries([1, 2, 3, 4, 5].flatMap((d) => [[`topic${d}`, `SQL Topic ${d}`], [`practical${d}`, `SQL Lab ${d}`]])),
  };
  const badProp = await rawPost("/forms/faculty/proposal", { ...baseProposal, syllabusUrl: "http://insecure.example.invalid/sql.pdf" }, facultyCookie);
  assert.match(badProp.headers.get("location") ?? "", /message=invalid/);
  assert.match((await rawGet(badProp.headers.get("location"), facultyCookie)).text, /Could not submit the proposal/);

  const firstProp = await rawPost("/forms/faculty/proposal", { ...baseProposal, title: "Draft SQL Course" }, facultyCookie);
  assert.match(firstProp.headers.get("location") ?? "", /message=submitted/);
  const firstPropId = (await db.prepare("SELECT id FROM faculty_proposals WHERE title='Draft SQL Course'").first()).id;

  const revRes = await req("/forms/admin/control/proposal-revision", ownerHeaders, {
    slug: "dbms",
    id: firstPropId,
    note: "Add an indexing lab to Day 4.",
  });
  assert.match(revRes.headers.get("location") ?? "", /controlMessage=saved/);
  assert.match((await rawGet("/faculty", facultyCookie)).text, /1 course proposal needs revision/);
  assert.match((await rawGet("/faculty?view=proposals", facultyCookie)).text, /Revision note:.*Add an indexing lab to Day 4\./);
  assert.match(strip(await (await req("/admin?section=faculty&view=proposals", ownerHeaders)).text()), /Revision note:.*Add an indexing lab to Day 4\./);

  // Resubmit the revised proposal (Release 0.1.4: PDF uploads are a single completed-form PDF, covered in portals.mjs) & approve it.
  const resubmit = await rawPost("/forms/faculty/proposal", baseProposal, facultyCookie);
  assert.match(resubmit.headers.get("location") ?? "", /message=submitted/);

  const approvedPropId = (await db.prepare("SELECT id FROM faculty_proposals WHERE title=?").bind(baseProposal.title).first()).id;
  const courseSlug = `faculty-${approvedPropId}`;
  assert.match((await req("/forms/admin/proposal", ownerHeaders, { id: approvedPropId, decision: "approved" })).headers.get("location") ?? "", /proposal-reviewed/);

  // Verify public course page & homepage strip instructor identity while internal portals keep it.
  const publicApproved = (await rawGet(`/courses/${courseSlug}`)).text;
  assert.match(publicApproved, /<h1>Applied SQL Systems<\/h1>/);
  assert.match(publicApproved, /Priya Nair/);
  const homeAfterApprove = (await rawGet("/")).text;
  assert.doesNotMatch(homeAfterApprove, /Priya Nair/);

  // 5. Open course batch + record assignment & income + verify reassignment lock.
  await req("/forms/admin/course", ownerHeaders, {
    slug: courseSlug,
    title: baseProposal.title,
    blurb: baseProposal.summary,
    outcome: baseProposal.outcome,
    batch: "batch-1",
    status: "open",
    schedule: "10–14 December 2026",
    mode: "Online",
    ...Object.fromEntries([0, 1, 2, 3, 4].flatMap((i) => [[`topic${i}`, `SQL Day ${i + 1}`], [`practical${i}`, `Practice ${i + 1}`]])),
  });
  const assignSave = await req("/forms/admin/assignment", ownerHeaders, {
    slug: courseSlug,
    batch: "batch-1",
    faculty: priyaId,
    earned: "5000",
    paid: "1500",
  });
  assert.match(assignSave.headers.get("location") ?? "", /assignment-saved/);
  // Reassigning after income is recorded is blocked.
  const reassignBlocked = await req("/forms/admin/assignment", ownerHeaders, {
    slug: courseSlug,
    batch: "batch-1",
    faculty: otherId,
    earned: "5000",
    paid: "1500",
  });
  assert.match(reassignBlocked.headers.get("location") ?? "", /assignment-invalid/);

  // Faculty teaching & income tabs retain internal title and Course ID / Batch ID.
  const teachingBefore = (await rawGet("/faculty?view=teaching", facultyCookie)).text;
  assert.match(teachingBefore, /Applied SQL Systems by Priya Nair/);
  assert.match(teachingBefore, /Course ID <code>ASS/);
  assert.match(teachingBefore, /No enrolled students in this batch yet\./);
  const incomeInternal = (await rawGet("/faculty?view=income", facultyCookie)).text;
  assert.match(incomeInternal, /₹5,000/);
  assert.match(incomeInternal, /₹1,500/);
  assert.match(incomeInternal, /₹3,500/);

  // 6. Enroll one student and keep a second student accepted WITHOUT class access.
  const applyRes = await req("/forms/apply", studentHeaders, {
    slug: courseSlug,
    name: "Aditi Student",
    email: "learner@example.invalid",
    college: "GL Bajaj",
    consent: "yes",
    privacy_version: "2026-12-02",
    phone: "+919876543210",
    programme: "B.Tech CSE",
    year: "3",
    whatsappReminders: "yes",
  });
  const appId = applyRes.headers.get("location").match(/ref=(SCS-[A-F0-9]{20})/)[1];
  await req("/forms/admin/review", ownerHeaders, { id: appId, review: "accepted" });
  await req("/forms/admin/class-access", ownerHeaders, { id: appId, grant: "yes" });

  const apply2Res = await req("/forms/apply", student2Headers, {
    slug: courseSlug,
    name: "Locked Student",
    email: "locked@example.invalid",
    college: "GL Bajaj",
    consent: "yes",
    privacy_version: "2026-12-02",
  });
  const lockedAppId = apply2Res.headers.get("location").match(/ref=(SCS-[A-F0-9]{20})/)[1];
  await req("/forms/admin/review", ownerHeaders, { id: lockedAppId, review: "accepted" });

  // 7. Day 1-5 schedule, slides lock (until class ends), progress & daily test.
  const toIst = (ms) => new Date(ms + 19_800_000).toISOString().slice(0, 16);
  const now = Date.now();
  const day1Start = toIst(now + 48 * 3600_000);
  const day1End = toIst(now + 50 * 3600_000);
  const day2Start = toIst(now - 5 * 3600_000);
  const day2End = toIst(now - 2 * 3600_000);
  const day3Start = toIst(now + 3 * 3600_000);
  const day3End = toIst(now + 6 * 3600_000);

  for (const [day, start, end, live] of [
    ["1", day1Start, day1End, "https://meet.example.invalid/day1"],
    ["2", day2Start, day2End, "https://meet.example.invalid/day2"],
    ["3", day3Start, day3End, "https://meet.example.invalid/day3"],
  ]) {
    const sRes = await rawPost("/forms/faculty/session", { slug: courseSlug, batch: "batch-1", day, start, end, live, replay: "" }, facultyCookie);
    assert.match(sRes.headers.get("location") ?? "", /message=session-saved/);
  }
  await rawUpload("/forms/faculty/slides", {
    slug: courseSlug, batch: "batch-1", day: "1", slidesTitle: "Day 1 Locked Deck", recordingUrl: "",
  }, facultyCookie);
  await rawUpload("/forms/faculty/slides", {
    slug: courseSlug, batch: "batch-1", day: "2", slidesTitle: "Day 2 Finished Deck", recordingUrl: "",
  }, facultyCookie);
  await rawPost("/forms/faculty/assessment", {
    slug: courseSlug, batch: "batch-1", day: "1",
    title: "Day 1 SQL Check",
    pass: "50",
    minutes: "20",
    questions: "Q: What is a primary key?\nA) Unique row identifier\nB) Duplicate label\nAnswer: A",
  }, facultyCookie);

  // Before Day 1 ends: Day 1 slides & test are LOCKED for students, Day 2 slides are UNLOCKED.
  assert.match((await rawGet("/faculty?view=teaching", facultyCookie)).text, /Slides locked until class ends/);
  const studentCourseLocked = strip(await (await req(`/student?view=courses&course=${appId}`, studentHeaders)).text());
  assert.ok(!studentCourseLocked.includes("Day 1 Locked Deck"));
  assert.match(studentCourseLocked, /Slides unlock after this class ends\./);
  assert.equal((await req(`/api/class-slides?slug=${courseSlug}&batch=batch-1&day=1`, studentHeaders)).status, 404);
  assert.equal((await req(`/api/class-slides?slug=${courseSlug}&batch=batch-1&day=2`, studentHeaders)).status, 200);
  assert.match(studentCourseLocked, /opens after this class ends\./);
  assert.match(studentCourseLocked, /Download slides: Day 2 Finished Deck/);

  // Faculty marks Day 1 complete -> Day 1 slides & test unlock.
  assert.match((await rawPost("/forms/faculty/progress", { slug: courseSlug, batch: "batch-1", day: "1", done: "yes" }, facultyCookie)).headers.get("location") ?? "", /progress-saved/);
  assert.match((await rawGet("/faculty?view=teaching", facultyCookie)).text, /Slides unlocked for students/);
  const studentCourseUnlocked = strip(await (await req(`/student?view=courses&course=${appId}`, studentHeaders)).text());
  assert.match(studentCourseUnlocked, /Download slides: Day 1 Locked Deck/);
  assert.match(studentCourseUnlocked, /Start test \(20 min, proctored\)/);

  // 8. Staff Portal lifecycle: denied / disabled-with-reason / admissions / academic / reports.
  assert.match(strip(await (await req("/staff", studentHeaders)).text()), /Check your account/);
  await req("/forms/admin/control/staff", ownerHeaders, { email: "admissions.staff@example.invalid", role: "admissions", active: "yes" });
  await req("/forms/admin/control/staff", ownerHeaders, { email: "academic.staff@example.invalid", role: "academic", active: "yes" });
  await req("/forms/admin/control/staff", ownerHeaders, { email: "reports.staff@example.invalid", role: "reports", active: "yes" });
  await req("/forms/admin/control/staff", ownerHeaders, { email: "disabled.staff@example.invalid", role: "academic", active: "no" });

  const admissionsSession = { ...admissionsHeaders, cookie: (await activatePortal(mf, admissionsHeaders, "/staff")).cookie };
  const academicSession = { ...academicHeaders, cookie: (await activatePortal(mf, academicHeaders, "/staff")).cookie };
  const reportsSession = { ...reportsHeaders, cookie: (await activatePortal(mf, reportsHeaders, "/staff")).cookie };

  assert.match(strip(await (await req("/staff", disabledStaffHeaders)).text()), /Your staff access \(academic\) is currently disabled/);
  assert.match(strip(await (await req("/staff?q=no-match-xyz", admissionsSession)).text()), /No matching applications found/);

  const academicHtml = strip(await (await req("/staff", academicSession)).text());
  assert.match(academicHtml, /Save attendance and result/);
  assert.match(academicHtml, /Attendance and results are locked until class access is granted/);

  // Academic staff saves attendance & final result for enrolled student.
  const learnSave = await req("/forms/admin/control/learning", academicSession, {
    staff: "yes",
    id: appId,
    score: "88",
    result: "passed",
    present1: "yes",
    present2: "yes",
  });
  assert.equal(learnSave.headers.get("location"), "/staff?message=saved#applications");
  assert.match(strip(await (await req("/staff?message=saved", academicSession)).text()), /Change saved\./);

  // Faculty teaching view displays enrolled student attendance & result.
  const teachingAfterLearn = (await rawGet("/faculty?view=teaching", facultyCookie)).text;
  assert.match(teachingAfterLearn, /1\/1 attended/);
  assert.match(teachingAfterLearn, /Aditi Student/);
  assert.match(teachingAfterLearn, /2\/5 days/);
  assert.match(teachingAfterLearn, /passed · 88%/);

  // Reports staff sees batch summary.
  const reportsHtml = strip(await (await req("/staff", reportsSession)).text());
  assert.match(reportsHtml, /Applied SQL Systems by Priya Nair/);
  assert.match(reportsHtml, /1 enrolled/);

  // 9. Class reminders (/jobs/class-reminders) -> sends email & WhatsApp to student + active faculty, suppresses duplicates.
  await rawPost("/forms/faculty/reminder-contact", { enabled: "yes", whatsapp: "+91 98111 22334" }, facultyCookie);
  assert.equal((await req("/jobs/class-reminders", {}, {})).status, 404);
  assert.equal((await req("/jobs/class-reminders", { Authorization: "Bearer wrong-secret" }, {})).status, 404);

  sentEmails.length = 0;
  sentWhatsApp.length = 0;
  const jobRes = await req("/jobs/class-reminders", { Authorization: `Bearer ${reminderSecret}` }, {});
  assert.equal(jobRes.status, 200);
  const jobJson = await jobRes.json();
  assert.deepEqual(jobJson, { channels: { email: true, whatsapp: true }, accepted: 4, failed: 0, skipped: 0, more: false });
  const deliveredEmails = await Promise.all(sentEmails);
  const deliveredWhatsApp = await Promise.all(sentWhatsApp);
  assert.deepEqual(deliveredEmails.flatMap((m) => m.to).sort(), ["learner@example.invalid", facultyEmail]);
  assert.match(deliveredEmails.find((m) => m.to[0] === facultyEmail).text, /\/faculty\?view=teaching/);
  assert.match(deliveredEmails.find((m) => m.to[0] === "learner@example.invalid").text, /\/student\?view=courses/);
  assert.deepEqual(deliveredWhatsApp.map((m) => m.to).sort(), ["919811122334", "919876543210"]);

  const repeatJob = await (await req("/jobs/class-reminders", { Authorization: `Bearer ${reminderSecret}` }, {})).json();
  assert.deepEqual(repeatJob, { channels: { email: true, whatsapp: true }, accepted: 0, failed: 0, skipped: 4, more: false });

  // 10. Payout bank details: encrypted, masked, role-isolated (owner-only reveal + audit log).
  const accountNum = "0000123456789012";
  const saveBank = await rawPost("/faculty/payout-bank", {
    intent: "save",
    holder: "Priya Nair",
    bank: "Synthetic National Bank",
    account: accountNum,
    confirm: accountNum,
    ifsc: "snbk0123456",
  }, facultyCookie);
  assert.equal(saveBank.headers.get("location"), "/faculty?view=income&bankStatus=saved#payout-bank");

  const storedBank = await db.prepare("SELECT encrypted_details FROM faculty_payout_accounts WHERE faculty_id=?").bind(priyaId).first();
  assert.match(storedBank.encrypted_details, /^v1\.[\w+/=]+\.[\w+/=]+$/);
  assert.ok(!storedBank.encrypted_details.includes(accountNum));
  assert.ok(!storedBank.encrypted_details.includes("SNBK0123456"));

  const maskedFacultyView = (await rawGet("/faculty?view=income", facultyCookie)).text;
  assert.match(maskedFacultyView, /Account ending in 9012/);
  assert.ok(!maskedFacultyView.includes(accountNum));
  assert.ok(!maskedFacultyView.includes("SNBK0123456"));

  // Delegated admin, staff, students, and other faculty cannot reveal or view payout bank details.
  const delegateId = "delegate-1";
  await db.prepare("INSERT INTO delegated_admins (id,email,google_subject,added_by,created_at) VALUES (?,?,?,?,?)")
    .bind(delegateId, "delegate@example.invalid", "sub-del", ownerEmail, new Date().toISOString()).run();
  const delegateRaw = randomBytes(32).toString("hex");
  await db.prepare("INSERT INTO portal_sessions (key,role,account,expires_at) VALUES (?,'admin',?,?)")
    .bind(digest(delegateRaw), `delegated-admin:${delegateId}`, Date.now() + 3600_000).run();
  const delegateHeaders = { cookie: `__Host-scs-active-portal=${delegateRaw}` };

  for (const denied of [studentHeaders, admissionsSession, academicSession, reportsSession, otherFacultyHeaders, { cookie: facultyCookie }, delegateHeaders]) {
    assert.equal((await req("/admin/payout-bank/reveal", denied, { faculty: priyaId })).status, 403);
  }
  const delegateAdminPage = (await rawGet("/admin?section=faculty&view=payouts", delegateHeaders.cookie)).text;
  assert.doesNotMatch(delegateAdminPage, /Show bank details|Account ending in|Payout bank details/);

  const { cookie: ownerPortalCookie } = await activatePortal(mf, ownerHeaders, "/admin");
  const ownerPayoutPanel = strip(await (await req("/admin?section=faculty&view=payouts", { ...ownerHeaders, cookie: ownerPortalCookie })).text());
  assert.match(ownerPayoutPanel, /Show bank details/);
  assert.ok(!ownerPayoutPanel.includes(accountNum));

  const revealed = await req("/admin/payout-bank/reveal", { ...ownerHeaders, cookie: ownerPortalCookie }, { faculty: priyaId });
  assert.equal(revealed.status, 200);
  assert.deepEqual((await revealed.json()).details, {
    holder: "Priya Nair",
    bank: "Synthetic National Bank",
    account: accountNum,
    ifsc: "SNBK0123456",
  });
  const revealAudit = await db.prepare("SELECT actor,action,target FROM admin_audit WHERE action='view faculty payout bank details' AND target=?").bind(priyaId).first();
  assert.deepEqual(revealAudit, { actor: ownerEmail, action: "view faculty payout bank details", target: priyaId });

  console.log("PASS: faculty-and-classes end-to-end lifecycle, slides lock, staff roles, reminders, payout bank isolation, and public faculty identity hiding.");
} finally {
  await mf.dispose();
  await fetchMock.close();
}
