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

test("swarm4 G3 duplicate review (screen 59, SAFE): flag, auth, detection, audit-only request merge", async (t) => {
 const modules = [
  "index.js",
  ...(await readdir(root, {recursive: true})).filter((p) => /\.m?js$/.test(p) && p !== "index.js"),
 ].map((p) => ({type: "ESModule", path: root + "/" + p}));
 const mf = new Miniflare({
  modulesRoot: root, modules, compatibilityDate: "2026-05-15", compatibilityFlags: ["nodejs_compat"],
  d1Databases: ["DB"], r2Buckets: ["BUCKET"], bindings: {SITE_ADMIN_EMAIL: "owner@example.invalid"},
 });
 const req = (path, headers = {}, opts = {}) => scopedFetch(mf, O + path, {redirect: "manual", ...opts, headers: {...headers, ...opts.headers}});
 const get = (path, headers) => req(path, headers);
 const post = (path, fields, headers, extra = {}) => req(path, headers, {
  method: "POST", headers: {"content-type": "application/x-www-form-urlencoded", origin: O, ...extra}, body: new URLSearchParams(fields),
 });
 try {
  const db = await mf.getD1Database("DB");
  for (const file of (await readdir("drizzle")).filter((x) => x.endsWith(".sql")).sort()) {
   for (const sql of (await readFile("drizzle/" + file, "utf8")).split("--> statement-breakpoint")) if (sql.trim()) await db.prepare(sql.trim()).run();
  }
 await seedFixtureCourses(db);
  const run = (sql, ...args) => db.prepare(sql).bind(...args).run();
  const one = (sql, ...args) => db.prepare(sql).bind(...args).first();
  const setFlags = (on) => run(
   "INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
   JSON.stringify(Object.fromEntries(on.map((n) => [n, true]))), "now");
  const now = new Date().toISOString();
  for (const [id, user, email, name, ts] of [
   ["s1", "u1", "Dup@Example.invalid", "Dup One", 1], ["s2", "u2", " dup@example.invalid ", "Dup Two", 2], ["s3", "u3", "solo@example.invalid", "Solo", 3],
   ["s4", "u4", "p1@example.invalid", "Phone One", 4], ["s5", "u5", "p2@example.invalid", "Phone Two", 5],
  ]) await run("INSERT INTO student_accounts(id,username,email,full_name,password,created_at) VALUES(?,?,?,?,?,?)", id, user, email, name, "x", ts);
  await run("INSERT INTO student_onboarding(student_id,phone,completed_at) VALUES('s4','+91 98765 43210',?)", now);
  await run("INSERT INTO student_onboarding(student_id,phone,completed_at) VALUES('s5','09876543210',?)", now);
  await run("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount) VALUES('SCS-DUPAPP','h','dbms','b1','Dup One','dup@example.invalid','C',?,100)", now);

  const snapshot = async () => JSON.stringify([
   (await db.prepare("SELECT * FROM student_accounts ORDER BY id").all()).results,
   (await db.prepare("SELECT * FROM student_onboarding ORDER BY student_id").all()).results,
   (await db.prepare("SELECT * FROM applications ORDER BY id").all()).results,
  ]);

  await t.test("flag OFF: page and POST return 404", async () => {
   await setFlags([]);
   assert.equal((await get("/admin/students/duplicates", owner)).status, 404);
   assert.equal((await post("/admin/students/duplicates/request", {kind: "email", key: "dup@example.invalid"}, owner)).status, 404);
   assert.doesNotMatch(await (await get("/admin?section=students&view=roster", owner)).text(), /Review duplicate students/);
   assert.equal((await one("SELECT COUNT(*) n FROM admin_audit WHERE action='duplicate_merge_requested'")).n, 0);
  });

  await setFlags(["duplicate_review"]);

  await t.test("wrong role / anonymous blocked", async () => {
   const page = await get("/admin/students/duplicates", stu);
   assert.ok([403, 307, 303].includes(page.status), "student page status " + page.status);
   const anon = await get("/admin/students/duplicates", {});
   assert.ok([403, 307, 303].includes(anon.status), "anon page status " + anon.status);
   assert.equal((await post("/admin/students/duplicates/request", {kind: "email", key: "dup@example.invalid"}, stu)).status, 403);
   assert.equal((await post("/admin/students/duplicates/request", {kind: "email", key: "dup@example.invalid"}, {})).status, 403);
   assert.equal((await post("/admin/students/duplicates/request", {kind: "email", key: "dup@example.invalid"}, owner, {origin: "https://evil.test", "sec-fetch-site": "cross-site"})).status, 403);
   assert.equal((await one("SELECT COUNT(*) n FROM admin_audit WHERE action='duplicate_merge_requested'")).n, 0);
  });

  await t.test("duplicate detection renders for admin, link shown", async () => {
   const res = await get("/admin/students/duplicates", owner);
   assert.equal(res.status, 200);
   const html = await res.text();
   assert.match(html, /Same email/);
   assert.match(html, /Dup One/);
   assert.match(html, /Dup Two/);
   assert.match(html, /Same phone/);
   assert.match(html, /Phone One/);
   assert.match(html, /Phone Two/);
   assert.doesNotMatch(html, /Solo/);
   assert.match(html, /Request merge/);
   assert.match(await (await get("/admin?section=students&view=roster", owner)).text(), /Review duplicate students/);
  });

  await t.test("Request merge writes admin_audit only, zero data mutation", async () => {
   const before = await snapshot();
   const res = await post("/admin/students/duplicates/request", {kind: "email", key: "dup@example.invalid"}, owner);
   assert.equal(res.status, 303);
   assert.match(res.headers.get("location"), /requested=1/);
   const audit = await db.prepare("SELECT * FROM admin_audit WHERE action='duplicate_merge_requested'").all();
   assert.equal(audit.results.length, 1);
   assert.equal(audit.results[0].actor, "owner@example.invalid");
   assert.equal(audit.results[0].target, "duplicates:email:dup@example.invalid");
   assert.equal(await snapshot(), before, "no student data may change");
   assert.equal((await one("SELECT COUNT(*) n FROM applicant_notes")).n, 1);
   // Repeat is de-duplicated; bogus group is rejected without writes.
   assert.match((await post("/admin/students/duplicates/request", {kind: "email", key: "dup@example.invalid"}, owner)).headers.get("location"), /requested=exists/);
   assert.match((await post("/admin/students/duplicates/request", {kind: "email", key: "solo@example.invalid"}, owner)).headers.get("location"), /requested=invalid/);
   assert.equal((await one("SELECT COUNT(*) n FROM admin_audit WHERE action='duplicate_merge_requested'")).n, 1);
   assert.equal(await snapshot(), before);
  });
 } finally {
  await mf.dispose();
 }
});
