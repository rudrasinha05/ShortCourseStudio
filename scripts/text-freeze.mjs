#!/usr/bin/env node
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { Miniflare } from "miniflare";
import { activatePortal } from "../tests/helpers/scoped-fetch.mjs";

const CHROME_PATH =
  process.env.CHROME_PATH ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const SERVER_ROOT = "dist/server";
const OWNER_EMAIL = "owner@example.invalid";
const FIXED_ISO = "2026-12-11T12:00:00.000Z";
const FIXED_MS = Date.parse(FIXED_ISO);
const FIXED_FAC_TOKEN = "0".repeat(64);
const DEFAULT_OUT = "docs/swarm2/text-before.json";

const ROUTES = [
  // Public
  { key: "public:/", path: "/", role: "public" },
  { key: "public:/about", path: "/about", role: "public" },
  { key: "public:/courses", path: "/courses", role: "public" },
  { key: "public:/courses/python-for-data-analytics", path: "/courses/python-for-data-analytics", role: "public" },
  { key: "public:/courses/dbms", path: "/courses/dbms", role: "public" },
  { key: "public:/application-status", path: "/application-status", role: "public" },
  { key: "public:/certificate", path: "/certificate", role: "public" },
  { key: "public:/login", path: "/login", role: "public" },
  { key: "public:/faq", path: "/faq", role: "public" },
  { key: "public:/help", path: "/help", role: "public" },
  { key: "public:/contact", path: "/contact", role: "public" },
  { key: "public:/guidelines/students", path: "/guidelines/students", role: "public" },
  { key: "public:/terms", path: "/terms", role: "public" },
  { key: "public:/privacy", path: "/privacy", role: "public" },
  { key: "public:/refund-policy", path: "/refund-policy", role: "public" },
  { key: "public:/404", path: "/does-not-exist-404", role: "public" },
  // Student
  { key: "student:/apply", path: "/apply?course=dbms", role: "student" },
  { key: "student:/student", path: "/student", role: "student" },
  { key: "student:/student-course", path: "/student?view=courses&course=SCS-BBBBBBBBBBBBBBBBBBBB", role: "student" },
  { key: "student:/student/notifications", path: "/student/notifications", role: "student" },
  { key: "student:/profile", path: "/profile", role: "student" },
  { key: "student:/profile/complete", path: "/profile/complete", role: "student" },
  { key: "student:/profile/verify", path: "/profile/verify", role: "student" },
  // Faculty
  { key: "public:/faculty/login", path: "/faculty/login", role: "public" },
  { key: "faculty:/faculty", path: "/faculty", role: "faculty" },
  // Staff
  { key: "staff:/staff", path: "/staff", role: "staff" },
  // Admin
  { key: "public:/admin/login", path: "/admin/login", role: "public" },
  { key: "admin:/admin", path: "/admin", role: "admin" },
  { key: "admin:/admin-batch", path: "/admin?section=courses&view=batch", role: "admin" },
  { key: "admin:/admin-applications", path: "/admin?section=students&view=applications", role: "admin" },
  { key: "admin:/admin-finance", path: "/admin?section=finance", role: "admin" },
  { key: "admin:/admin-launch", path: "/admin?section=reports&view=launch", role: "admin" },
  { key: "admin:/admin/security", path: "/admin/security", role: "admin" },
  { key: "admin:/admin/college-ids", path: "/admin/college-ids", role: "admin" },
];

const CHECKPOINT_ROUTES = [
  { name: "01-home", path: "/", role: "public" },
  { name: "02-courses", path: "/courses", role: "public" },
  { name: "03-course-detail", path: "/courses/dbms", role: "public" },
  { name: "04-student", path: "/student", role: "student" },
  { name: "05-faculty", path: "/faculty", role: "faculty" },
  { name: "06-admin", path: "/admin", role: "admin" },
];

const sha256Hex = (value) => createHash("sha256").update(value).digest("hex");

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

