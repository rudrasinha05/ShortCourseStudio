import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { Miniflare, createFetchMock } from "miniflare";
import { activatePortal, scopedFetch } from "./helpers/scoped-fetch.mjs";
const EXTRA={roll_no:"21CS1001",city:"Greater Noida",state:"Uttar Pradesh",pincode:"201310",address:"B-12, Sector Alpha, Greater Noida",college_address:"Plot 2, Knowledge Park III, Greater Noida",father_name:"Ramesh Kumar",mother_name:"Sunita Devi",alt_phone:"9123456780",leetcode_id:"leet_user",codechef_id:"chef_user",dob:"2004-05-17",gender:"male",graduation_year:"2028",career_goal:"Software developer",heard_from:"Friend or senior"};

const ORIGIN = "https://site.test";
const SERVER_ROOT = "dist/server";
const OWNER_EMAIL = "owner@example.invalid";
const KEY_SECRET = "synthetic-qa-key-secret";
const WEBHOOK_SECRET = "synthetic-qa-webhook-secret";
const JSON_HEADERS = { "content-type": "application/json" };

const ownerActor = {
  "oai-authenticated-user-id": "qa-owner",
  "oai-authenticated-user-email": OWNER_EMAIL,
};

const hmac = (value, secret) =>
  createHmac("sha256", secret).update(value).digest("hex");

const strip = (s) => s.replace(/<!--.*?-->/g, "");

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7wAAAABJRU5ErkJggg==",
  "base64",
);

async function loadModules() {
  const files = [
    "index.js",
    ...(await readdir(SERVER_ROOT, { recursive: true })).filter(
      (p) => /\.m?js$/.test(p) && p !== "index.js",
    ),
  ];
  return files.map((p) => ({
    type: "ESModule",
    path: `${SERVER_ROOT}/${p.replaceAll("\\", "/")}`,
  }));
}

async function migrate(db) {
  const sqlFiles = (await readdir("drizzle"))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of sqlFiles) {
    const raw = await readFile(`drizzle/${file}`, "utf8");
    for (const stmt of raw.split("--> statement-breakpoint")) {
      if (stmt.trim()) await db.prepare(stmt.trim()).run();
    }
  }
}

function createClients(mf) {
  const req = (path, headers = {}, opts = {}) =>
    scopedFetch(mf, ORIGIN + path, {
      redirect: "manual",
      ...opts,
      headers: { ...headers, ...opts.headers },
    });

  const html = async (path, headers = {}, opts = {}) => {
    const res = await req(path, headers, opts);
    assert.equal(res.status, 200, `${path} returned ${res.status}`);
    return strip(await res.text());
  };

  const form = (path, fields, headers = {}) =>
    req(path, headers, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        origin: ORIGIN,
      },
      body: new URLSearchParams(fields).toString(),
    });

  const jsonPost = (path, body, headers = {}) =>
    req(path, headers, {
      method: "POST",
      headers: { ...JSON_HEADERS, origin: ORIGIN },
      body: JSON.stringify(body),
    });

  const cookieOf = (res, name) =>
    res.headers
      .getSetCookie()
      .find((x) => x.startsWith(`${name}=`))
      ?.split(";")[0] ?? "";

  const uploadForm = async (path, formData, headers = {}) => {
    const native = new Request(ORIGIN + path, {
      method: "POST",
      headers: { origin: ORIGIN, ...headers },
      body: formData,
    });
    return req(
      path,
      {},
      {
        method: "POST",
        headers: Object.fromEntries(native.headers),
        body: await native.arrayBuffer(),
      },
    );
  };

  return { req, html, form, jsonPost, cookieOf, uploadForm };
}

