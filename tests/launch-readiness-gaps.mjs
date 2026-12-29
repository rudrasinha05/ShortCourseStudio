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

test("launch readiness gaps: waived CRASH_SLUG records, YYMM-NN certs and the college switcher", async () => {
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
 const location = (r) => r.headers.get("location");
 const cookie = (r) =>
  r.headers
   .getSetCookie()
   .find((x) => x.startsWith("__Host-scs-active-portal="))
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
  const bucket = await mf.getR2Bucket("BUCKET");
  for (const file of (await readdir("drizzle")).filter((x) => x.endsWith(".sql")).sort()) {
   for (const sql of (await readFile("drizzle/" + file, "utf8")).split("--> statement-breakpoint")) {
    if (sql.trim()) await db.prepare(sql.trim()).run();
   }
  }
 await seedFixtureCourses(db,{cOpen:false});
  for (const slug of [
   "c-by-horesh-sir",
   "dbms",
   "python-for-data-analytics",
   "computer-networks",
  ]) {
   await db
    .prepare(
     "INSERT INTO course_settings(slug,batch,status,schedule,mode) VALUES(?,'batch-1','open','Starts 15 December 2026 at 6:00 PM IST','Online')",
    )
    .bind(slug)
    .run();
  }

  // 1. GL Bajaj waived CRASH_SLUG attendance, results, class-access toggle, and certificate in Admin UI.
  {
   const signup = await form("/student/auth/signup", {
    full_name: "Waived C Student",
    email: "waived@glbajaj.invalid",
    username: "waived.c.student",
    password: "Tq8$wLp3!zN7x",
    return_to: "/student",
   });
   assert.equal(signup.status, 303);
   const session = cookie(signup);
   assert.ok(session);
   const {id: studentId} = await db
    .prepare("SELECT id FROM student_accounts WHERE username='waived.c.student'")
    .first();

   const fd = new FormData();
   for (const [k, v] of Object.entries({
    role: "student",
    consent: "yes",
    privacy_version: "2026-12-02",
    next: "/student",
    college_type: "glbajaj",
    college_pick: "__glbajaj",
    programme: "B.Tech CSE AI",
    academic_year: "3",
    phone: "+91 9811111111",
   })) {
    fd.set(k, v);
   }
   assert.equal((await uploadProfile(session, fd)).status, 303);

   const r = await req(
    "/api/applications",
    {cookie: session},
    {
     method: "POST",
     headers: {"content-type": "application/json"},
     body: JSON.stringify({
      slug: "c-by-horesh-sir",
      name: "Waived C Student",
      email: "waived@glbajaj.invalid",
      college: "GL Bajaj Institute of Technology",
      consent: true,
     }),
    },
   );
   assert.equal(r.status, 201, await r.clone().text());
   const {id: appId, feeWaived} = await r.json();
   assert.ok(!feeWaived, "GL Bajaj students are treated like everyone else: no automatic waiver");
   // Older waived records still exist; model one so the admin screens below keep being covered.
   await db.prepare("UPDATE applications SET amount=0,payment_state='waived',review_state='accepted',class_access=1 WHERE id=?").bind(appId).run();

   const appRow = await db
    .prepare("SELECT slug,payment_state,review_state,class_access,amount FROM applications WHERE id=?")
    .bind(appId)
    .first();
   assert.deepEqual(appRow, {
    slug: "c-by-horesh-sir",
    payment_state: "waived",
    review_state: "accepted",
    class_access: 1,
    amount: 0,
   });

   const adminAppRes = await req(
    "/admin?section=students&view=applications&application=" + appId,
    ownerHeaders,
   );
   assert.equal(adminAppRes.status, 200);
   const adminHtml = await adminAppRes.text();
   assert.match(adminHtml, /action="\/forms\/admin\/class-access"/);
   assert.match(adminHtml, /Revoke class access/);
   assert.match(adminHtml, /action="\/forms\/admin\/control\/learning"/);
   assert.match(adminHtml, /Save attendance and result/);

   const revoke = await form(
    "/forms/admin/class-access",
    {id: appId, slug: "c-by-horesh-sir", grant: "no"},
    ownerHeaders,
   );
   assert.equal(revoke.status, 303);
   assert.match(location(revoke), /access-saved/);
   const revokedHtml = await (
    await req(
     "/admin?section=students&view=applications&application=" + appId,
     ownerHeaders,
    )
   ).text();
   assert.match(revokedHtml, /Grant class access/);
   assert.doesNotMatch(revokedHtml, /action="\/forms\/admin\/control\/learning"/);

   const regrant = await form(
    "/forms/admin/class-access",
    {id: appId, slug: "c-by-horesh-sir", grant: "yes"},
    ownerHeaders,
   );
   assert.equal(regrant.status, 303);
   assert.match(location(regrant), /access-saved/);

   const learnRes = await form(
    "/forms/admin/control/learning",
    {
     id: appId,
     slug: "c-by-horesh-sir",
     present1: "yes",
     present2: "yes",
     score: "94",
     result: "passed",
    },
    ownerHeaders,
   );
   assert.equal(learnRes.status, 303);
   assert.match(location(learnRes), /controlMessage=saved/);

   const readyCertHtml = await (
    await req(
     "/admin?section=students&view=applications&application=" + appId,
     ownerHeaders,
    )
   ).text();
   assert.match(readyCertHtml, /action="\/forms\/admin\/control\/certificate"/);
   assert.match(readyCertHtml, /Issue certificate/);

   const issueRes = await form(
    "/forms/admin/control/certificate",
    {id: appId, slug: "c-by-horesh-sir", operation: "issue"},
    ownerHeaders,
   );
   assert.equal(issueRes.status, 303);
   assert.match(location(issueRes), /controlMessage=saved/);

   const learning = await db
    .prepare("SELECT attendance,score,result,certificate_id FROM learning_records WHERE application_id=?")
    .bind(appId)
    .first();
   assert.equal(learning.score, 94);
   assert.equal(learning.result, "passed");
   assert.deepEqual(JSON.parse(learning.attendance), [1, 2]);
   assert.match(learning.certificate_id, /^SCS-[A-Z0-9]{2,6}-\d{4}-B1-0001$/);
  }

  // 2. YYMM-NN batch ID certificate verification breakdown on /certificate.
  {
   await db
    .prepare("UPDATE course_settings SET status='closed' WHERE slug='dbms'")
    .run();
   const switched = await form(
    "/forms/admin/control/batch-switch",
    {
     slug: "dbms",
     batch: "batch-1",
     batchAction: "new",
     nextBatch: "",
     schedule: "Starts 10 January 2027 at 6:00 PM IST",
     deliveryMode: "Online",
     opensAt: "2099-12-01T10:00",
     closesAt: "2099-12-31T10:00",
    },
    ownerHeaders,
   );
   assert.equal(switched.status, 303);
   assert.match(location(switched), /controlMessage=saved/);

   const settings = await db
    .prepare("SELECT batch,status FROM course_settings WHERE slug='dbms'")
    .first();
   assert.match(settings.batch, /^[a-z0-9]{2,6}-\d{4}-\d{2}$/);
   assert.equal(settings.status, "soon");

   await db
    .prepare("UPDATE course_settings SET status='open' WHERE slug='dbms'")
    .run();

   const loginRes = await form("/student/auth/signin", {
    username: "waived.c.student",
    password: "Tq8$wLp3!zN7x",
    return_to: "/student",
   });
   const session = cookie(loginRes);
   assert.ok(session);

   const r = await req(
    "/api/applications",
    {cookie: session},
    {
     method: "POST",
     headers: {"content-type": "application/json"},
     body: JSON.stringify({
      slug: "dbms",
      name: "Waived C Student",
      email: "waived@glbajaj.invalid",
      college: "GL Bajaj Institute of Technology",
      consent: true,
     }),
    },
   );
   assert.equal(r.status, 201, await r.clone().text());
   const {id: dbmsAppId} = await r.json();
   await db.prepare("UPDATE applications SET amount=0,payment_state='waived',review_state='accepted',class_access=1 WHERE id=?").bind(dbmsAppId).run();

   assert.match(
    location(
     await form(
      "/forms/admin/control/learning",
      {
       id: dbmsAppId,
       slug: "dbms",
       present1: "yes",
       score: "88",
       result: "passed",
      },
      ownerHeaders,
     ),
    ),
    /controlMessage=saved/,
   );
   assert.match(
    location(
     await form(
      "/forms/admin/control/certificate",
      {id: dbmsAppId, slug: "dbms", operation: "issue"},
      ownerHeaders,
     ),
    ),
    /controlMessage=saved/,
   );

   const certRow = await db
    .prepare("SELECT certificate_id FROM learning_records WHERE application_id=?")
    .bind(dbmsAppId)
    .first();
   assert.match(certRow.certificate_id, /^SCS-[A-Z0-9]{2,6}-\d{4}-\d{2}-0001$/);

   const expectedBatchId = settings.batch.toUpperCase();
   const [expectedCourseId, expectedYm, expectedSeq] = expectedBatchId.split("-");

   for (const queryId of [certRow.certificate_id, certRow.certificate_id.toLowerCase()]) {
    const certPage = await req("/certificate?id=" + encodeURIComponent(queryId));
    assert.equal(certPage.status, 200);
    const certHtml = await certPage.text();
    assert.match(certHtml, /Certificate of Completion/);
    assert.match(certHtml, /Waived C Student/);
    assert.match(
     certHtml,
     new RegExp(
      `Course ID <strong>${expectedCourseId}</strong> · Batch ID <strong>${expectedCourseId}(?:<!-- -->)?-(?:<!-- -->)?${expectedYm}-${expectedSeq}</strong>`,
     ),
    );
   }
  }

  // 4. profile-modal.tsx college switcher behavior (SSR HTML + form round-trips + component wiring).
  {
   const modalSource = await readFile("app/profile/complete/profile-modal.tsx", "utf8");
   assert.equal((modalSource.match(/name="college_pick"/g) ?? []).length, 1);
   assert.match(modalSource, /setPick\(nextPick\);\s*setCollege\(nextPick===GLBAJAJ\?"glbajaj":"other"\)/);

   const signup = await form("/student/auth/signup", {
    full_name: "Switcher Student",
    email: "switcher@example.invalid",
    username: "switcher.student",
    password: "Tq8$wLp3!zN7x",
    return_to: "/student",
   });
   const session = cookie(signup);
   assert.ok(session);
   const {id: studentId} = await db
    .prepare("SELECT id FROM student_accounts WHERE username='switcher.student'")
    .first();

   // Initial render before onboarding exists: exactly one college_pick select, college_type=other, no GL Bajaj upload section.
   const initialHtml = await (
    await req("/profile/complete?role=student", {cookie: session})
   ).text();
   assert.equal((initialHtml.match(/<select\b[^>]*name="college_pick"/g) ?? []).length, 1);
   assert.match(initialHtml, /<input[^>]*type="hidden"[^>]*name="college_type"[^>]*value="other"/);
   assert.match(initialHtml, /<option value="__glbajaj"/);
   assert.match(initialHtml, /<option value="__other"/);
   assert.doesNotMatch(initialHtml, /GL Bajaj college ID verification/);

   // Switch to a listed Greater Noida college.
   const fdListed = new FormData();
   for (const [k, v] of Object.entries({
    role: "student",
    consent: "yes",
    privacy_version: "2026-12-02",
    next: "/student",
    college_type: "other",
    college_pick: "Bennett University",
    programme: "B.Tech CSE",
    academic_year: "1",
    phone: "+91 9833333333",
   })) {
    fdListed.set(k, v);
   }
   assert.equal((await uploadProfile(session, fdListed)).status, 303);
   const listedRow = await db
    .prepare("SELECT college_type,college_name FROM student_onboarding WHERE student_id=?")
    .bind(studentId)
    .first();
   assert.deepEqual(listedRow, {college_type: "other", college_name: "Bennett University"});

   const listedHtml = await (
    await req("/profile/complete?role=student", {cookie: session})
   ).text();
   assert.equal((listedHtml.match(/<select\b[^>]*name="college_pick"/g) ?? []).length, 1);
   assert.match(listedHtml, /<option value="Bennett University" selected=""/);
   assert.doesNotMatch(listedHtml, /name="college_name"/);

   // Switch to unlisted "Other" college.
   const fdCustom = new FormData();
   for (const [k, v] of Object.entries({
    role: "student",
    consent: "yes",
    privacy_version: "2026-12-02",
    next: "/student",
    college_type: "other",
    college_pick: "__other",
    college_name: "Custom Tech Institute",
    programme: "B.Tech CSE",
    academic_year: "1",
    phone: "+91 9833333333",
   })) {
    fdCustom.set(k, v);
   }
   assert.equal((await uploadProfile(session, fdCustom)).status, 303);
   const customHtml = await (
    await req("/profile/complete?role=student", {cookie: session})
   ).text();
   assert.equal((customHtml.match(/<select\b[^>]*name="college_pick"/g) ?? []).length, 1);
   assert.match(customHtml, /<option value="__other" selected=""/);
   assert.match(customHtml, /<input[^>]*name="college_name"[^>]*value="Custom Tech Institute"/);

   // Switch to GL Bajaj: no college ID is requested or stored any more.
   const fdGlb = new FormData();
   for (const [k, v] of Object.entries({
    role: "student",
    consent: "yes",
    privacy_version: "2026-12-02",
    next: "/student",
    college_type: "glbajaj",
    college_pick: "__glbajaj",
    programme: "B.Tech CSE",
    academic_year: "1",
    phone: "+91 9833333333",
   })) {
    fdGlb.set(k, v);
   }
   assert.equal((await uploadProfile(session, fdGlb)).status, 303);
   const glbRow = await db
    .prepare("SELECT college_type,college_id_key,id_status FROM student_onboarding WHERE student_id=?")
    .bind(studentId)
    .first();
   assert.deepEqual(glbRow, {college_type: "glbajaj", college_id_key: "", id_status: "none"});
   const glbHtml = await (
    await req("/profile/complete?role=student", {cookie: session})
   ).text();
   assert.match(glbHtml, /<input[^>]*type="hidden"[^>]*name="college_type"[^>]*value="glbajaj"/);
   assert.doesNotMatch(glbHtml, /college ID verification/i);
   assert.doesNotMatch(glbHtml, /name="college_id"/);
  }
 } finally {
  await mf.dispose();
 }
});