class CdpSession {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`));
        else resolve(msg.result);
        return;
      }
      if (msg.method) {
        const key = `${msg.sessionId ?? ""}:${msg.method}`;
        for (const fn of this.listeners.get(key) ?? []) fn(msg.params);
        for (const fn of this.listeners.get(`*:${msg.method}`) ?? []) fn(msg.params, msg.sessionId);
      }
    });
  }
  send(method, params = {}, sessionId = undefined) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
    });
  }
  on(method, fn, sessionId = "*") {
    const key = `${sessionId}:${method}`;
    if (!this.listeners.has(key)) this.listeners.set(key, []);
    this.listeners.get(key).push(fn);
  }
  once(method, sessionId = "*", timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${method}`)), timeoutMs);
      const wrapper = (params) => {
        clearTimeout(timer);
        const key = `${sessionId}:${method}`;
        const list = this.listeners.get(key) ?? [];
        const idx = list.indexOf(wrapper);
        if (idx >= 0) list.splice(idx, 1);
        resolve(params);
      };
      this.on(method, wrapper, sessionId);
    });
  }
}

async function launchChrome() {
  if (!existsSync(CHROME_PATH)) {
    throw new Error(`Chrome executable not found at ${CHROME_PATH}`);
  }
  const userDataDir = await mkdtemp(joinSafe(tmpdir(), "scs-text-freeze-"));
  const proc = spawn(
    CHROME_PATH,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-background-networking",
      "--disable-crash-reporter",
      "--disable-dev-shm-usage",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  const wsUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Chrome CDP timeout")), 15000);
    let stderr = "";
    const onData = (chunk) => {
      stderr += String(chunk);
      const m = stderr.match(/ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[^\s]+/);
      if (m) {
        clearTimeout(timer);
        proc.stderr?.off("data", onData);
        resolve(m[0]);
      }
    };
    proc.stderr?.on("data", onData);
    proc.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited ${code}: ${stderr}`));
    });
  });
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  const cdp = new CdpSession(ws);
  return {
    cdp,
    async close() {
      await Promise.race([cdp.send("Browser.close").catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
      try { ws.close(); } catch {}
      proc.stderr?.destroy();
      if (proc.exitCode === null && proc.signalCode === null) {
        proc.kill();
        await Promise.race([new Promise((r) => proc.once("exit", r)), new Promise((r) => setTimeout(r, 1500))]);
      }
      proc.unref();
      await rm(userDataDir, { recursive: true, force: true }).catch(() => {});
    },
  };
}

function joinSafe(a, b) {
  return path.join(a, b);
}

function normalizeVisibleText(raw) {
  return String(raw ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/\b\d+d\s+\d+h\s+\d+m(?:\s+\d+s)?\b/g, "<COUNTDOWN>")
    .replace(/\b\d+\s+days?,\s+\d+\s+hours?,\s+\d+\s+minutes?(?:,\s+\d+\s+seconds?)?\b/gi, "<COUNTDOWN>")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter((line) => line.length > 0)
    .join("\n")
    .replace(/DAYS\n\d+\nHOURS\n\d+\nMIN\n\d+\nSEC\n\d+/g, "DAYS\n<DD>\nHOURS\n<HH>\nMIN\n<MM>\nSEC\n<SS>");
}

async function withApp(fn) {
  const modules = await loadModules();
  const mf = new Miniflare({
    host: "127.0.0.1",
    port: 0,
    modulesRoot: SERVER_ROOT,
    modules,
    compatibilityDate: "2026-05-15",
    compatibilityFlags: ["nodejs_compat"],
    d1Databases: ["DB"],
    r2Buckets: ["BUCKET"],
    assets: { directory: "dist/client", routerConfig: { has_user_worker: true } },
    bindings: { SITE_ADMIN_EMAIL: OWNER_EMAIL },
  });
  let browser;
  try {
    const db = await mf.getD1Database("DB");
    await migrate(db);

    await db
      .prepare("INSERT INTO course_settings(slug,batch,status,schedule,mode) VALUES(?,?,?,?,?)")
      .bind("dbms", "dds-2612-01", "open", "Starts 15 December 2026 at 6:00 PM IST", "Online")
      .run();

    const facId = "11111111-1111-4111-8111-111111111111";
    const facAccId = "22222222-2222-4222-8222-222222222222";
    const facEmail = "meera.browser@example.invalid";
    await db
      .prepare("INSERT INTO faculty_profiles(id,email,name,department,designation,qualification,bio,active,created_at) VALUES(?,?,?,?,?,?,?,1,?)")
      .bind(facId, facEmail, "Meera Kulkarni", "CSE", "Associate Professor", "Ph.D.", "Distributed systems instructor.", FIXED_ISO)
      .run();
    await db
      .prepare("INSERT INTO faculty_accounts(id,username,email,first_name,last_name,verified_at,created_at) VALUES(?,?,?,?,?,?,?)")
      .bind(facAccId, "meera.browser", facEmail, "Meera", "Kulkarni", FIXED_MS, FIXED_MS)
      .run();
    await db
      .prepare("INSERT INTO faculty_assignments(slug,batch,faculty_id,earned,paid) VALUES(?,?,?,?,?)")
      .bind("dbms", "dds-2612-01", facId, 4000, 1000)
      .run();
    await db
      .prepare("INSERT INTO admin_staff(email,role,active,updated_at) VALUES(?,?,1,?)")
      .bind("staff.browser@example.invalid", "admissions", FIXED_ISO)
      .run();

    const studentHeaders = { "oai-authenticated-user-id": "browser-stu-1", "oai-authenticated-user-email": "browser.student@example.invalid" };
    const adminHeaders = { "oai-authenticated-user-id": "browser-owner", "oai-authenticated-user-email": OWNER_EMAIL };
    const staffHeaders = { "oai-authenticated-user-id": "browser-staff-1", "oai-authenticated-user-email": "staff.browser@example.invalid" };

    const { cookie: stuCookie } = await activatePortal(mf, studentHeaders, "/student");
    const { cookie: admCookie } = await activatePortal(mf, adminHeaders, "/admin");
    const { cookie: staffCookie } = await activatePortal(mf, staffHeaders, "/staff");
    await db
      .prepare("INSERT INTO faculty_auth_sessions(key,account_id,expires_at) VALUES(?,?,?)")
      .bind(sha256Hex(FIXED_FAC_TOKEN), facAccId, Date.now() + 3600_000)
      .run();
    const facCookie = `__Host-scs-faculty=${FIXED_FAC_TOKEN}`;

    await db
      .prepare(`INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,payment_state,class_access,student_user_id)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind("SCS-BBBBBBBBBBBBBBBBBBBB", "hash", "dbms", "dds-2612-01", "Browser Student", "browser.student@example.invalid", "GL Bajaj", FIXED_ISO, 0, "accepted", "waived", 1, "browser-stu-1")
      .run();

    const baseUrl = (await mf.ready).href.replace(/\/$/, "");
    browser = await launchChrome();
    const { cdp } = browser;
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    await cdp.send("Page.enable", {}, sessionId);
    await cdp.send("Network.enable", {}, sessionId);
    await cdp.send("Runtime.enable", {}, sessionId);
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }, sessionId);

    const roleHeaders = {
      public: {},
      student: { ...studentHeaders, Cookie: stuCookie },
      faculty: { Cookie: facCookie },
      staff: { ...staffHeaders, Cookie: staffCookie },
      admin: { ...adminHeaders, Cookie: admCookie },
    };

    const visit = async (routePath, role, theme) => {
      await cdp.send("Network.setExtraHTTPHeaders", { headers: roleHeaders[role] ?? {} }, sessionId);
      await cdp.send("Emulation.setEmulatedMedia", {
        features: [{ name: "prefers-color-scheme", value: theme }, { name: "prefers-reduced-motion", value: "reduce" }],
      }, sessionId);
      const loadPromise = cdp.once("Page.loadEventFired", sessionId, 20000);
      await cdp.send("Page.navigate", { url: `${baseUrl}${routePath}` }, sessionId);
      await loadPromise;
      await cdp.send("Runtime.evaluate", {
        expression: `(() => { document.documentElement.dataset.theme = ${JSON.stringify(theme)}; try { localStorage.setItem("scs-theme", ${JSON.stringify(theme)}); } catch {} })()`,
        returnByValue: true,
      }, sessionId);
      await new Promise((r) => setTimeout(r, 120));
    };

    return await fn({ cdp, sessionId, visit });
  } finally {
    if (browser) await browser.close();
    await mf.dispose();
  }
}

