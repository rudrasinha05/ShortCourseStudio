#!/usr/bin/env node
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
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
const FIXED_STU_TOKEN = "1".repeat(64);

// Exact 34 routes from scripts/text-freeze.mjs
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

const SWARM4_ROUTES = [
  { key: "s4:/status", path: "/status", role: "public" },
  { key: "s4:/accessibility", path: "/accessibility", role: "public" },
  { key: "s4:/session-expired", path: "/session-expired?role=student&return_to=%2Fstudent", role: "public" },
  { key: "s4:/forgot-password", path: "/forgot-password", role: "public" },
  { key: "s4:/courses/waitlist", path: "/courses/machine-learning", role: "public" },
  { key: "s4:/apply/receipt", path: "/apply/receipt?ref=SCS-BBBBBBBBBBBBBBBBBBBB", role: "student" },
  { key: "s4:/apply/offline", path: "/apply/offline?ref=SCS-CCCCCCCCCCCCCCCCCCCC", role: "student" },
  { key: "s4:/student/withdraw", path: "/student/withdraw?course=SCS-DDDDDDDDDDDDDDDDDDDD", role: "student" },
  { key: "s4:/student/assessment", path: "/student/assessment?course=SCS-BBBBBBBBBBBBBBBBBBBB&day=1", role: "student" },
  { key: "s4:/student/assessment/device-check", path: "/student/assessment/device-check", role: "student" },
  { key: "s4:/student/assessment/result", path: "/student/assessment/result", role: "student" },
  { key: "s4:/student/data", path: "/student/data", role: "student" },
  { key: "s4:/student/feedback", path: "/student/feedback", role: "student" },
  { key: "s4:/student/support/id", path: "/student/support/sup-browser-1", role: "student" },
  { key: "s4:/student/wishlist", path: "/student?view=wishlist", role: "student" },
  { key: "s4:/faculty/invite", path: "/faculty/invite", role: "faculty" },
  { key: "s4:/faculty/agreement", path: "/faculty/agreement", role: "faculty" },
  { key: "s4:/faculty/live", path: "/faculty/live", role: "faculty" },
  { key: "s4:/faculty/flags", path: "/faculty/flags", role: "faculty" },
  { key: "s4:/faculty/disputes", path: "/faculty/disputes", role: "faculty" },
  { key: "s4:/faculty/feedback", path: "/faculty/feedback", role: "faculty" },
  { key: "s4:/faculty/payout-statement", path: "/faculty/payout-statement", role: "faculty" },
  { key: "s4:/faculty/academic", path: "/faculty/academic", role: "faculty" },
  { key: "s4:/staff/handover", path: "/staff/handover", role: "staff" },
  { key: "s4:/staff/proctoring", path: "/staff/proctoring", role: "staff" },
  { key: "s4:/staff/reports", path: "/staff/reports", role: "staff" },
  { key: "s4:/staff/batch-ops", path: "/staff/batch-ops", role: "staff" },
  { key: "s4:/staff/support-threads", path: "/staff/support-threads", role: "staff" },
  { key: "s4:/staff/academic", path: "/staff/academic", role: "staff" },
  { key: "s4:/admin/payments/refunds", path: "/admin/payments/refunds", role: "admin" },
  { key: "s4:/admin/payments/chargebacks", path: "/admin/payments/chargebacks", role: "admin" },
  { key: "s4:/admin/reports", path: "/admin/reports", role: "admin" },
  { key: "s4:/admin/batch-ops", path: "/admin/batch-ops", role: "admin" },
  { key: "s4:/admin/data-requests", path: "/admin/data-requests", role: "admin" },
  { key: "s4:/admin/support-threads", path: "/admin/support-threads", role: "admin" },
  { key: "s4:/admin/students/duplicates", path: "/admin/students/duplicates", role: "admin" },
  { key: "s4:/admin/message-previews", path: "/admin/message-previews", role: "admin" },
  { key: "s4:/admin/payments/flags", path: "/admin/payments/flags", role: "admin" },
  { key: "s4:/admin/academic", path: "/admin/academic", role: "admin" },
  { key: "s4:/admin/students/delete", path: "/admin/students/delete", role: "admin" },
  { key: "s4:/admin/students/delete/bulk", path: "/admin/students/delete/bulk", role: "admin" },
];

const VIEWPORTS = [
  { name: "390px", width: 390, height: 844, mobile: true },
  { name: "1280px", width: 1280, height: 800, mobile: false },
];

