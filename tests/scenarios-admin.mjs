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

test("scenarios C: admin oversight and conduct cases", async (t) => {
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
   run("INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", JSON.stringify(Object.fromEntries(on.map((n) => [n, true]))), "now");
  const now = new Date().toISOString();
  await run("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,payment_state,payment_id,class_access,student_user_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
   "SCS-AAAAAAAAAAAAAAAAAAAA", "h-a", "dbms", "batch-1", "Student A", "a@example.invalid", "College", now, 250000, "accepted", "paid", "pay_TEST12345678", 1, "stu-a");
  await run("INSERT INTO payment_webhook_events(event_key,event_type,payment_mode,received_at,outcome) VALUES('k1','payment.captured','test',?,'applied')", Date.now());

  await t.test("flags OFF: pages and actions are 404", async () => {
   await setFlags([]);
   assert.equal((await get("/admin/oversight", owner)).status, 404);
   assert.equal((await get("/admin/conduct-cases", owner)).status, 404);
   assert.equal((await post("/admin/conduct-cases/save", {kind: "student", subject: "a@example.invalid", summary: "Abusive in class chat"}, owner)).status, 404);
   assert.doesNotMatch(await text("/admin", owner), /Open conduct cases/);
  });

  await setFlags(["admin_oversight", "conduct_cases"]);

  await t.test("oversight: admin sees read-only checks, student cannot", async () => {
   const page = await text("/admin/oversight", owner);
   assert.match(page, /Administrator cover/);
   assert.match(page, /Is it safe to publish now\?/);
   assert.match(page, /Revenue and free seats/);
   assert.match(page, /payment\.captured/);
   assert.match(page, /2,500/);
   assert.notEqual((await get("/admin/oversight", stu)).status, 200);
   assert.match(await text("/admin", owner), /Open oversight/);
  });

  await t.test("conduct cases: role gate, CSRF, create, update, audit has id only", async () => {
   const f = {kind: "student", subject: "a@example.invalid", summary: "Abusive language in class chat"};
   assert.equal((await post("/admin/conduct-cases/save", f, stu)).status, 403);
   assert.equal((await post("/admin/conduct-cases/save", f, owner, {origin: "https://evil.test", "sec-fetch-site": "cross-site"})).status, 403);
   const res = await post("/admin/conduct-cases/save", f, owner);
   assert.equal(res.status, 303);
   assert.equal(res.headers.get("location"), "/admin/conduct-cases?status=opened");
   const row = await one("SELECT id,status FROM conduct_cases LIMIT 1");
   assert.equal(row.status, "open");
   assert.match(await text("/admin/conduct-cases", owner), /Abusive language in class chat/);
   assert.equal((await post("/admin/conduct-cases/update", {id: row.id, status: "closed", outcome: ""}, owner)).headers.get("location"), "/admin/conduct-cases?status=invalid");
   assert.equal((await post("/admin/conduct-cases/update", {id: row.id, status: "closed", outcome: "Warning given"}, owner)).headers.get("location"), "/admin/conduct-cases?status=updated");
   assert.equal((await one("SELECT status FROM conduct_cases WHERE id=?", row.id)).status, "closed");
   const audit = await db.prepare("SELECT action,target FROM admin_audit WHERE target LIKE 'conduct-case:%'").all();
   assert.equal(audit.results.length, 2);
   assert.ok(audit.results.every((a) => !/Abusive|a@example/.test(a.target + a.action)));
   assert.notEqual((await get("/admin/conduct-cases", stu)).status, 200);
  });
 } finally {
  await mf.dispose();
 }
});