async function captureAllText() {
  return withApp(async ({ cdp, sessionId, visit }) => {
    const pages = {};
    for (const r of ROUTES) {
      pages[r.key] = {};
      for (const theme of ["light", "dark"]) {
        await visit(r.path, r.role, theme);
        const res = await cdp.send("Runtime.evaluate", {
          expression: `document.body ? document.body.innerText : ""`,
          returnByValue: true,
        }, sessionId);
        pages[r.key][theme] = normalizeVisibleText(res.result?.value ?? "");
      }
    }
    return { routeCount: ROUTES.length, themes: ["light", "dark"], pages };
  });
}

async function captureCheckpoints(outDir) {
  mkdirSync(outDir, { recursive: true });
  return withApp(async ({ cdp, sessionId, visit }) => {
    const saved = [];
    for (const r of CHECKPOINT_ROUTES) {
      for (const theme of ["light", "dark"]) {
        await visit(r.path, r.role, theme);
        const { data } = await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }, sessionId);
        const file = path.join(outDir, `${r.name}-${theme}.png`);
        writeFileSync(file, Buffer.from(data, "base64"));
        saved.push(file.replace(/\\/g, "/"));
      }
    }
    return saved;
  });
}

function diffSnapshots(before, after) {
  const diffs = [];
  for (const [key, beforeThemes] of Object.entries(before.pages)) {
    const afterThemes = after.pages[key];
    if (!afterThemes) {
      diffs.push({ route: key, theme: "*", reason: "route missing in current capture" });
      continue;
    }
    for (const theme of ["light", "dark"]) {
      const a = beforeThemes[theme] ?? "";
      const b = afterThemes[theme] ?? "";
      if (a !== b) {
        const aLines = a.split("\n");
        const bLines = b.split("\n");
        const max = Math.max(aLines.length, bLines.length);
        const changes = [];
        for (let i = 0; i < max && changes.length < 12; i++) {
          if (aLines[i] !== bLines[i]) {
            changes.push({ line: i + 1, before: aLines[i] ?? null, after: bLines[i] ?? null });
          }
        }
        diffs.push({ route: key, theme, beforeLines: aLines.length, afterLines: bLines.length, sampleChanges: changes });
      }
    }
  }
  return diffs;
}