test("Round 2 QA Journeys 1-3: Student, Faculty/Admin, and Payment Exception end-to-end walkthroughs", async () => {
  const modules = await loadModules();
  const fetchMock = createFetchMock();
  fetchMock.disableNetConnect();

  const sentEmails = [];
  fetchMock
    .get("https://api.resend.com")
    .intercept({ path: "/emails", method: "POST" })
    .reply((opts) => {
      sentEmails.push(new Response(opts.body).text().then((t) => JSON.parse(t)));
      return {
        statusCode: 200,
        data: { id: "qa-email-" + sentEmails.length },
        responseOptions: { headers: JSON_HEADERS },
      };
    })
    .persist();

  const razorpay = fetchMock.get("https://api.razorpay.com");

  const mf = new Miniflare({
    modulesRoot: SERVER_ROOT,
    modules,
    compatibilityDate: "2026-05-15",
    compatibilityFlags: ["nodejs_compat"],
    d1Databases: ["DB"],
    r2Buckets: ["BUCKET"],
    fetchMock,
    bindings: {
      SITE_ADMIN_EMAIL: OWNER_EMAIL,
      PAYMENTS_MODE: "live",
      RAZORPAY_KEY_ID: "rzp_live_synthetic_qa",
      RAZORPAY_KEY_SECRET: KEY_SECRET,
      RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
      RESEND_API_KEY: "re_synthetic_qa",
      FACULTY_EMAIL_FROM: "Studio <faculty@example.invalid>",
      OTP_EMAIL_FROM: "Studio <verify@example.invalid>",
      FACULTY_PAYOUT_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
    },
  });

  const { req, html, form, jsonPost, cookieOf, uploadForm } = createClients(mf);

  try {
    const db = await mf.getD1Database("DB");
    await migrate(db);
    await seedFixtureCourses(db,{cOpen:false});

    const ist = (ms) => new Date(ms + 330 * 60e3).toISOString().slice(0, 16);
    const now = Date.now();

    // Open DBMS with a custom batch code for Journey 1.
    await db
      .prepare(
        "INSERT INTO course_settings(slug,batch,status,schedule,mode) VALUES(?,?,?,?,?)",
      )
      .bind(
        "dbms",
        "dds-2612-01",
        "open",
        "Starts 15 December 2026 at 6:00 PM IST",
        "Online",
      )
      .run();

    // =========================================================================
    // JOURNEY 1: Student applies -> sees Course/Batch ID -> billing -> Razorpay
    // order & verify -> unified Student Portal timeline -> proctored test ->
    // certificate & public verification.
    // =========================================================================
    const stuSignup = await form("/student/auth/signup", {
      full_name: "Aarav Paid Student",
      email: "aarav.paid@example.invalid",
      username: "aarav.paid",
      password: "Qa9#rVt2$mK8z",
      return_to: "/student",
    });
    assert.equal(stuSignup.status, 303);
    const stuSession = cookieOf(stuSignup, "__Host-scs-active-portal");
    assert.ok(stuSession);

    const onboardingForm = new FormData();
    for (const [k, v] of Object.entries({
      role: "student",
      consent: "yes",
      privacy_version: "2026-12-02",
      next: "/student",
      college_pick: "__other",

      college_name: "External Engineering Institute",
      programme: "B.Tech CSE",
      academic_year: "3",
      phone: "+91 9811111101",
    })) {
      onboardingForm.set(k, v);
    }
    for (const [k, v] of Object.entries(EXTRA)) if (!onboardingForm.has(k)) onboardingForm.set(k, v);
    const savedOnb = await uploadForm("/profile/complete/save", onboardingForm, {
      cookie: stuSession,
    });
    assert.equal(savedOnb.status, 303);
    await db.prepare("UPDATE student_onboarding SET email_verified_at=? WHERE student_id=(SELECT id FROM student_accounts WHERE username='aarav.paid')").bind(new Date().toISOString()).run();

    // 1a. Apply page displays Course ID & Batch ID.
    const applyPage = await html("/apply?course=dbms", { cookie: stuSession });
    assert.match(applyPage, /<dt>Course ID<\/dt><dd class="ref">DDS<\/dd>/);
    assert.match(
      applyPage,
      /<dt>Batch ID<\/dt><dd class="ref">DDS-2612-01<\/dd>/,
    );

    const applied = await form(
      "/forms/apply",
      {
        slug: "dbms",
        batch: "dds-2612-01",
        detailed: "yes",
        name: "Aarav Paid Student",
        email: "aarav.paid@example.invalid",
        phone: "+91 9811111101",
        college: "External Engineering Institute",
        programme: "B.Tech CSE",
        year: "3",
        consent: "yes",
        privacy_version: "2026-12-02",
      },
      { cookie: stuSession },
    );
    assert.equal(applied.status, 303);
    const billingLoc = applied.headers.get("location");
    assert.match(billingLoc, /^\/apply\/billing\?ref=SCS-/);
    const j1AppId = new URL(billingLoc, ORIGIN).searchParams.get("ref");
    const j1AppCookie = cookieOf(applied, "scs_application");
    assert.ok(j1AppCookie);
    const j1Token = j1AppCookie.split("=")[1].split(".")[1];
    const j1Cookies = `${stuSession}; ${j1AppCookie}`;

    // 1b. Billing page shows Course ID & Batch ID; save billing -> /apply/payment.
    const billingPage = await html(billingLoc, { cookie: j1Cookies });
    assert.match(billingPage, /Course ID <strong>DDS<\/strong>/);
    assert.match(billingPage, /Batch ID <strong>DDS-2612-01<\/strong>/);

    const savedBilling = await form(
      "/apply/billing/save",
      {
        ref: j1AppId,
        consent: "yes",
        privacy_version: "2026-12-02",
        name: "Aarav Paid Student",
        addressLine: "14 Knowledge Park",
        addressExtra: "Sector 62",
        city: "Greater Noida",
        state: "Uttar Pradesh",
        pin: "201310",
      },
      { cookie: j1Cookies },
    );
    assert.equal(savedBilling.status, 303);
    assert.equal(
      savedBilling.headers.get("location"),
      `/apply/payment?ref=${j1AppId}`,
    );

    const paymentPage = await html(`/apply/payment?ref=${j1AppId}`, {
      cookie: j1Cookies,
    });
    assert.match(paymentPage, /Course payment/);
    assert.match(paymentPage, /Pay ₹/);

    // 1c. Create Razorpay order & verify payment via mock Razorpay API.
    const appRow = await db
      .prepare("SELECT amount FROM applications WHERE id=?")
      .bind(j1AppId)
      .first();
    const orderJ1 = "order_QAJourney1";
    const payJ1 = "pay_QAJourney1";
    razorpay
      .intercept({ path: "/v1/orders", method: "POST" })
      .reply(
        200,
        { id: orderJ1, amount: appRow.amount, currency: "INR", status: "created" },
        { headers: JSON_HEADERS },
      );

    const orderRes = await jsonPost(
      "/api/payments/order",
      { id: j1AppId, token: j1Token },
      { cookie: j1Cookies },
    );
    assert.equal(orderRes.status, 200);
    const orderJson = await orderRes.json();
    assert.equal(orderJson.orderId, orderJ1);
    assert.equal(orderJson.mode, "live");

    razorpay
      .intercept({ path: `/v1/payments/${payJ1}`, method: "GET" })
      .reply(
        200,
        {
          id: payJ1,
          order_id: orderJ1,
          amount: appRow.amount,
          currency: "INR",
          status: "captured",
        },
        { headers: JSON_HEADERS },
      );

    const verifyRes = await jsonPost(
      "/api/payments/verify",
      {
        id: j1AppId,
        token: j1Token,
        razorpay_order_id: orderJ1,
        razorpay_payment_id: payJ1,
        razorpay_signature: hmac(`${orderJ1}|${payJ1}`, KEY_SECRET),
      },
      { cookie: j1Cookies },
    );
    assert.equal(verifyRes.status, 200);
    assert.equal((await verifyRes.json()).paymentState, "paid");

    const j1PaidRow = await db
      .prepare(
        "SELECT review_state, payment_state, class_access FROM applications WHERE id=?",
      )
      .bind(j1AppId)
      .first();
    assert.equal(j1PaidRow.payment_state, "paid");
    assert.equal(j1PaidRow.class_access, 1);

    // Configure Day 1 (ended) + Day 2 (upcoming) + Day 1 proctored test + CodeChef link.
    await form(
      "/forms/admin/sessions",
      {
        slug: "dbms",
        batch: "dds-2612-01",
        start1: ist(now - 7200e3),
        end1: ist(now - 3600e3),
        live1: "https://meet.example.invalid/dds-day1",
        replay1: "https://replay.example.invalid/dds-day1",
        start2: ist(now + 3600e3),
        end2: ist(now + 7200e3),
        live2: "https://meet.example.invalid/dds-day2",
      },
      ownerActor,
    );
    await form(
      "/forms/admin/control/assessment",
      {
        slug: "dbms",
        batch: "dds-2612-01",
        day: "1",
        title: "Day 1 Relational Keys Test",
        questions:
          "Q: Which key uniquely identifies each row?\nA) Primary key\nB) Foreign key\nAnswer: A",
        pass: "50",
        minutes: "15",
      },
      ownerActor,
    );
    await form(
      "/forms/admin/control/materials",
      {
        slug: "dbms",
        batch: "dds-2612-01",
        assignmentTitle99: "DBMS Final CodeChef Contest",
        assignmentUrl99: "https://www.codechef.com/contests/dds-qa",
      },
      ownerActor,
    );

    // 1d. Unified Student Portal timeline displays all stages & Course/Batch IDs.
    const timelineHtml = await html(`/student?view=courses&course=${j1AppId}`, {
      cookie: stuSession,
    });
    assert.match(timelineHtml, /aria-label="Course journey timeline"/);
    assert.match(timelineHtml, /<dt>Course ID<\/dt><dd class="ref">DDS<\/dd>/);
    assert.match(
      timelineHtml,
      /<dt>Batch ID<\/dt><dd class="ref">DDS-2612-01<\/dd>/,
    );
    assert.match(timelineHtml, /2\. Payment · Payment verified/);
    assert.match(timelineHtml, /3\. Class access · Granted/);
    assert.match(timelineHtml, /https:\/\/replay\.example\.invalid\/dds-day1/);
    assert.match(timelineHtml, /https:\/\/meet\.example\.invalid\/dds-day2/);

    // 1e. Proctored test flow: page renders, start returns questions (no answer key),
    // save heartbeat works, submit auto-grades 100%, repeat start is blocked.
    const testPage = await html(
      `/student/assessment?course=${j1AppId}&day=1`,
      { cookie: stuSession },
    );
    assert.match(testPage, /Day 1 Relational Keys Test/);
    assert.doesNotMatch(testPage, /Answer: A/);

    const testStart = await jsonPost(
      "/student/assessment/start",
      { course: j1AppId, day: 1 },
      { cookie: stuSession },
    );
    assert.equal(testStart.status, 200);
    const startJson = await testStart.json();
    assert.equal(startJson.state, "started");
    assert.equal(startJson.questions.length, 1);
    assert.equal(startJson.questions[0].answer, undefined);

    const saveEvent = await jsonPost(
      "/student/assessment/event",
      { course: j1AppId, day: 1, kind: "save", answers: [0] },
      { cookie: stuSession },
    );
    assert.equal(saveEvent.status, 200);

    const testSubmit = await jsonPost(
      "/student/assessment/submit",
      { course: j1AppId, day: 1, answers: [0] },
      { cookie: stuSession },
    );
    assert.equal(testSubmit.status, 200);
    assert.equal((await testSubmit.json()).result, "submitted");

    const testResultHtml = await html(
      `/student/assessment?course=${j1AppId}&day=1`,
      { cookie: stuSession },
    );
    assert.match(testResultHtml, /Your result: 1\/1 \(100%\)/);
    assert.match(testResultHtml, /Passed/);

    // 1f. Admin records passing learning outcome & issues certificate -> public verification.
    await form(
      "/forms/admin/control/learning",
      {
        id: j1AppId,
        slug: "dbms",
        present1: "yes",
        present2: "yes",
        present3: "yes",
        present4: "yes",
        present5: "yes",
        score: "96",
        result: "passed",
      },
      ownerActor,
    );
    await form(
      "/forms/admin/control/certificate",
      { id: j1AppId, slug: "dbms", operation: "issue" },
      ownerActor,
    );
    const j1Cert = await db
      .prepare("SELECT certificate_id FROM learning_records WHERE application_id=?")
      .bind(j1AppId)
      .first();
    assert.match(j1Cert.certificate_id, /^SCS-DDS-2612-01-0001$/);

    const timelineWithCert = await html(
      `/student?view=courses&course=${j1AppId}`,
      { cookie: stuSession },
    );
    assert.match(timelineWithCert, new RegExp(j1Cert.certificate_id));
    assert.match(timelineWithCert, /View \/ print certificate/);

    // Public verification without cookies
    const publicCertHtml = await html(`/certificate?id=${j1Cert.certificate_id}`);
    assert.match(publicCertHtml, /Certificate of Completion/);
    assert.match(publicCertHtml, /Aarav Paid Student/);
    assert.match(
      publicCertHtml,
      /Course ID <strong>DDS<\/strong> · Batch ID <strong>DDS-2612-01<\/strong>/,
    );

    // =========================================================================
    // JOURNEY 2: Faculty registers/activates -> proposes/teaches batch ->
    // Admin Launch a batch (both v128 faculty dropdown & admissions dropdown) ->
    // GL Bajaj ID verification -> ₹0 enrollment -> attendance/result -> issue/revoke cert.
    // =========================================================================
    const facultyEmail = "meera.qa@example.invalid";
    const facSignup = await form("/faculty/auth/signup", {
      first_name: "Meera",
      last_name: "Kulkarni",
      username: "meera.kulkarni",
      phone: "+91 98222 11000",
      email: facultyEmail,
      password: "qa-faculty-password-123",
      view: "",
    });
    assert.equal(facSignup.status, 303);
    const facCookie = cookieOf(facSignup, "__Host-scs-faculty");
    assert.ok(facCookie);

    const facOnb = new FormData();
    facOnb.set("role", "faculty");
    facOnb.set("next", "/faculty");
    facOnb.set("phone", "+91 98222 11000");
    facOnb.set("department", "Computer Science");
    facOnb.set("designation", "Associate Professor");
    facOnb.set("qualification", "Ph.D.");
    facOnb.set("bio", "Distributed systems and backend architectures.");
    const facOnbRes = await uploadForm("/profile/complete/save", facOnb, {
      cookie: facCookie,
    });
    assert.equal(facOnbRes.status, 303);

    assert.ok(sentEmails.length >= 1, "Expected faculty verification email");
    const facVerifyMail = await sentEmails[sentEmails.length - 1];
    const facVerifyUrl = new URL(facVerifyMail.text.match(/https:\/\/\S+/)[0]);
    const facVerifyRes = await form(
      "/faculty/auth/verify",
      { token: facVerifyUrl.searchParams.get("token") },
      { cookie: facCookie },
    );
    assert.equal(
      facVerifyRes.headers.get("location"),
      "/faculty?auth=email-verified",
    );

    // Admin adds & activates Meera Kulkarni + an inactive faculty to verify dropdown filtering.
    await form(
      "/forms/admin/faculty",
      {
        name: "Meera Kulkarni",
        email: facultyEmail,
        department: "Computer Science",
        designation: "Associate Professor",
        qualification: "Ph.D.",
        bio: "Distributed systems and backend architectures.",
      },
      ownerActor,
    );
    await form(
      "/forms/admin/faculty",
      {
        name: "Arjun Rao",
        email: "arjun.qa@example.invalid",
        department: "CSE",
        designation: "Assistant Professor",
        qualification: "M.Tech",
        bio: "Cloud labs.",
      },
      ownerActor,
    );
    await form(
      "/forms/admin/faculty",
      {
        name: "Dormant QA Faculty",
        email: "dormant.qa@example.invalid",
        department: "CSE",
        designation: "Lecturer",
        qualification: "M.Tech",
        bio: "",
      },
      ownerActor,
    );
    const meeraId = (
      await db
        .prepare("SELECT id FROM faculty_profiles WHERE email=?")
        .bind(facultyEmail)
        .first()
    ).id;
    const arjunId = (
      await db
        .prepare("SELECT id FROM faculty_profiles WHERE email=?")
        .bind("arjun.qa@example.invalid")
        .first()
    ).id;
    const dormantId = (
      await db
        .prepare("SELECT id FROM faculty_profiles WHERE email=?")
        .bind("dormant.qa@example.invalid")
        .first()
    ).id;
    await form(
      "/forms/admin/faculty-active",
      { id: dormantId, active: "no" },
      ownerActor,
    );

    // Faculty proposes a course; Admin approves and publishes it.
    const propFields = {
      title: "Cloud Systems Lab by Meera Kulkarni",
      track: "Database Management Systems",
      format: "exclusive",
      summary: "Five practical labs on containers, queues, and edge workers.",
      outcome: "Deploy resilient worker APIs with automated telemetry.",
      level: "Intermediate",
      tools: "Wrangler, SQLite, Docker",
      syllabusUrl: "https://syllabus.example.invalid/cloud-lab.pdf",
      ...Object.fromEntries(
        [1, 2, 3, 4, 5].flatMap((d) => [
          [`topic${d}`, `Cloud Topic ${d}`],
          [`practical${d}`, `Cloud Lab ${d}`],
        ]),
      ),
    };
    const propRes = await form("/forms/faculty/proposal", propFields, {
      cookie: facCookie,
    });
    assert.match(propRes.headers.get("location") ?? "", /message=submitted/);
    const propRow = await db
      .prepare("SELECT id FROM faculty_proposals WHERE title=?")
      .bind(propFields.title)
      .first();
    const j2Slug = `faculty-${propRow.id}`;
    await form(
      "/forms/admin/proposal",
      { id: propRow.id, decision: "approved" },
      ownerActor,
    );
    await form(
      "/forms/admin/course",
      {
        slug: j2Slug,
        title: propFields.title,
        blurb: propFields.summary,
        outcome: propFields.outcome,
        batch: "batch-1",
        status: "soon",
        schedule: "10–14 January 2027",
        mode: "Online",
        ...Object.fromEntries(
          [0, 1, 2, 3, 4].flatMap((i) => [
            [`topic${i}`, `Cloud Day ${i + 1}`],
            [`practical${i}`, `Cloud Lab ${i + 1}`],
          ]),
        ),
      },
      ownerActor,
    );

    // Verify BOTH Launch-a-batch (v128 faculty dropdown) & Admissions faculty dropdown
    // show active Meera Kulkarni and exclude inactive Dormant QA Faculty.
    const launchHtml = await html(
      `/admin/batches?course=${j2Slug}`,
      ownerActor,
    );
    assert.match(launchHtml, /id="launch-wizard"/);
    assert.match(launchHtml, /Meera Kulkarni/);
    assert.doesNotMatch(launchHtml, /Dormant QA Faculty/);

    const launched = await form(
      "/forms/admin/control/batch-switch",
      {
        slug: j2Slug,
        batch: "batch-1",
        batchAction: "new",
        nextBatch: "",
        structuredSchedule: "1",
        batchStart: "2027-01-20T18:00",
        deliveryMode: "online",
        fee: "1499",
        applicationLimit: "40",
        closesAt: "2027-01-19T23:59",
        paymentPaused: "no",
        faculty: meeraId,
        openApplications: "yes",
      },
      ownerActor,
    );
    assert.match(launched.headers.get("location") ?? "", /controlMessage=saved/);
    const j2Settings = await db
      .prepare("SELECT batch, status FROM course_settings WHERE slug=?")
      .bind(j2Slug)
      .first();
    assert.equal(j2Settings.status, "open");
    const j2Batch = j2Settings.batch;

    const admissionsHtml = await html(
      `/admin?section=courses&view=admissions&course=${j2Slug}`,
      ownerActor,
    );
    assert.match(admissionsHtml, /Instructor for this batch/);
    assert.match(admissionsHtml, /Meera Kulkarni/);
    assert.match(admissionsHtml, /Arjun Rao/);
    assert.doesNotMatch(admissionsHtml, /Dormant QA Faculty/);

    const intakeReassign = await form(
      "/forms/admin/intake",
      {
        slug: j2Slug,
        batch: j2Batch,
        structuredSchedule: "1",
        batchStart: "2027-01-20T18:00",
        deliveryMode: "online",
        faculty: arjunId,
        status: "open",
      },
      ownerActor,
    );
    assert.match(
      intakeReassign.headers.get("location") ?? "",
      /intakeMessage=intake-faculty-saved/,
    );
    const intakeRestore = await form(
      "/forms/admin/intake",
      {
        slug: j2Slug,
        batch: j2Batch,
        structuredSchedule: "1",
        batchStart: "2027-01-20T18:00",
        deliveryMode: "online",
        faculty: meeraId,
        status: "open",
      },
      ownerActor,
    );
    assert.match(
      intakeRestore.headers.get("location") ?? "",
      /intakeMessage=intake-faculty-saved/,
    );

    // GL Bajaj student signs up, uploads College ID, Admin verifies -> ₹0 enrollment.
    const glSignup = await form("/student/auth/signup", {
      full_name: "Kavya GL Bajaj",
      email: "kavya.gl@glbajaj.invalid",
      username: "kavya.glbajaj",
      password: "Gl4!xPq7#hD2m",
      return_to: "/student",
    });
    const glSession = cookieOf(glSignup, "__Host-scs-active-portal");
    assert.ok(glSession);

    const glForm = new FormData();
    for (const [k, v] of Object.entries({
      role: "student",
      consent: "yes",
      privacy_version: "2026-12-02",
      next: "/student",
      college_type: "glbajaj",
      college_pick: "__glbajaj",
      programme: "B.Tech — CSE",
      academic_year: "3",
      phone: "+91 9833333302",
    })) {
      glForm.set(k, v);
    }
    for (const [k, v] of Object.entries(EXTRA)) if (!glForm.has(k)) glForm.set(k, v);
    glForm.set("college_id", new File([png], "college-id.png", { type: "image/png" }));
    assert.equal(
      (await uploadForm("/profile/complete/save", glForm, { cookie: glSession }))
        .status,
      303,
    );
    const glStudentId = (
      await db
        .prepare("SELECT id FROM student_accounts WHERE username='kavya.glbajaj'")
        .first()
    ).id;
    await db.prepare("UPDATE student_onboarding SET email_verified_at=? WHERE student_id=?").bind(new Date().toISOString(), glStudentId).run();
    const glApplyPage = await html(`/apply?course=${j2Slug}`, {
      cookie: glSession,
    });
    assert.doesNotMatch(glApplyPage, /Verified GL Bajaj student|fee waiver/i);

    const glApplied = await form(
      "/forms/apply",
      {
        slug: j2Slug,
        batch: j2Batch,
        detailed: "yes",
        name: "Kavya GL Bajaj",
        email: "kavya.gl@glbajaj.invalid",
        phone: "+91 9833333302",
        college: "GL Bajaj Institute of Technology",
        programme: "B.Tech — CSE",
        year: "3",
        consent: "yes",
        privacy_version: "2026-12-02",
      },
      { cookie: glSession },
    );
    assert.equal(glApplied.status, 303);
    // Everyone, including GL Bajaj students, is sent on to billing and payment.
    assert.match(glApplied.headers.get("location"), /^\/apply\/billing\?ref=SCS-/);
    const j2AppId = new URL(glApplied.headers.get("location"), ORIGIN).searchParams.get("ref");
    const glReceiptLoc = "/apply?ref=" + j2AppId;
    // Older waived records still exist; model one so the rest of the journey stays covered.
    await db.prepare("UPDATE applications SET amount=0,payment_state='waived',review_state='accepted',class_access=1 WHERE id=?").bind(j2AppId).run();
    const glReceiptCookie = cookieOf(glApplied, "scs_application");
    const glReceiptHtml = await html(glReceiptLoc, {
      cookie: `${glSession}; ${glReceiptCookie}`,
    });
    assert.match(glReceiptHtml, /Enrollment confirmed/);
    assert.match(glReceiptHtml, /Fee waived — ₹0/);

    // Faculty schedules Day 1, marks Day 1 complete, and sees student on /faculty?view=teaching.
    await form(
      "/forms/faculty/session",
      {
        slug: j2Slug,
        batch: j2Batch,
        day: "1",
        start: ist(now - 7200e3),
        end: ist(now - 3600e3),
        live: "https://meet.example.invalid/cloud-day1",
        replay: "https://replay.example.invalid/cloud-day1",
      },
      { cookie: facCookie },
    );
    {
      const body = new FormData();
      for (const [k, v] of Object.entries({ slug: j2Slug, batch: j2Batch, day: "1", slidesTitle: "Cloud Day 1 Deck", recordingUrl: "" })) body.set(k, v);
      body.set("slidesFile", new File([new Uint8Array([0x50,0x4b,0x03,0x04,1,2,3,4,5,6,7,8,9,10])],"deck.pptx"));
      const r = new Request(ORIGIN + "/forms/faculty/slides", { method: "POST", body });
      const up = await req("/forms/faculty/slides", { cookie: facCookie, origin: ORIGIN, "content-type": r.headers.get("content-type") }, { method: "POST", body: await r.arrayBuffer() });
      assert.match(up.headers.get("location") ?? "", /slides-saved/);
    }
    await form(
      "/forms/faculty/progress",
      { slug: j2Slug, batch: j2Batch, day: "1", done: "yes" },
      { cookie: facCookie },
    );

    const facTeaching = await html("/faculty?view=teaching", {
      cookie: facCookie,
    });
    assert.match(facTeaching, /Cloud Systems Lab by Meera Kulkarni/);
    assert.match(facTeaching, /Kavya GL Bajaj/);
    assert.match(facTeaching, /Slides unlocked for students/);

    // Admin marks attendance & result, issues certificate, verifies, then revokes certificate.
    await form(
      "/forms/admin/control/learning",
      {
        id: j2AppId,
        slug: j2Slug,
        present1: "yes",
        present2: "yes",
        present3: "yes",
        present4: "yes",
        present5: "yes",
        score: "91",
        result: "passed",
      },
      ownerActor,
    );
    await form(
      "/forms/admin/control/certificate",
      { id: j2AppId, slug: j2Slug, operation: "issue" },
      ownerActor,
    );
    const j2Cert = await db
      .prepare("SELECT certificate_id FROM learning_records WHERE application_id=?")
      .bind(j2AppId)
      .first();
    assert.ok(j2Cert?.certificate_id);

    const validJ2Cert = await html(`/certificate?id=${j2Cert.certificate_id}`);
    assert.match(validJ2Cert, /Certificate of Completion/);
    assert.match(validJ2Cert, /Kavya GL Bajaj/);

    await form(
      "/forms/admin/control/certificate",
      { id: j2AppId, slug: j2Slug, operation: "revoke" },
      ownerActor,
    );
    const revokedJ2Cert = await html(`/certificate?id=${j2Cert.certificate_id}`);
    assert.match(revokedJ2Cert, /Certificate revoked/);
    assert.match(revokedJ2Cert, /No valid certificate/);

    // =========================================================================
    // JOURNEY 3: Payment exceptions — Wrong-mode order -> clear student error ->
    // Admin /admin/payments/reset with audit log -> student retries & pays;
    // plus declined paid refund exception queue.
    // =========================================================================
    await db
      .prepare(
        "INSERT INTO course_settings(slug,batch,status,schedule,mode) VALUES(?,?,?,?,?)",
      )
      .bind(
        "python-for-data-analytics",
        "batch-1",
        "open",
        "Starts 22 December 2026 at 7:00 PM IST",
        "Online",
      )
      .run();

    const j3Stu = {
      "oai-authenticated-user-id": "qa-stu-j3",
      "oai-authenticated-user-email": "j3.student@example.invalid",
    };
    const j3Create = await jsonPost(
      "/api/applications",
      {
        slug: "python-for-data-analytics",
        name: "Rohan Exception Student",
        email: "j3.student@example.invalid",
        college: "External Institute",
        consent: true,
      },
      j3Stu,
    );
    assert.equal(j3Create.status, 201);
    const { id: j3AppId, token: j3Token } = await j3Create.json();
    const j3Cookie = `scs_application=${j3AppId}.${j3Token}`;

    await form(
      "/apply/billing/save",
      {
        ref: j3AppId,
        consent: "yes",
        privacy_version: "2026-12-02",
        name: "Rohan Exception Student",
        addressLine: "88 Sector 18",
        addressExtra: "",
        city: "Noida",
        state: "Uttar Pradesh",
        pin: "201301",
      },
      { ...j3Stu, cookie: j3Cookie },
    );

    // Simulate a legacy/wrong-mode order created in test mode while site is live.
    await db
      .prepare(
        "UPDATE applications SET order_id='order_WrongModeQA', payment_order_mode='test' WHERE id=?",
      )
      .bind(j3AppId)
      .run();

    const wrongPaymentHtml = await html(`/apply/payment?ref=${j3AppId}`, {
      ...j3Stu,
      cookie: j3Cookie,
    });
    assert.match(
      wrongPaymentHtml,
      /Checkout order needs a reset before payment/,
    );
    assert.match(wrongPaymentHtml, /created in test mode/i);
    assert.doesNotMatch(wrongPaymentHtml, /Pay ₹/);

    const blockedOrderRes = await jsonPost(
      "/api/payments/order",
      { id: j3AppId, token: j3Token },
      { ...j3Stu, cookie: j3Cookie },
    );
    assert.equal(blockedOrderRes.status, 409);

    // Admin sees exception in Overview & Finance, resets via /admin/payments/reset with audit log.
    const adminOverviewBefore = await html("/admin", ownerActor);
    assert.match(adminOverviewBefore, /Wrong-mode payment orders(?:<!-- -->)? \(1\)/);

    const resetRes = await form(
      "/admin/payments/reset",
      { id: j3AppId, reason: "QA wrong-mode recovery", financeQ: j3AppId },
      ownerActor,
    );
    assert.equal(resetRes.status, 303);
    assert.match(
      resetRes.headers.get("location") ?? "",
      /financeMessage=order-reset/,
    );

    const auditEntry = await db
      .prepare(
        "SELECT actor, action, previous, next FROM admin_audit WHERE target=? ORDER BY id DESC LIMIT 1",
      )
      .bind(j3AppId)
      .first();
    assert.equal(auditEntry.actor, OWNER_EMAIL);
    assert.match(
      auditEntry.action,
      /reset wrong-mode payment order \(test -> live\): QA wrong-mode recovery/,
    );
    assert.match(auditEntry.previous, /order_WrongModeQA/);

    // Student retries payment on /apply/payment and completes live checkout.
    const paymentReadyHtml = await html(`/apply/payment?ref=${j3AppId}`, {
      ...j3Stu,
      cookie: j3Cookie,
    });
    assert.match(paymentReadyHtml, /Pay ₹/);

    const j3Amt = (
      await db
        .prepare("SELECT amount FROM applications WHERE id=?")
        .bind(j3AppId)
        .first()
    ).amount;
    const j3NewOrder = "order_LiveRetryQA";
    const j3NewPay = "pay_LiveRetryQA";
    razorpay
      .intercept({ path: "/v1/orders", method: "POST" })
      .reply(
        200,
        { id: j3NewOrder, amount: j3Amt, currency: "INR", status: "created" },
        { headers: JSON_HEADERS },
      );
    const retryOrder = await jsonPost(
      "/api/payments/order",
      { id: j3AppId, token: j3Token },
      { ...j3Stu, cookie: j3Cookie },
    );
    assert.equal(retryOrder.status, 200);
    assert.equal((await retryOrder.json()).orderId, j3NewOrder);

    razorpay
      .intercept({ path: `/v1/payments/${j3NewPay}`, method: "GET" })
      .reply(
        200,
        {
          id: j3NewPay,
          order_id: j3NewOrder,
          amount: j3Amt,
          currency: "INR",
          status: "captured",
        },
        { headers: JSON_HEADERS },
      );
    const retryVerify = await jsonPost(
      "/api/payments/verify",
      {
        id: j3AppId,
        token: j3Token,
        razorpay_order_id: j3NewOrder,
        razorpay_payment_id: j3NewPay,
        razorpay_signature: hmac(`${j3NewOrder}|${j3NewPay}`, KEY_SECRET),
      },
      { ...j3Stu, cookie: j3Cookie },
    );
    assert.equal(retryVerify.status, 200);
    assert.equal((await retryVerify.json()).paymentState, "paid");

    // Declined paid refund exception queue: decline a paid application -> appears in Overview & Finance refund-due queue.
    const declinePaidRes = await form(
      "/forms/admin/review",
      { id: j3AppId, slug: "python-for-data-analytics", review: "declined" },
      ownerActor,
    );
    assert.equal(declinePaidRes.status, 303);

    const overviewRefund = await html("/admin", ownerActor);
    assert.match(overviewRefund, /Declined paid refunds(?:<!-- -->)? \(1\)/);

    const refundLedger = await html(
      "/admin?section=finance&view=finance-ledger&financeCheck=refund-due",
      ownerActor,
    );
    assert.match(refundLedger, new RegExp(j3AppId));
    assert.match(
      refundLedger,
      /Refund review required: application declined after payment/,
    );
    assert.doesNotMatch(refundLedger, /Rohan Exception Student/);

    // Webhook refund.processed clears the refund exception queue.
    const refundPayload = JSON.stringify({
      event: "refund.processed",
      payload: {
        refund: {
          entity: {
            id: "rfnd_QA3Full",
            payment_id: j3NewPay,
            amount: j3Amt,
            currency: "INR",
            status: "processed",
          },
        },
      },
    });
    const refundWebhook = await req(
      "/api/payments/webhook",
      {},
      {
        method: "POST",
        headers: {
          ...JSON_HEADERS,
          "x-razorpay-signature": hmac(refundPayload, WEBHOOK_SECRET),
        },
        body: refundPayload,
      },
    );
    assert.equal(refundWebhook.status, 200);
    const refundedRow = await db
      .prepare("SELECT payment_state, class_access FROM applications WHERE id=?")
      .bind(j3AppId)
      .first();
    assert.equal(refundedRow.payment_state, "refunded");
    assert.equal(refundedRow.class_access, 0);

    // =========================================================================
    // REGRESSION TESTS FOR ROUND 2 RISKS
    // =========================================================================
    // 1. Public faculty-name isolation (built-in + newly approved faculty course).
    for (const publicPath of [
      "/",
      "/courses",
      "/courses/c-by-horesh-sir",
      "/courses/data-analytics-anant-verma",
      `/courses/${j2Slug}`,
    ]) {
      const pubHtml = await html(publicPath);
      for (const secretName of [
        "Horesh",
        "Anant Verma",
        "Mr Akul",
        "Neeraj Khanna",
        "Meera Kulkarni",
      ]) {
        if (publicPath === `/courses/${j2Slug}`) continue; // approved course pages now show the instructor by design (Release 0.1.1)
        assert.ok(
          !pubHtml.includes(secretName),
          `${publicPath} leaked faculty name ${secretName}`,
        );
      }
    }

    // 2. Error boundary & friendly 404 verification.
    const notFoundPage = await req("/qa-nonexistent-page-404");
    assert.equal(notFoundPage.status, 404);
    const notFoundHtml = strip(await notFoundPage.text());
    assert.match(notFoundHtml, /We could not find that page/);
    assert.doesNotMatch(notFoundHtml, /RAZORPAY_KEY_SECRET|synthetic-qa/);

    const errSource = await readFile("app/error.tsx", "utf8");
    assert.match(errSource, /Something went wrong/);
    assert.doesNotMatch(errSource, /error\.stack|error\.message/);

    // 3. CSRF Sec-Fetch-Site: same-site rejection across sensitive endpoints.
    const csrfTargets = [
      ["POST", "/forms/apply", { slug: "dbms" }, "form", j3Stu],
      ["POST", "/apply/billing/save", { ref: j3AppId }, "form", j3Stu],
      ["POST", "/forms/admin/course", { slug: "dbms" }, "form", ownerActor],
      ["POST", "/api/applications", { slug: "dbms" }, "json", j3Stu],
      ["POST", "/admin/payments/reset", { id: j3AppId }, "json", ownerActor],
    ];
    for (const [method, path, body, kind, actor] of csrfTargets) {
      const res = await req(path, actor, {
        method,
        headers: {
          "Sec-Fetch-Site": "same-site",
          "content-type":
            kind === "json"
              ? "application/json"
              : "application/x-www-form-urlencoded",
        },
        body:
          kind === "json"
            ? JSON.stringify(body)
            : new URLSearchParams(body).toString(),
      });
      assert.equal(res.status, 403, `${path} must reject Sec-Fetch-Site: same-site`);
    }

    // 4. Rate-limit enforcement on /forms/status & /api/applications.
    const rateIp = { "cf-connecting-ip": "198.51.100.200" };
    for (let i = 0; i < 30; i++) {
      const r = await mf.dispatchFetch(ORIGIN + "/forms/status", {
        method: "POST",
        redirect: "manual",
        headers: {
          ...rateIp,
          origin: ORIGIN,
          "content-type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ id: j1AppId, code: "0".repeat(64) }),
      });
      assert.equal(r.status, 303);
    }
    const statusRate429 = await mf.dispatchFetch(ORIGIN + "/forms/status", {
      method: "POST",
      redirect: "manual",
      headers: {
        ...rateIp,
        origin: ORIGIN,
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ id: j1AppId, code: "0".repeat(64) }),
    });
    assert.equal(statusRate429.status, 429);

    const rateStu = {
      "oai-authenticated-user-id": "qa-rate-stu",
      "oai-authenticated-user-email": "rate.qa@example.invalid",
    };
    const rateStuSession = (await activatePortal(mf, rateStu, "/student"))
      .cookie;
    for (let i = 0; i < 20; i++) {
      const r = await mf.dispatchFetch(ORIGIN + "/api/applications", {
        method: "POST",
        headers: {
          ...rateStu,
          cookie: rateStuSession,
          origin: ORIGIN,
          ...JSON_HEADERS,
        },
        body: JSON.stringify({ slug: "dbms", consent: false }),
      });
      assert.equal(r.status, 400);
    }
    const applyRate429 = await mf.dispatchFetch(ORIGIN + "/api/applications", {
      method: "POST",
      headers: {
        ...rateStu,
        cookie: rateStuSession,
        origin: ORIGIN,
        ...JSON_HEADERS,
      },
      body: JSON.stringify({ slug: "dbms", consent: false }),
    });
    assert.equal(applyRate429.status, 429);
    assert.equal(applyRate429.headers.get("retry-after"), "900");

    console.log(
      "PASS: QA Journeys 1-3 + Round 2 regressions (404/error, CSRF same-site, rate limits, public faculty-name isolation).",
    );
  } finally {
    await mf.dispose();
    await fetchMock.close();
  }
});
