import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { Miniflare } from "miniflare";
import { scopedFetch } from "./helpers/scoped-fetch.mjs";

const O = "https://site.test";
const root = "dist/server";
const admin = { "oai-authenticated-user-id": "test-owner", "oai-authenticated-user-email": "owner@example.invalid" };
const financeUser = { "oai-authenticated-user-id": "finance-staff", "oai-authenticated-user-email": "fin.g2@example.invalid" };
const admissionsUser = { "oai-authenticated-user-id": "admissions", "oai-authenticated-user-email": "adm.g2@example.invalid" };
const slug = "python-for-data-analytics", batch = "batch-1", target = slug + "|" + batch;
const ref = n => "SCS-" + n.toString(16).toUpperCase().padStart(20, "0");

test("Swarm 2 G2: waitlist, batch postpone/cancel, bulk messages, meeting link history", async () => {
 const modules = ["index.js", ...(await readdir(root, { recursive: true })).filter(f => /\.m?js$/.test(f) && f !== "index.js")].map(f => ({ type: "ESModule", path: root + "/" + f }));
 const mf = new Miniflare({
  modulesRoot: root, modules, compatibilityDate: "2026-05-15", compatibilityFlags: ["nodejs_compat"],
  d1Databases: ["DB"], r2Buckets: ["BUCKET"],
  bindings: { SITE_ADMIN_EMAIL: "owner@example.invalid", PAYMENTS_MODE: "live", RAZORPAY_KEY_ID: "rzp_live_synthetic", RAZORPAY_KEY_SECRET: "synthetic-key-secret", RAZORPAY_WEBHOOK_SECRET: "synthetic-webhook-secret" },
 });
 const req = (path, data = null, headers = admin, extra = {}) => scopedFetch(mf, O + path, {
  method: data ? "POST" : "GET",
  headers: { ...headers, ...(data ? { "content-type": "application/x-www-form-urlencoded", origin: O } : {}), ...extra },
  body: data ? new URLSearchParams(data).toString() : undefined, redirect: "manual",
 });
 try {
  const db = await mf.getD1Database("DB");
  for (const file of (await readdir("drizzle")).filter(p => p.endsWith(".sql")).sort())
   for (const stmt of (await readFile("drizzle/" + file, "utf8")).split("--> statement-breakpoint")) if (stmt.trim()) await db.prepare(stmt.trim()).run();
 await seedFixtureCourses(db);
  const now = new Date().toISOString();
  const one = (sql, ...b) => db.prepare(sql).bind(...b).first();
  const count = async (sql, ...b) => (await one(sql, ...b)).n;
  const setFlags = v => db.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(v), now).run();
  await db.prepare("INSERT INTO admin_staff(email,role,active,updated_at) VALUES (?,?,1,?)").bind("fin.g2@example.invalid", "finance", now).run();
  await db.prepare("INSERT INTO admin_staff(email,role,active,updated_at) VALUES (?,?,1,?)").bind("adm.g2@example.invalid", "admissions", now).run();
  await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,?,?,?,?)").bind(slug, batch, "closed", "Starts 26 November 2026 at 8:00 PM IST", "Online").run();
  const app = (n, email, state, student) => db.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,payment_state,class_access,student_user_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)")
   .bind(ref(n), "h", slug, batch, "Person " + n, email, "Test Institute", now, 250000, "accepted", state, 1, student).run();
  await app(1, "p1@example.invalid", "paid", "student:g2s1");
  await app(2, "p2@example.invalid", "pending", "student:g2s2");
  await app(3, "p3@example.invalid", "pending", null);

  // ---- flags OFF: nothing new, endpoints refuse ----
  const off = await (await req("/courses/" + slug, null, {})).text();
  assert.ok(!/waitlist/i.test(off), "no waitlist UI when flag off");
  assert.equal((await req("/waitlist/join", { slug, email: "a@example.invalid" }, {})).status, 404);
  assert.equal((await req("/admin/batch-ops/lifecycle", { key: crypto.randomUUID(), slug, batch, action: "cancel", reason: "x y z" })).status, 404);
  assert.equal((await req("/admin/batch-ops/message", { key: crypto.randomUUID() })).status, 404);
  assert.equal((await req("/admin/batch-ops/waitlist", { slug, batch })).status, 404);
  assert.equal((await req("/admin/batch-ops")).status, 404);
  assert.equal(await count("SELECT COUNT(*) n FROM course_waitlist"), 0);

  // ---- flags ON ----
  await setFlags({ waitlist_notify: true, batch_postpone_cancel: true, bulk_messages: true });

  // a) waitlist
  const on = await (await req("/courses/" + slug, null, {})).text();
  assert.match(on, /Join the waitlist/);
  const join = (data, extra = {}) => req("/waitlist/join", data, {}, extra);
  let r = await join({ slug, email: "Wait@Example.invalid", name: "Waiter" });
  assert.equal(r.status, 303); assert.match(r.headers.get("location"), /waitlist=joined/);
  r = await join({ slug, email: "wait@example.invalid", name: "Waiter" });
  assert.match(r.headers.get("location"), /waitlist=already/);
  assert.equal(await count("SELECT COUNT(*) n FROM course_waitlist WHERE slug=? AND batch=?", slug, batch), 1, "unique per slug,batch,email");
  r = await join({ slug, email: "evil@example.invalid" }, { origin: "https://evil.test", "sec-fetch-site": "cross-site" });
  assert.equal(r.status, 403);
  assert.equal(await count("SELECT COUNT(*) n FROM course_waitlist"), 1);
  await join({ slug, email: "wait@example.invalid" });
  r = await join({ slug, email: "wait@example.invalid" });
  assert.equal(r.status, 429, "rate limited after 3 tries for one email");
  await db.prepare("UPDATE course_waitlist SET student_user_id='student:g2s1' WHERE email='wait@example.invalid'").run();
  assert.equal((await req("/admin/batch-ops/waitlist", { slug, batch }, financeUser)).status, 403);
  assert.equal((await req("/admin/batch-ops/waitlist", { slug, batch }, {})).status, 403);
  r = await req("/admin/batch-ops/waitlist", { slug, batch });
  assert.equal(r.status, 303);
  assert.equal((await one("SELECT status FROM course_waitlist")).status, "notified");
  assert.equal(await count("SELECT COUNT(*) n FROM student_notifications WHERE kind='waitlist'"), 1);

  // b) postpone / cancel
  const q = (extra) => "/admin/batch-ops?" + new URLSearchParams({ mode: "lifecycle", target, reason: "Venue not ready", ...extra });
  const page = await req(q({ action: "postpone", newStart: "2027-01-10T10:00" }));
  assert.equal(page.status, 200);
  const html = await page.text();
  const previewCount = Number(/<strong>(\d+)<\/strong> students will be notified/.exec(html)?.[1]);
  assert.equal(previewCount, 2);
  const key = /name="key" value="([0-9a-f-]{36})"/.exec(html)[1];
  const post = { key, action: "postpone", slug, batch, reason: "Venue not ready", newStart: "2027-01-10T10:00", message: "" };
  assert.equal((await req("/admin/batch-ops/lifecycle", post, admissionsUser)).status, 403, "staff cannot postpone");
  assert.equal((await req("/admin/batch-ops/lifecycle", post, financeUser)).status, 403);
  assert.equal((await req("/admin/batch-ops/lifecycle", post, {})).status, 403, "anonymous cannot postpone");
  assert.equal((await req("/admin/batch-ops/lifecycle", post, admin, { origin: "https://evil.test", "sec-fetch-site": "cross-site" })).status, 403);
  r = await req("/admin/batch-ops/lifecycle", post);
  assert.match(r.headers.get("location"), /status=applied&notified=2/);
  r = await req("/admin/batch-ops/lifecycle", post);
  assert.match(r.headers.get("location"), /status=duplicate/);
  assert.equal(await count("SELECT COUNT(*) n FROM batch_lifecycle_events WHERE action='postpone'"), 1, "double submit = one event");
  assert.equal(await count("SELECT COUNT(*) n FROM student_notifications WHERE kind='batch'"), previewCount, "preview count equals notified");
  assert.match((await one("SELECT schedule s FROM course_settings WHERE slug=?", slug)).s, /10 January 2027 at 10:00 AM IST/);
  assert.equal(await count("SELECT COUNT(*) n FROM admin_audit WHERE action='postpone batch'"), 1);

  const cancelHtml = (await (await req(q({ action: "cancel" }))).text()).replaceAll("<!-- -->", "");
  assert.match(cancelHtml, /<strong>2<\/strong> students will be notified/);
  assert.match(cancelHtml, /1 paid students will be flagged/);
  const cancelKey = /name="key" value="([0-9a-f-]{36})"/.exec(cancelHtml)[1];
  const cancel = { key: cancelKey, action: "cancel", slug, batch, reason: "Too few seats", newStart: "", message: "" };
  r = await req("/admin/batch-ops/lifecycle", cancel);
  assert.match(r.headers.get("location"), /notified=2&paid=1/);
  await req("/admin/batch-ops/lifecycle", cancel);
  assert.equal(await count("SELECT COUNT(*) n FROM student_notifications WHERE title='Batch cancelled'"), 2);
  assert.equal(await count("SELECT COUNT(*) n FROM admin_audit WHERE action='refund review needed'"), 1);
  assert.equal(await count("SELECT COUNT(*) n FROM applications WHERE slug=?", slug), 3, "cancel keeps every application");
  assert.equal((await one("SELECT payment_state p FROM applications WHERE id=?", ref(1))).p, "paid", "payment state untouched");

  // c) bulk messages
  const bq = "/admin/batch-ops?" + new URLSearchParams({ mode: "bulk", target, audience: "all", subject: "Reminder", body: "Bring your laptop." });
  const staffPage = await req(bq.replace("/admin/", "/staff/"), null, admissionsUser);
  assert.equal(staffPage.status, 200, "staff can open the bulk preview");
  const bulkKey = /name="key" value="([0-9a-f-]{36})"/.exec(await staffPage.text())[1];
  const msg = { key: bulkKey, slug, batch, audience: "all", subject: "Reminder", body: "Bring your laptop." };
  assert.equal((await req("/staff/batch-ops/message", msg, financeUser)).status, 403, "finance staff cannot message");
  assert.ok(!/status=sent/.test((await req("/staff/batch-ops/message", msg, {})).headers.get("location") ?? ""), "anonymous cannot message");
  r = await req("/staff/batch-ops/message", msg, admissionsUser);
  assert.equal(r.status, 303);
  assert.match(r.headers.get("location"), new RegExp("report=" + bulkKey));
  r = await req("/staff/batch-ops/message", msg, admissionsUser);
  assert.match(r.headers.get("location"), /status=duplicate/);
  const m = await one("SELECT recipient_count rc,delivered_count dc,failed_count fc FROM bulk_messages WHERE id=?", bulkKey);
  assert.deepEqual({ ...m }, { rc: 3, dc: 2, fc: 1 });
  assert.equal(await count("SELECT COUNT(*) n FROM bulk_message_deliveries WHERE message_id=? AND status='failed'", bulkKey), 1);
  assert.equal(await count("SELECT COUNT(*) n FROM student_notifications WHERE kind='message'"), 2);
  const report = await (await req("/admin/batch-ops?report=" + bulkKey)).text();
  assert.match(report, /Delivery report/); assert.match(report, /p3@example\.invalid/);

  // d) meeting link replacement
  const sess = live => req("/forms/admin/sessions", { slug, batch, start1: "2030-12-01T09:00", end1: "2030-12-01T12:00", live1: live });
  await db.prepare("DELETE FROM student_notifications").run();
  await sess("https://class.example.invalid/one");
  assert.equal(await count("SELECT COUNT(*) n FROM meeting_link_history"), 0, "first link is not a replacement");
  await sess("https://class.example.invalid/two");
  const hist = await one("SELECT old_url o,new_url n FROM meeting_link_history");
  assert.deepEqual({ ...hist }, { o: "https://class.example.invalid/one", n: "https://class.example.invalid/two" });
  assert.equal(await count("SELECT COUNT(*) n FROM student_notifications WHERE kind='class'"), 2);
  await sess("https://class.example.invalid/two");
  assert.equal(await count("SELECT COUNT(*) n FROM meeting_link_history"), 1, "same link records nothing");
  assert.equal((await one("SELECT live_url u FROM class_sessions WHERE day=1")).u, "https://class.example.invalid/two");

  // flags back OFF: refuse again
  await setFlags({});
  assert.equal((await req("/staff/batch-ops/message", msg, admissionsUser)).status, 404);
  assert.equal((await req("/admin/batch-ops")).status, 404);
 } finally {
  await mf.dispose();
 }
});