const args = process.argv.slice(2);
if (args[0] === "--diff") {
  const beforePath = args[1] || DEFAULT_OUT;
  const before = JSON.parse(readFileSync(beforePath, "utf8"));
  const after = await captureAllText();
  const diffs = diffSnapshots(before, after);
  if (diffs.length === 0) {
    console.log(`PASS: visible-text diff is empty across ${before.routeCount} routes x 2 themes.`);
    process.exit(0);
  }
  console.log(JSON.stringify({ diffCount: diffs.length, diffs }, null, 2));
  process.exit(1);
} else if (args[0] === "--checkpoints") {
  const outDir = args[1] || "docs/swarm2/checkpoints";
  const saved = await captureCheckpoints(outDir);
  console.log(`Saved ${saved.length} checkpoint screenshots to ${outDir}:`);
  for (const f of saved) console.log(" ", f);
} else {
  const outIdx = args.indexOf("--out");
  const outPath = outIdx >= 0 && args[outIdx + 1] ? args[outIdx + 1] : DEFAULT_OUT;
  const snap = await captureAllText();
  mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  writeFileSync(outPath, JSON.stringify(snap, null, 2) + "\n", "utf8");
  console.log(`Wrote ${outPath}: ${snap.routeCount} routes x ${snap.themes.length} themes.`);
}