const THEMES = ["light", "dark"];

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
  once(method, sessionId = "*", timeoutMs = 20000) {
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
  const userDataDir = await mkdtemp(path.join(tmpdir(), "scs-a7-audit-"));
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

// In-page audit script injected into Headless Chrome via Runtime.evaluate.
const PAGE_AUDIT_SOURCE = `(viewportWidth, isMobile, theme) => {
  const rootBg = theme === "dark" ? [12, 13, 12, 1] : [255, 255, 255, 1];

  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  function parseColor(str) {
    if (!str || str === "transparent" || str === "none") return [0, 0, 0, 0];
    const s = str.trim();
    let m = s.match(/^rgba?\\(\\s*([\\d.]+)[\\s,]+([\\d.]+)[\\s,]+([\\d.]+)(?:[\\s,/]+([\\d.]+%?))?\\s*\\)$/i);
    if (m) {
      let a = 1;
      if (m[4] !== undefined) {
        a = m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      }
      return [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]), clamp01(a)];
    }
    m = s.match(/^color\\(\\s*srgb\\s+([\\d.+-]+)\\s+([\\d.+-]+)\\s+([\\d.+-]+)(?:\\s*\\/\\s*([\\d.+-]+%?))?\\s*\\)$/i);
    if (m) {
      let a = 1;
      if (m[4] !== undefined) {
        a = m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      }
      return [
        clamp01(parseFloat(m[1])) * 255,
        clamp01(parseFloat(m[2])) * 255,
        clamp01(parseFloat(m[3])) * 255,
        clamp01(a),
      ];
    }
    return [0, 0, 0, 0];
  }

  // Composite fg [r,g,b,a] over bg [r,g,b,a]
  function blendOver(fg, bg) {
    const fa = clamp01(fg[3]);
    if (fa <= 0) return bg;
    if (fa >= 1) return [fg[0], fg[1], fg[2], 1];
    const ba = clamp01(bg[3]);
    const outA = fa + ba * (1 - fa);
    if (outA <= 0) return [0, 0, 0, 0];
    return [
      (fg[0] * fa + bg[0] * ba * (1 - fa)) / outA,
      (fg[1] * fa + bg[1] * ba * (1 - fa)) / outA,
      (fg[2] * fa + bg[2] * ba * (1 - fa)) / outA,
      outA,
    ];
  }

  function splitTopLevelCommas(str) {
    const parts = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === "(") depth++;
      else if (ch === ")") depth--;
      else if (ch === "," && depth === 0) {
        parts.push(str.slice(start, i).trim());
        start = i + 1;
      }
    }
    parts.push(str.slice(start).trim());
    return parts.filter(Boolean);
  }

  function extractGradientColors(gradStr) {
    const colors = [];
    const re = /(?:rgba?\\([^)]+\\)|color\\(srgb\\s+[^)]+\\)|transparent)/gi;
    let m;
    while ((m = re.exec(gradStr)) !== null) {
      colors.push(parseColor(m[0]));
    }
    return colors;
  }

  function interpolateStops(stops, t) {
    if (stops.length === 0) return [0, 0, 0, 0];
    if (stops.length === 1) return stops[0];
    const clamped = clamp01(t);
    const scaled = clamped * (stops.length - 1);
    const idx = Math.min(stops.length - 2, Math.floor(scaled));
    const frac = scaled - idx;
    const a = stops[idx];
    const b = stops[idx + 1];
    return [
      a[0] + (b[0] - a[0]) * frac,
      a[1] + (b[1] - a[1]) * frac,
      a[2] + (b[2] - a[2]) * frac,
      a[3] + (b[3] - a[3]) * frac,
    ];
  }

  function evalGradientLayer(layer, boxRect, sampleX, sampleY) {
    const lower = layer.toLowerCase();
    if (!lower.includes("gradient(")) return null;
    const openIdx = layer.indexOf("(");
    const closeIdx = layer.lastIndexOf(")");
    if (openIdx < 0 || closeIdx <= openIdx) return null;
    const inner = layer.slice(openIdx + 1, closeIdx);
    const args = splitTopLevelCommas(inner);
    if (args.length === 0) return null;

    const w = Math.max(1, boxRect.width);
    const h = Math.max(1, boxRect.height);
    const rx = clamp01((sampleX - boxRect.left) / w);
    const ry = clamp01((sampleY - boxRect.top) / h);

    if (lower.startsWith("linear-gradient(")) {
      let angleDeg = 180; // CSS default: to bottom
      let stopArgs = args;
      const first = args[0].toLowerCase();
      const degMatch = first.match(/^([+-]?[\\d.]+)deg$/);
      if (degMatch) {
        angleDeg = parseFloat(degMatch[1]);
        stopArgs = args.slice(1);
      } else if (first.startsWith("to ")) {
        if (first === "to top") angleDeg = 0;
        else if (first === "to right") angleDeg = 90;
        else if (first === "to bottom") angleDeg = 180;
        else if (first === "to left") angleDeg = 270;
        else if (first.includes("bottom") && first.includes("right")) angleDeg = 135;
        else if (first.includes("top") && first.includes("right")) angleDeg = 45;
        stopArgs = args.slice(1);
      }
      const stops = stopArgs.flatMap((s) => extractGradientColors(s));
      const rad = ((angleDeg - 90) * Math.PI) / 180;
      const dx = Math.cos(rad);
      const dy = Math.sin(rad);
      // Project (rx - 0.5, ry - 0.5) onto gradient direction
      const proj = (rx - 0.5) * dx + (ry - 0.5) * dy + 0.5;
      return interpolateStops(stops, proj);
    }

    if (lower.startsWith("radial-gradient(")) {
      let cx = 0.5;
      let cy = 0.5;
      let stopArgs = args;
      const first = args[0].toLowerCase();
      if (!/^(?:rgba?\\(|color\\(|transparent)/.test(first)) {
        const atMatch = first.match(/at\\s+([+-]?[\\d.]+)%\\s+([+-]?[\\d.]+)%/);
        if (atMatch) {
          cx = parseFloat(atMatch[1]) / 100;
          cy = parseFloat(atMatch[2]) / 100;
        }
        stopArgs = args.slice(1);
      }
      const stops = stopArgs.flatMap((s) => extractGradientColors(s));
      const dist = Math.hypot(rx - cx, ry - cy) / 0.85;
      return interpolateStops(stops, dist);
    }

    // Repeating gradients are decorative grid lines at low alpha; average or skip
    return null;
  }

  function luminance([r, g, b]) {
    const chan = (v) => {
      const s = clamp01(v / 255);
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
  }

  function contrastRatio(c1, c2) {
    const l1 = luminance(c1);
    const l2 = luminance(c2);
    const hi = Math.max(l1, l2);
    const lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
  }

  function rgbHex([r, g, b]) {
    const h = (n) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, "0");
    return "#" + h(r) + h(g) + h(b);
  }

  function describeEl(el) {
    if (!el || !el.tagName) return "unknown";
    const tag = el.tagName.toLowerCase();
    const id = el.id ? "#" + el.id : "";
    const cls = typeof el.className === "string" && el.className.trim()
      ? "." + el.className.trim().split(/\\s+/).slice(0, 3).join(".")
      : "";
    return tag + id + cls;
  }

  function isElementVisible(el) {
    let cur = el;
    while (cur && cur.nodeType === 1) {
      if (cur.hasAttribute("hidden")) return false;
      if (cur.tagName === "DIALOG" && !cur.hasAttribute("open")) return false;
      if (cur.tagName === "DETAILS" && !cur.hasAttribute("open")) {
        // Only direct <summary> child is visible when <details> is closed
        if (el !== cur && !el.closest("summary")) return false;
        const sum = el.closest("summary");
        if (!sum || sum.parentElement !== cur) return false;
      }
      const cs = getComputedStyle(cur);
      if (cs.display === "none" || cs.visibility === "hidden" || cs.visibility === "collapse") {
        return false;
      }
      if (parseFloat(cs.opacity) === 0) return false;
      if (
        cs.clip === "rect(0px, 0px, 0px, 0px)" ||
        cs.clipPath.includes("inset(50%)") ||
        ((cs.overflow === "hidden" || cs.overflowX === "hidden") &&
          cur.getBoundingClientRect().width <= 1 &&
          cur.getBoundingClientRect().height <= 1)
      ) {
        return false;
      }
      cur = cur.parentElement;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return false;
    if (rect.bottom <= 0 || rect.right <= 0) return false;
    return true;
  }

  function effectiveBackground(el, sampleX, sampleY) {
    const chain = [];
    let cur = el;
    while (cur && cur.nodeType === 1) {
      chain.push(cur);
      cur = cur.parentElement;
    }
    chain.reverse(); // html -> body -> ... -> el
    let bg = rootBg;
    for (const node of chain) {
      const cs = getComputedStyle(node);
      const op = clamp01(parseFloat(cs.opacity) || 1);
      const bgc = parseColor(cs.backgroundColor);
      if (bgc[3] > 0) {
        bg = blendOver([bgc[0], bgc[1], bgc[2], bgc[3] * op], bg);
      }
      if (cs.backgroundImage && cs.backgroundImage !== "none" && cs.backgroundClip !== "text") {
        const layers = splitTopLevelCommas(cs.backgroundImage).reverse(); // bottom-most layer first
        const boxRect = node.getBoundingClientRect();
        for (const layer of layers) {
          const gc = evalGradientLayer(layer, boxRect, sampleX, sampleY);
          if (gc && gc[3] > 0) {
            bg = blendOver([gc[0], gc[1], gc[2], gc[3] * op], bg);
          }
        }
      }
    }
    return bg;
  }

  function effectiveOpacity(el) {
    let op = 1;
    let cur = el;
    while (cur && cur.nodeType === 1) {
      op *= clamp01(parseFloat(getComputedStyle(cur).opacity) || 1);
      cur = cur.parentElement;
    }
    return op;
  }

  // 1. Horizontal overflow check
  const scrollWidth = document.documentElement.scrollWidth;
  const innerWidth = window.innerWidth;
  const clientWidth = document.documentElement.clientWidth;
  const pageOverflowPx = Math.max(0, scrollWidth - (innerWidth + 1));

  // Also check unclipped visible content elements extending past viewport width
  const unclippedOverflows = [];
  const contentCandidates = document.querySelectorAll(
    "h1, h2, h3, h4, p, a, button, input, select, textarea, summary, .panel, .am-card, .course, .enroll, .outcome"
  );
  for (const el of contentCandidates) {
    if (!isElementVisible(el)) continue;
    const rect = el.getBoundingClientRect();
    if (rect.right <= innerWidth + 1.5 && rect.left >= -1.5) continue;
    // Check if inside an intentional horizontal scroll or clip container below body
    let clippedOrScrollable = false;
    let p = el.parentElement;
    while (p && p !== document.body && p !== document.documentElement) {
      const pcs = getComputedStyle(p);
      if (["auto", "scroll", "hidden", "clip"].includes(pcs.overflowX)) {
        clippedOrScrollable = true;
        break;
      }
      p = p.parentElement;
    }
    if (!clippedOrScrollable) {
      unclippedOverflows.push({
        selector: describeEl(el),
        left: Math.round(rect.left * 10) / 10,
        right: Math.round(rect.right * 10) / 10,
        innerWidth,
        text: (el.innerText || "").trim().slice(0, 40),
      });
      if (unclippedOverflows.length >= 8) break;
    }
  }

  // 2. Text contrast check across all visible text nodes
  const contrastFailures = [];
  const seenContrastKeys = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let textNodesChecked = 0;
  let tNode;
  while ((tNode = walker.nextNode())) {
    const raw = tNode.nodeValue;
    if (!raw || !raw.trim()) continue;
    // Ignore whitespace/zero-glyph nodes
    if (!/[\\p{L}\\p{N}₹%+]/u.test(raw)) continue;
    const el = tNode.parentElement;
    if (!el) continue;
    const tag = el.tagName;
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "TEMPLATE") continue;
    if (el.closest("svg")) continue;
    if (!isElementVisible(el)) continue;
    if (el.closest(":disabled, [aria-disabled='true']")) continue;

    const cs = getComputedStyle(el);
    const fontSize = parseFloat(cs.fontSize) || 0;
    if (fontSize < 1) continue;

    const totalOp = effectiveOpacity(el);
    // Pure decorative watermark (e.g. background code motif)
    if (el.closest("[aria-hidden='true']") && cs.pointerEvents === "none" && totalOp < 0.4) {
      continue;
    }

    const range = document.createRange();
    range.selectNodeContents(tNode);
    const rRect = range.getBoundingClientRect();
    if (rRect.width < 1 || rRect.height < 1) continue;

    const sampleX = rRect.left + rRect.width / 2;
    const sampleY = rRect.top + rRect.height / 2;
    const bg = effectiveBackground(el, sampleX, sampleY);

    let fgRaw;
    if (
      (cs.webkitBackgroundClip === "text" || cs.backgroundClip === "text") &&
      parseColor(cs.webkitTextFillColor)[3] === 0 &&
      cs.backgroundImage !== "none"
    ) {
      const stops = extractGradientColors(cs.backgroundImage).filter((c) => c[3] > 0.5);
      fgRaw = stops.length > 0 ? stops[0] : parseColor(cs.color);
    } else {
      const fill = parseColor(cs.webkitTextFillColor);
      fgRaw = cs.webkitTextFillColor && fill[3] > 0 ? fill : parseColor(cs.color);
    }

    const fg = blendOver([fgRaw[0], fgRaw[1], fgRaw[2], fgRaw[3] * totalOp], bg);
    const ratio = contrastRatio(fg, bg);
    const weight = parseInt(cs.fontWeight, 10) || (cs.fontWeight === "bold" ? 700 : 400);
    const isLarge = fontSize >= 24 || (fontSize >= 18 && weight >= 700);
    const minRatio = isLarge ? 3.0 : 4.5;
    textNodesChecked++;

    if (ratio + 0.02 < minRatio) {
      const key = describeEl(el) + "|" + rgbHex(fg) + "|" + rgbHex(bg) + "|" + Math.round(fontSize);
      if (!seenContrastKeys.has(key)) {
        seenContrastKeys.add(key);
        contrastFailures.push({
          selector: describeEl(el),
          text: raw.trim().replace(/\\s+/g, " ").slice(0, 48),
          fg: rgbHex(fg),
          bg: rgbHex(bg),
          ratio: Math.round(ratio * 100) / 100,
          required: minRatio,
          fontSize: Math.round(fontSize * 10) / 10,
          fontWeight: weight,
        });
      }
    }
  }

  // 3. Focus rings (:focus-visible) check on unique interactive elements
  const focusFailures = [];
  const focusables = Array.from(
    document.querySelectorAll(
      "a[href], button:not(:disabled), input:not([type='hidden']):not(:disabled), select:not(:disabled), textarea:not(:disabled), summary"
    )
  ).filter((el) => el.classList.contains("skip") || isElementVisible(el));

  const seenFocusSigs = new Set();
  const prevActive = document.activeElement;
  let focusChecked = 0;

  for (const el of focusables) {
    const sig = describeEl(el) + "|" + (el.parentElement ? describeEl(el.parentElement) : "");
    if (seenFocusSigs.has(sig)) continue;
    seenFocusSigs.add(sig);
    if (focusChecked >= 30) break;

    el.focus({ preventScroll: true });
    if (document.activeElement !== el) continue;
    focusChecked++;

    // Check outline on el or a :focus-within wrapper / adjacent styled sibling (e.g. hidden radio + span)
    const candidates = [el];
    if (el.nextElementSibling) candidates.push(el.nextElementSibling);
    if (el.parentElement) candidates.push(el.parentElement);
    if (el.parentElement?.parentElement) candidates.push(el.parentElement.parentElement);

    let hasVisibleRing = false;
    let ringDetail = "";
    for (const cand of candidates) {
      const ccs = getComputedStyle(cand);
      const ow = parseFloat(ccs.outlineWidth) || 0;
      const oc = parseColor(ccs.outlineColor);
      if (ccs.outlineStyle !== "none" && ow >= 1.5 && oc[3] >= 0.2) {
        const rect = cand.getBoundingClientRect();
        const sx = rect.width > 0 ? rect.left + rect.width / 2 : 100;
        const sy = rect.height > 0 ? rect.top + rect.height / 2 : 40;
        const parentBg = cand.parentElement
          ? effectiveBackground(cand.parentElement, sx, sy)
          : rootBg;
        const selfBg = effectiveBackground(cand, sx, sy);
        const blendedOutline = blendOver(oc, parentBg);
        const crOuter = contrastRatio(blendedOutline, parentBg);
        const crInner = contrastRatio(blendedOutline, selfBg);
        const bestCr = Math.max(crOuter, crInner);
        ringDetail = rgbHex(blendedOutline) + " vs " + rgbHex(parentBg) + " (" + bestCr.toFixed(2) + ":1)";
        if (bestCr >= 2.8) {
          hasVisibleRing = true;
          break;
        }
      }
    }

    if (!hasVisibleRing) {
      focusFailures.push({
        selector: describeEl(el),
        matchesFocusVisible: el.matches(":focus-visible"),
        detail: ringDetail || "no outline >= 1.5px",
      });
    }
  }
  if (prevActive && typeof prevActive.focus === "function") {
    try { prevActive.focus({ preventScroll: true }); } catch {}
  } else if (document.activeElement && typeof document.activeElement.blur === "function") {
    try { document.activeElement.blur(); } catch {}
  }

  // 4. Primary interactive button/link/control tap targets >= 44px at 390px
  const tapFailures = [];
  let tapChecked = 0;
  if (isMobile) {
    const tapSelector = [
      "button:not(:disabled)",
      "a.btn",
      "a.k-btn",
      "a.navbutton",
      ".menu-toggle",
      ".theme-toggle",
      ".wishlist-button",
      ".admin-site-link",
      ".admin-sidebar a",
      ".admin-tabs a",
      ".portal-nav a",
      ".subject-nav a",
      ".faculty-auth-tabs a",
      ".admin-jump a",
      ".profile-links a",
      ".course-format-options label",
      "summary",
      "input:not([type='hidden']):not([type='checkbox']):not([type='radio']):not(:disabled)",
      "select:not(:disabled)",
      "textarea:not(:disabled)",
      "a.back",
      "a.faculty-login-back",
      "a.admin-login-back",
    ].join(", ");

    const seenTapSigs = new Set();
    for (const el of document.querySelectorAll(tapSelector)) {
      if (!isElementVisible(el)) continue;
      // Hidden radio/file inputs styled via label wrapper
      const cs = getComputedStyle(el);
      if (cs.position === "absolute" && el.getBoundingClientRect().width <= 2) continue;

      const rect = el.getBoundingClientRect();
      let effH = rect.height;
      let effW = rect.width;
      // Inputs inside an interactive label/span wrapper (e.g. .compact-search-bar, .admin-credentials label > span)
      if (el.tagName === "INPUT" && el.parentElement) {
        const pRect = el.parentElement.getBoundingClientRect();
        effH = Math.max(effH, pRect.height);
        effW = Math.max(effW, pRect.width);
      }

      tapChecked++;
      const isIconOnly =
        (el.tagName === "BUTTON" || el.classList.contains("theme-toggle") || el.classList.contains("menu-toggle")) &&
        !(el.innerText || "").trim();
      const tooSmall = effH < 43.5 || (isIconOnly && effW < 43.5);
      if (tooSmall) {
        const sig = describeEl(el) + "|" + Math.round(effW) + "x" + Math.round(effH);
        if (!seenTapSigs.has(sig)) {
          seenTapSigs.add(sig);
          tapFailures.push({
            selector: describeEl(el),
            width: Math.round(effW * 10) / 10,
            height: Math.round(effH * 10) / 10,
            text: ((el.innerText || el.getAttribute("aria-label") || "").trim()).slice(0, 36),
          });
        }
      }
    }
  }

  return {
    scrollWidth,
    innerWidth,
    clientWidth,
    pageOverflowPx,
    unclippedOverflows,
    textNodesChecked,
    contrastFailures,
    focusChecked,
    focusFailures,
    tapChecked,
    tapFailures,
  };
}`;

async function runAudit(swarm4 = false) {
  const activeRoutes = swarm4 ? SWARM4_ROUTES : ROUTES;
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
    bindings: {
      SITE_ADMIN_EMAIL: OWNER_EMAIL,
      ...(swarm4 ? { RESEND_API_KEY: "re_audit_key", REMINDER_EMAIL_FROM: "noreply@example.invalid" } : {}),
    },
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

    const stuAccId = "33333333-3333-4333-8333-333333333333";
    const stuEmail = "browser.student@example.invalid";
    await db
      .prepare("INSERT INTO student_accounts(id,username,email,full_name,password,created_at) VALUES(?,?,?,?,?,?)")
      .bind(stuAccId, "browser.student", stuEmail, "Browser Student", "unused-password-hash", FIXED_MS)
      .run();
    await db
      .prepare(
        "INSERT INTO student_onboarding(student_id,phone,college_type,college_name,programme,academic_year,completed_at) VALUES(?,?,?,?,?,?,?)",
      )
      .bind(
        stuAccId,
        "+919876543210",
        "glbajaj",
        "GL Bajaj Institute of Technology and Management",
        "",
        "3",
        FIXED_ISO,
      )
      .run();
    await db
      .prepare(
        "INSERT INTO student_notifications(id,student_id,kind,title,body,href,created_at,read_at) VALUES(?,?,?,?,?,?,?,?)",
      )
      .bind(
        "notif-browser-1",
        stuAccId,
        "class",
        "DBMS batch opens soon",
        "Day 1 schedule and slides are ready in your dashboard.",
        "/student",
        FIXED_MS,
        null,
      )
      .run();
    await db
      .prepare("INSERT INTO portal_sessions(key,role,account,expires_at) VALUES(?,?,?,?)")
      .bind(sha256Hex(FIXED_STU_TOKEN), "student", `student-account:${stuAccId}`, Date.now() + 3600_000)
      .run();
    const stuCookie = `__Host-scs-active-portal=${FIXED_STU_TOKEN}`;

    const adminHeaders = { "oai-authenticated-user-id": "browser-owner", "oai-authenticated-user-email": OWNER_EMAIL };
    const staffHeaders = { "oai-authenticated-user-id": "browser-staff-1", "oai-authenticated-user-email": "staff.browser@example.invalid" };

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
      .bind("SCS-BBBBBBBBBBBBBBBBBBBB", "hash", "dbms", "dds-2612-01", "Browser Student", stuEmail, "GL Bajaj", FIXED_ISO, 0, "accepted", "waived", 1, `student:${stuAccId}`)
      .run();

    if (swarm4) {
      const { FLAG_NAMES } = await import("../lib/feature-flags.ts").catch(() => ({ FLAG_NAMES: [] }));
      const allFlags = Object.fromEntries((FLAG_NAMES.length ? FLAG_NAMES : [
        "seat_hold","late_payment","refund_flow","chargeback_dispute","waitlist_notify","batch_postpone_cancel",
        "bulk_messages","marks_dispute","question_void_rescore","makeup_extension","proctoring_review",
        "student_feedback","certificate_lifecycle","device_check","support_threads","student_data_requests",
        "student_withdraw","offline_payment","payment_live_status","reports_insights","payout_tds_statements",
        "forgot_password","faculty_invites","faculty_agreement","staff_handover","cookie_notice","help_search",
        "calendar_ics","duplicate_review",
      ]).map((k) => [k, true]));
      await db.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(allFlags), FIXED_ISO).run();
      await db.prepare("UPDATE admin_staff SET role='academic' WHERE email='staff.browser@example.invalid'").run();
      await db.prepare("INSERT INTO course_settings(slug,batch,status,schedule,mode) VALUES(?,?,?,?,?)").bind("machine-learning", "ml-2612-01", "closed", "Starts 20 December 2026 at 6:00 PM IST", "Online").run();
      await db.prepare(`INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,payment_state,class_access,student_user_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind("SCS-CCCCCCCCCCCCCCCCCCCC", "hash2", "dbms", "dds-2612-01", "Browser Student", "unpaid@example.invalid", "External College", FIXED_ISO, 250000, "accepted", "unpaid", 0, `student:${stuAccId}`).run();
      await db.prepare(`INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,payment_state,payment_id,class_access,student_user_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind("SCS-DDDDDDDDDDDDDDDDDDDD", "hash3", "dbms", "dds-2612-01", "Browser Student", "paid@example.invalid", "External College", FIXED_ISO, 250000, "accepted", "paid", "pay_browser_1", 1, `student:${stuAccId}`).run();
      await db.prepare("INSERT INTO assessments(slug,batch,day,title,questions,pass_percent,duration_minutes,updated_at) VALUES(?,?,1,?,?,50,20,?)").bind("dbms", "dds-2612-01", "Day 1 Test", JSON.stringify([{ q: "What is ACID?", options: ["Atomicity", "Speed"], answer: 0 }]), FIXED_MS).run();
      await db.prepare("INSERT INTO assessment_attempts(application_id,slug,batch,day,answers,correct,total,score_percent,submitted_at,status,violations) VALUES(?,?,?,1,'[0]',1,1,100,?,'submitted',2)").bind("SCS-BBBBBBBBBBBBBBBBBBBB", "dbms", "dds-2612-01", FIXED_MS).run();
      await db.prepare("INSERT INTO applicant_support(id,application_id,type,message,status,response,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)").bind("sup-browser-1", "SCS-BBBBBBBBBBBBBBBBBBBB", "general", "Need help with batch timing", "open", "", FIXED_ISO, FIXED_ISO).run();
      await db.prepare("INSERT INTO faculty_batch_invites(id,faculty_id,slug,batch,status,created_at) VALUES('inv-browser-1',?,?,?,'pending',?)").bind(facId, "dbms", "dds-2612-02", FIXED_ISO).run();
      await db.prepare("INSERT INTO marks_disputes(id,application_id,slug,batch,day,question_index,student_note,status,created_at,updated_at) VALUES('disp-browser-1','SCS-BBBBBBBBBBBBBBBBBBBB','dbms','dds-2612-01',1,0,'Check question 1','open',?,?)").bind(FIXED_ISO, FIXED_ISO).run();
      await db.prepare("INSERT INTO course_feedback(id,application_id,slug,batch,rating,pace_rating,comment,created_at) VALUES('fb-browser-1','SCS-BBBBBBBBBBBBBBBBBBBB','dbms','dds-2612-01',5,4,'Great pacing',?)").bind(FIXED_ISO).run();
      await db.prepare("INSERT INTO payment_refunds(id,application_id,payment_id,amount,kind,status,reason,requested_by,created_at,updated_at) VALUES('rfnd-browser-1','SCS-DDDDDDDDDDDDDDDDDDDD','pay_browser_1',125000,'standard','requested','Schedule clash',?, ?, ?)").bind(stuEmail, FIXED_ISO, FIXED_ISO).run();
      await db.prepare("INSERT INTO payment_disputes(id,application_id,payment_id,gateway_dispute_id,status,access_paused,notes,opened_at,updated_at) VALUES('cb-browser-1','SCS-DDDDDDDDDDDDDDDDDDDD','pay_browser_1','disp_GW_B1','open',1,'',?,?)").bind(FIXED_ISO, FIXED_ISO).run();
      await db.prepare("INSERT INTO staff_handover_notes(id,shift_label,note,author_email,author_role,created_at) VALUES('ho-browser-1','Evening shift','Pending slip verification for batch 1','staff.browser@example.invalid','academic',?)").bind(FIXED_ISO).run();
    }

    const baseUrl = (await mf.ready).href.replace(/\/$/, "");
    browser = await launchChrome();
    const { cdp } = browser;
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    await cdp.send("Page.enable", {}, sessionId);
    await cdp.send("Network.enable", {}, sessionId);
    await cdp.send("Runtime.enable", {}, sessionId);

    const roleHeaders = {
      public: {},
      student: { Cookie: stuCookie },
      faculty: { Cookie: facCookie },
      staff: { ...staffHeaders, Cookie: staffCookie },
      admin: { ...adminHeaders, Cookie: admCookie },
    };

    const issues = {
      overflow: [],
      contrast: [],
      focus: [],
      tap: [],
    };
    let totalChecks = 0;
    let totalTextNodes = 0;
    let totalFocusNodes = 0;
    let totalTapNodes = 0;

    for (const vp of VIEWPORTS) {
      await cdp.send(
        "Emulation.setDeviceMetricsOverride",
        { width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: vp.mobile },
        sessionId,
      );

      for (const theme of THEMES) {
        await cdp.send(
          "Emulation.setEmulatedMedia",
          {
            features: [
              { name: "prefers-color-scheme", value: theme },
              { name: "prefers-reduced-motion", value: "reduce" },
            ],
          },
          sessionId,
        );

        for (const route of activeRoutes) {
          await cdp.send("Network.setExtraHTTPHeaders", { headers: roleHeaders[route.role] ?? {} }, sessionId);
          const loadPromise = cdp.once("Page.loadEventFired", sessionId, 20000);
          await cdp.send("Page.navigate", { url: `${baseUrl}${route.path}` }, sessionId);
          await loadPromise;

          await cdp.send(
            "Runtime.evaluate",
            {
              expression: `(() => {
                document.documentElement.dataset.theme = ${JSON.stringify(theme)};
                try { localStorage.setItem("scs-theme", ${JSON.stringify(theme)}); } catch {}
                return document.fonts ? document.fonts.ready.then(() => true) : true;
              })()`,
              awaitPromise: true,
              returnByValue: true,
            },
            sessionId,
          );
          await new Promise((r) => setTimeout(r, 90));

          // Activate keyboard focus-visible modality in Chromium
          await cdp.send(
            "Input.dispatchKeyEvent",
            { type: "rawKeyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 },
            sessionId,
          );
          await cdp.send(
            "Input.dispatchKeyEvent",
            { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 },
            sessionId,
          );

          const evalRes = await cdp.send(
            "Runtime.evaluate",
            {
              expression: `(() => {
                const audit = (${PAGE_AUDIT_SOURCE})(${vp.width}, ${vp.mobile}, ${JSON.stringify(theme)});
                audit.finalPathname = location.pathname;
                return audit;
              })()`,
              returnByValue: true,
            },
            sessionId,
          );
          if (evalRes.exceptionDetails) {
            throw new Error(
              `Audit eval failed on ${route.key} (${vp.name}/${theme}): ${
                evalRes.exceptionDetails.exception?.description || evalRes.exceptionDetails.text
              }`,
            );
          }

          const res = evalRes.result.value;
          if (route.key === "student:/student/notifications" && res.finalPathname !== "/student/notifications") {
            throw new Error(
              `Expected ${route.key} to render /student/notifications directly, got redirect to ${res.finalPathname}`,
            );
          }
          totalChecks++;
          totalTextNodes += res.textNodesChecked;
          totalFocusNodes += res.focusChecked;
          totalTapNodes += res.tapChecked;

          if (res.pageOverflowPx > 0 || res.unclippedOverflows.length > 0) {
            issues.overflow.push({
              route: route.key,
              viewport: vp.name,
              theme,
              scrollWidth: res.scrollWidth,
              innerWidth: res.innerWidth,
              unclippedOverflows: res.unclippedOverflows,
            });
          }
          for (const c of res.contrastFailures) {
            issues.contrast.push({ route: route.key, viewport: vp.name, theme, ...c });
          }
          for (const f of res.focusFailures) {
            issues.focus.push({ route: route.key, viewport: vp.name, theme, ...f });
          }
          for (const t of res.tapFailures) {
            issues.tap.push({ route: route.key, viewport: vp.name, theme, ...t });
          }
        }
      }
    }

    return {
      summary: {
        routes: activeRoutes.length,
        viewports: VIEWPORTS.map((v) => v.name),
        themes: THEMES,
        combinationsAudited: totalChecks,
        textNodesChecked: totalTextNodes,
        focusControlsChecked: totalFocusNodes,
        mobileTapControlsChecked: totalTapNodes,
        overflowViolations: issues.overflow.length,
        contrastViolations: issues.contrast.length,
        focusViolations: issues.focus.length,
        tapViolations: issues.tap.length,
      },
      issues,
    };
  } finally {
    if (browser) await browser.close();
    await mf.dispose();
  }
}

const args = process.argv.slice(2);
const swarm4Mode = args.includes("--swarm4");
const outIdx = args.indexOf("--out");
const outPath = outIdx >= 0 && args[outIdx + 1] ? args[outIdx + 1] : null;

const report = await runAudit(swarm4Mode);
if (outPath) {
  mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  writeFileSync(outPath, JSON.stringify(report, null, 2) + "\n", "utf8");
}

const totalViolations =
  report.summary.overflowViolations +
  report.summary.contrastViolations +
  report.summary.focusViolations +
  report.summary.tapViolations;

if (totalViolations === 0) {
  console.log(
    `PASS: A7 visual audit passed across ${report.summary.routes} routes x 2 viewports (390px, 1280px) x 2 themes (light, dark) = ${report.summary.combinationsAudited} renders (` +
      `0 horizontal overflow, ${report.summary.textNodesChecked} text nodes >= WCAG AA contrast, ` +
      `${report.summary.focusControlsChecked} focus-visible checks, ${report.summary.mobileTapControlsChecked} 390px tap targets >= 44px).`,
  );
  process.exit(0);
} else {
  console.log("FAIL: A7 visual audit detected violations:");
  console.log(JSON.stringify(report.summary, null, 2));
  for (const kind of ["overflow", "contrast", "focus", "tap"]) {
    if (report.issues[kind].length > 0) {
      console.log(`\n--- ${kind.toUpperCase()} (${report.issues[kind].length}) ---`);
      for (const item of report.issues[kind].slice(0, 40)) {
        console.log(" ", JSON.stringify(item));
      }
      if (report.issues[kind].length > 40) {
        console.log(`  ... and ${report.issues[kind].length - 40} more`);
      }
    }
  }
  process.exit(1);
}
