import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { Miniflare } from "miniflare";
import { scopedFetch } from "./helpers/scoped-fetch.mjs";

test("D1 brainstorm static invariants: docs, zero hardcoded hex, print CSS, no next/link", () => {
  assert.ok(existsSync("docs/swarm4/brainstorm.md"), "docs/swarm4/brainstorm.md missing");
  const doc = readFileSync("docs/swarm4/brainstorm.md", "utf8");
  for (const label of ["BUILD", "BUILD-FLAGGED", "SKIP"]) {
    assert.ok(doc.includes(label), `brainstorm.md missing ${label} classification`);
  }

  const css = readFileSync("app/platform-additions.css", "utf8");
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, "platform-additions.css must use Kaksha CSS tokens (0 hardcoded hex)");
  assert.match(css, /@media print\s*\{/, "platform-additions.css missing @media print stylesheet");
  assert.match(css, /prefers-reduced-motion:\s*reduce/, "platform-additions.css missing reduced-motion rule");

  const newSourceFiles = [
    "app/accessibility/page.tsx",
    "app/session-expired/page.tsx",
    "app/apply/receipt/page.tsx",
    "app/admin/message-previews/page.tsx",
    "app/api/calendar/[slug]/route.ts",
    "app/certificate/certificate-links.tsx",
    "app/help/help-search.tsx",
    "app/global-error.tsx",
    "components/platform/empty-and-skeleton.tsx",
    "components/platform/network-status.tsx",
    "components/platform/site-notice.tsx",
    "components/platform/site-notice-gate.tsx",
    "components/platform/print-button.tsx",
  ];
  for (const file of newSourceFiles) {
    assert.ok(existsSync(file), `Expected file missing: ${file}`);
    const src = readFileSync(file, "utf8");
    assert.doesNotMatch(src, /from\s+["']next\/link["']/, `${file} must not import next/link`);
    assert.doesNotMatch(src, /#[0-9a-fA-F]{3,8}\b/, `${file} must not contain hardcoded hex colors`);
  }
});

test("D1 brainstorm runtime routes, auth guards, QR SVG, ICS download, receipts, and flags", async () => {
  const root = "dist/server";
  const modules = [
    "index.js",
    ...(await readdir(root, { recursive: true })).filter((x) => /\.m?js$/.test(x) && x !== "index.js"),
  ].map((x) => ({ type: "ESModule", path: `${root}/${x.replaceAll("\\", "/")}` }));

  const SECRET_RESEND = "re_test_super_secret_key_do_not_leak";
  const SECRET_WA_TOKEN = "EAAG_super_secret_wa_token_do_not_leak";
  const SECRET_TWILIO = "twilio_super_secret_auth_token_do_not_leak";

  const mf = new Miniflare({
    modulesRoot: root,
    modules,
    compatibilityDate: "2026-05-15",
    compatibilityFlags: ["nodejs_compat"],
    d1Databases: ["DB"],
    r2Buckets: ["BUCKET"],
    bindings: {
      SITE_ADMIN_EMAIL: "owner@example.invalid",
      SITE_URL: "https://site.test",
      RESEND_API_KEY: SECRET_RESEND,
      REMINDER_EMAIL_FROM: "reminders@shortcoursestudio.org",
      WHATSAPP_ACCESS_TOKEN: SECRET_WA_TOKEN,
      WHATSAPP_PHONE_NUMBER_ID: "1234567890",
      WHATSAPP_API_VERSION: "v21.0",
      WHATSAPP_TEMPLATE_NAME: "scs_class_reminder_v1",
      WHATSAPP_TEMPLATE_LANGUAGE: "en",
      TWILIO_ACCOUNT_SID: "AC1234567890",
      TWILIO_AUTH_TOKEN: SECRET_TWILIO,
      TWILIO_FROM: "+15550001111",
    },
  });

  try {
    const db = await mf.getD1Database("DB");
    for (const f of (await readdir("drizzle")).filter((x) => x.endsWith(".sql")).sort()) {
      for (const s of (await readFile(`drizzle/${f}`, "utf8")).split("--> statement-breakpoint")) {
        if (s.trim()) await db.prepare(s.trim()).run();
      }
    }
 await seedFixtureCourses(db);

    const origin = "https://site.test";
    const admin = { "oai-authenticated-user-id": "owner-1", "oai-authenticated-user-email": "owner@example.invalid" };
    const staff = { "oai-authenticated-user-id": "staff-1", "oai-authenticated-user-email": "staff@example.invalid" };
    const stuAId = "aaaaaaaa-0000-4000-8000-000000000001";
    const stuBId = "bbbbbbbb-0000-4000-8000-000000000002";
    const stuA = { "oai-authenticated-user-id": `student:${stuAId}`, "oai-authenticated-user-email": "alice@example.invalid" };
    const stuB = { "oai-authenticated-user-id": `student:${stuBId}`, "oai-authenticated-user-email": "bob@example.invalid" };

    await db
      .prepare("INSERT INTO admin_staff(email,role,active,updated_at) VALUES(?,?,1,?)")
      .bind("staff@example.invalid", "admissions", "2026-12-01T00:00:00.000Z")
      .run();

    // Seed courses: dbms (open with explicit schedule + private live_url session), python (unannounced schedule), draft course
    await db
      .prepare("INSERT INTO course_settings(slug,batch,status,schedule,mode) VALUES(?,?,?,?,?)")
      .bind("dbms", "dds-2612-01", "open", "Starts 15 December 2026 at 6:00 PM IST", "Online")
      .run();
    await db
      .prepare("INSERT INTO class_sessions(slug,batch,day,starts_at,ends_at,live_url,replay_url) VALUES(?,?,?,?,?,?,?)")
      .bind(
        "dbms",
        "dds-2612-01",
        1,
        "2026-12-15T18:00",
        "2026-12-15T21:00",
        "https://meet.private.invalid/secret-room-xyz",
        "https://replay.private.invalid/secret-video-xyz",
      )
      .run();
    await db
      .prepare("INSERT INTO course_catalogue(slug,visibility) VALUES(?,?) ON CONFLICT(slug) DO UPDATE SET visibility='draft'")
      .bind("deep-learning-for-data-analytics", "draft")
      .run();

    // Seed applications: paid (stuA), waived (stuA), test_paid (stuB)
    const appPaid = "SCS-AAAAAAAAAAAAAAAAAAAA";
    const appWaived = "SCS-BBBBBBBBBBBBBBBBBBBB";
    const appTest = "SCS-CCCCCCCCCCCCCCCCCCCC";
    const rawToken = "ab".repeat(32);
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");

    await db
      .prepare(
        `INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,order_id,payment_order_mode,payment_id,review_state,payment_state,class_access,student_user_id)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .bind(
        appPaid,
        tokenHash,
        "dbms",
        "dds-2612-01",
        "Alice Sharma",
        "alice@example.invalid",
        "External College",
        "2026-12-10T10:00:00.000Z",
        250000,
        "order_live_12345",
        "live",
        "pay_live_98765",
        "accepted",
        "paid",
        1,
        `student:${stuAId}`,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO application_billing(application_id,name,address_line,address_extra,city,state,pin,privacy_version,updated_at)
         VALUES(?,?,?,?,?,?,?,?,?)`,
      )
      .bind(appPaid, "Alice Sharma", "42 Knowledge Park", "Sector 2", "Greater Noida", "Uttar Pradesh", "201306", "2026-12-02", "2026-12-10T10:01:00.000Z")
      .run();

    await db
      .prepare(
        `INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,payment_state,class_access,student_user_id)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .bind(
        appWaived,
        "hash-waived",
        "python-for-data-analytics",
        "batch-1",
        "Alice Sharma",
        "alice@example.invalid",
        "GL Bajaj",
        "2026-12-10T11:00:00.000Z",
        250000,
        "accepted",
        "waived",
        1,
        `student:${stuAId}`,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,order_id,payment_order_mode,payment_id,review_state,payment_state,class_access,student_user_id)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .bind(
        appTest,
        "hash-test",
        "dbms",
        "dds-2612-01",
        "Bob Verma",
        "bob@example.invalid",
        "Other Institute",
        "2026-12-10T12:00:00.000Z",
        250000,
        "order_test_111",
        "test",
        "pay_test_222",
        "accepted",
        "test_paid",
        1,
        `student:${stuBId}`,
      )
      .run();

    // Seed verified certificate
    const certId = "SCS-DBMS-2026-B1-0001";
    await db
      .prepare(
        `INSERT INTO learning_records(application_id,attendance,score,result,certificate_id,issued_at,issued_name,issued_course)
         VALUES(?,?,?,?,?,?,?,?)`,
      )
      .bind(appPaid, "[1,2,3,4,5]", 92, "passed", certId, "2026-12-20T12:00:00.000Z", "Alice Sharma", "Database Management Systems")
      .run();

    // 1. Accessibility statement page & sitemap inclusion
    const a11yRes = await scopedFetch(mf, `${origin}/accessibility`);
    assert.equal(a11yRes.status, 200);
    const a11yHtml = await a11yRes.text();
    assert.match(a11yHtml, /<h1>Accessibility statement<\/h1>/);
    assert.match(a11yHtml, /WCAG\) 2\.1 Level AA/);
    assert.match(a11yHtml, /<link rel="canonical" href="https:\/\/site\.test\/accessibility\/?"/i);
    assert.doesNotMatch(a11yHtml, /<meta name="robots" content="[^"]*noindex/i);
    const sitemapXml = await (await scopedFetch(mf, `${origin}/sitemap.xml`)).text();
    assert.ok(sitemapXml.includes(`${origin}/accessibility`), "sitemap.xml should include /accessibility");

    const stripComments = (s) => s.replace(/<!--[\s\S]*?-->/g, "");

    // 2. Session expired page (redirect preservation + open-redirect protection)
    const expStudentRes = await scopedFetch(mf, `${origin}/session-expired?return_to=${encodeURIComponent("/student?view=courses")}`);
    assert.equal(expStudentRes.status, 200);
    const expStudentHtml = stripComments(await expStudentRes.text());
    assert.match(expStudentHtml, /<meta name="robots" content="[^"]*noindex/i);
    assert.match(expStudentHtml, /Your session has expired/);
    assert.match(expStudentHtml, /Return target: \/student\?view=courses/);
    assert.match(expStudentHtml, /href="\/login\?return_to=%2Fstudent%3Fview%3Dcourses"/);

    const expFacultyHtml = stripComments(await (await scopedFetch(mf, `${origin}/session-expired?return_to=%2Ffaculty&role=faculty`)).text());
    assert.match(expFacultyHtml, /href="\/faculty\/login"/);

    const expAdminHtml = stripComments(await (await scopedFetch(mf, `${origin}/session-expired?return_to=%2Fadmin&role=admin`)).text());
    assert.match(expAdminHtml, /href="\/admin\/login"/);

    for (const evil of ["https://evil.test/phish", "//evil.test/phish", "javascript:alert(1)"]) {
      const evilHtml = stripComments(await (await scopedFetch(mf, `${origin}/session-expired?return_to=${encodeURIComponent(evil)}`)).text());
      const mainBody = evilHtml.match(/<main\b[\s\S]*?<\/main>/i)?.[0] ?? "";
      assert.ok(mainBody.length > 0, "session-expired missing <main>");
      assert.doesNotMatch(mainBody, /evil\.test|javascript:/i, `session-expired must reject unsafe target ${evil}`);
      assert.match(mainBody, /Return target: \/student</);
      assert.match(mainBody, /href="\/login\?return_to=%2Fstudent"/);
    }

    // 3. Printable Receipt view (/apply/receipt) — auth isolation + honest breakdown + no fake GST
    const guestReceiptHtml = await (await scopedFetch(mf, `${origin}/apply/receipt?ref=${appPaid}`)).text();
    assert.doesNotMatch(guestReceiptHtml, /Alice Sharma|pay_live_98765|42 Knowledge Park/, "guest must not see receipt data");

    const crossStudentHtml = await (await scopedFetch(mf, `${origin}/apply/receipt?ref=${appPaid}`, { headers: stuB })).text();
    assert.doesNotMatch(crossStudentHtml, /Alice Sharma|pay_live_98765|42 Knowledge Park/, "other student must not see receipt data");

    const paidReceiptRes = await scopedFetch(mf, `${origin}/apply/receipt?ref=${appPaid}`, { headers: stuA });
    assert.equal(paidReceiptRes.status, 200);
    const paidReceiptHtml = await paidReceiptRes.text();
    assert.match(paidReceiptHtml, /<meta name="robots" content="[^"]*noindex/i);
    assert.match(paidReceiptHtml, /Alice Sharma/);
    assert.match(paidReceiptHtml, /pay_live_98765/);
    assert.match(paidReceiptHtml, /42 Knowledge Park/);
    assert.match(paidReceiptHtml, /not a GST tax invoice/i);
    assert.doesNotMatch(paidReceiptHtml, /\/api\/calendar\/dbms/, "calendar link hidden while calendar_ics flag is OFF");
    assert.equal((await scopedFetch(mf, `${origin}/api/calendar/dbms`)).status, 404, "calendar .ics returns 404 while calendar_ics flag is OFF");

    // Enable calendar_ics flag and verify receipt link + .ics download
    await db
      .prepare(
        "INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      )
      .bind(JSON.stringify({ calendar_ics: true }), "2026-12-10T12:00:00.000Z")
      .run();
    const flaggedReceiptHtml = await (await scopedFetch(mf, `${origin}/apply/receipt?ref=${appPaid}`, { headers: stuA })).text();
    assert.match(flaggedReceiptHtml, /\/api\/calendar\/dbms/);

    const cookieReceiptHtml = await (
      await scopedFetch(mf, `${origin}/apply/receipt?ref=${appPaid}`, {
        headers: { cookie: `scs_application=${appPaid}.${rawToken}` },
      })
    ).text();
    assert.match(cookieReceiptHtml, /Alice Sharma/);
    assert.match(cookieReceiptHtml, /pay_live_98765/);

    const waivedReceiptHtml = await (await scopedFetch(mf, `${origin}/apply/receipt?ref=${appWaived}`, { headers: stuA })).text();
    assert.match(waivedReceiptHtml, /Fee waiver receipt/);
    assert.match(waivedReceiptHtml, /Institutional fee waiver/);
    assert.match(waivedReceiptHtml, /Waived — ₹0 collected/);

    const testReceiptHtml = await (await scopedFetch(mf, `${origin}/apply/receipt?ref=${appTest}`, { headers: stuB })).text();
    assert.match(testReceiptHtml, /Test payment receipt/);
    assert.match(testReceiptHtml, /no real money charged/i);

    // 4. Calendar .ics download (/api/calendar/[slug])
    const icsRes = await scopedFetch(mf, `${origin}/api/calendar/dbms`);
    assert.equal(icsRes.status, 200);
    assert.match(icsRes.headers.get("content-type") ?? "", /^text\/calendar;/);
    assert.match(icsRes.headers.get("content-disposition") ?? "", /attachment; filename="scs-dbms-dds-2612-01\.ics"/);
    const icsText = await icsRes.text();
    assert.match(icsText, /BEGIN:VCALENDAR\r\n/);
    assert.match(icsText, /BEGIN:VEVENT\r\n/);
    // 2026-12-15T18:00 IST (+05:30) == 2026-12-15T12:30:00Z UTC
    assert.match(icsText, /DTSTART:20261215T123000Z\r\n/);
    assert.match(icsText, /DTEND:20261215T153000Z\r\n/);
    assert.match(icsText, /UID:scs-dbms-dds-2612-01-day1@shortcoursestudio\.org/);
    assert.doesNotMatch(icsText, /secret-room-xyz|secret-video-xyz/, ".ics must never leak private live/replay URLs");

    // Unannounced course schedule returns 404 (no fabricated dates)
    const unscheduledRes = await scopedFetch(mf, `${origin}/api/calendar/python-for-data-analytics`);
    assert.equal(unscheduledRes.status, 404);
    // Draft course returns 404
    const draftCalRes = await scopedFetch(mf, `${origin}/api/calendar/deep-learning-for-data-analytics`);
    assert.equal(draftCalRes.status, 404);
    // Invalid slug returns 400
    const badCalRes = await scopedFetch(mf, `${origin}/api/calendar/INVALID..SLUG`);
    assert.equal(badCalRes.status, 400);

    // Restore flags OFF for section 7 baseline checks
    await db
      .prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,'2026-12-10T12:00:00.000Z') ON CONFLICT(key) DO UPDATE SET value=excluded.value")
      .bind("{}")
      .run();

    // 5. Certificate QR code SVG + share panel on /certificate
    const emptyCertHtml = await (await scopedFetch(mf, `${origin}/certificate`)).text();
    assert.doesNotMatch(emptyCertHtml, /Public verification link/, "/certificate without id must not show share panel");

    const validCertRes = await scopedFetch(mf, `${origin}/certificate?id=${encodeURIComponent(certId)}`);
    assert.equal(validCertRes.status, 200);
    const validCertHtml = await validCertRes.text();
    assert.match(validCertHtml, /Public verification link &amp; QR code/);
    assert.match(validCertHtml, /https:\/\/site\.test\/certificate\?id=SCS-DBMS-2026-B1-0001/);
    assert.match(validCertHtml, /<svg[^>]+role="img"[^>]+aria-label="QR code linking to public verification page for certificate SCS-DBMS-2026-B1-0001"/);
    assert.match(validCertHtml, /fill="var\(--scrim\)"/);

    // 6. Admin message template previews (/admin/message-previews) — admin-only, zero secrets leaked
    for (const [label, h] of [
      ["guest", {}],
      ["student", stuA],
      ["staff", staff],
    ]) {
      const denied = await scopedFetch(mf, `${origin}/admin/message-previews`, { headers: h, redirect: "manual" });
      assert.ok([302, 303, 307].includes(denied.status), `${label} should be redirected from /admin/message-previews`);
      assert.match(denied.headers.get("location") ?? "", /\/admin\/login/);
    }

    const previewRes = await scopedFetch(mf, `${origin}/admin/message-previews?course=dbms&day=1&role=student`, {
      headers: admin,
    });
    assert.equal(previewRes.status, 200);
    const previewHtml = await previewRes.text();
    assert.match(previewHtml, /<meta name="robots" content="[^"]*noindex/i);
    assert.match(previewHtml, /Email &amp; WhatsApp template previews/);
    assert.match(previewHtml, /Class reminder: /);
    assert.match(previewHtml, /scs_class_reminder_v1/);
    assert.match(previewHtml, /Your Short Course Studio verification code/);
    assert.doesNotMatch(previewHtml, new RegExp(`${SECRET_RESEND}|${SECRET_WA_TOKEN}|${SECRET_TWILIO}`), "secrets must NEVER leak in previews");

    // 7. Feature flags OFF (default) vs ON
    const helpOff = await (await scopedFetch(mf, `${origin}/help`)).text();
    assert.doesNotMatch(helpOff, /Search Help &amp; FAQ/, "help_search must stay hidden when OFF");
    const courseOff = await (await scopedFetch(mf, `${origin}/courses/dbms`)).text();
    assert.doesNotMatch(courseOff, /Add batch to calendar/, "calendar_ics link must stay hidden when OFF");
    const homeOff = await (await scopedFetch(mf, `${origin}/`)).text();
    assert.doesNotMatch(homeOff, /Essential cookies only/, "cookie_notice must stay hidden when OFF");

    // Enable the 3 D1 flags and verify they activate cleanly
    await db
      .prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,'2026-12-12') ON CONFLICT(key) DO UPDATE SET value=excluded.value")
      .bind(JSON.stringify({ cookie_notice: true, help_search: true, calendar_ics: true }))
      .run();

    const helpOn = await (await scopedFetch(mf, `${origin}/help`)).text();
    assert.match(helpOn, /Search Help &amp; FAQ/, "help_search should render when ON");
    const courseOn = await (await scopedFetch(mf, `${origin}/courses/dbms`)).text();
    assert.match(courseOn, /Add batch to calendar \(\.ics\)/, "calendar_ics link should render when ON");
    assert.match(courseOn, /href="\/api\/calendar\/dbms"/);
    const homeOn = await (await scopedFetch(mf, `${origin}/`)).text();
    assert.match(homeOn, /Essential cookies only/, "cookie_notice should render when ON");
    assert.doesNotMatch(homeOn, /marketing cookies|analytics cookies/i, "cookie_notice must stay honest without fake tracking toggles");
  } finally {
    await mf.dispose();
  }
});
