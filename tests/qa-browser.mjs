import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Miniflare } from "miniflare";
import { activatePortal } from "./helpers/scoped-fetch.mjs";
import { seedFixtureCourses } from "./helpers/seed-courses.mjs";

const CHROME_PATH =
  process.env.CHROME_PATH ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const SERVER_ROOT = "dist/server";
const OWNER_EMAIL = "owner@example.invalid";

const sha256Hex = (value) =>
  createHash("sha256").update(value).digest("hex");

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
        if (msg.error) {
          reject(new Error(`${msg.error.message} (${msg.error.code})`));
        } else {
          resolve(msg.result);
        }
        return;
      }
      if (msg.method) {
        const key = `${msg.sessionId ?? ""}:${msg.method}`;
        for (const fn of this.listeners.get(key) ?? []) fn(msg.params);
        for (const fn of this.listeners.get(`*:${msg.method}`) ?? []) {
          fn(msg.params, msg.sessionId);
        }
      }
    });
  }

  send(method, params = {}, sessionId = undefined) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
      this.ws.send(JSON.stringify(payload));
    });
  }

  on(method, fn, sessionId = "*") {
    const key = `${sessionId}:${method}`;
    if (!this.listeners.has(key)) this.listeners.set(key, []);
    this.listeners.get(key).push(fn);
  }

  once(method, sessionId = "*", timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const key = `${sessionId}:${method}`;
      const timer = setTimeout(() => {
        reject(new Error(`Timed out waiting for CDP event ${method}`));
      }, timeoutMs);
      const wrapper = (params) => {
        clearTimeout(timer);
        const list = this.listeners.get(key) ?? [];
        const idx = list.indexOf(wrapper);
        if (idx >= 0) list.splice(idx, 1);
        resolve(params);
      };
      this.on(method, wrapper, sessionId);
    });
  }
}

async function launchHeadlessChrome() {
  const userDataDir = await mkdtemp(join(tmpdir(), "scs-qa-chrome-"));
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
    const timer = setTimeout(
      () => reject(new Error("Chrome DevTools WebSocket did not start in time")),
      15000,
    );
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
      reject(new Error(`Chrome exited early with code ${code}: ${stderr}`));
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
      await Promise.race([
        cdp.send("Browser.close").catch(() => {}),
        new Promise((r) => setTimeout(r, 1500)),
      ]);
      try {
        ws.close();
      } catch {}
      proc.stderr?.destroy();
      if (proc.exitCode === null && proc.signalCode === null) {
        proc.kill();
        await Promise.race([
          new Promise((resolve) => proc.once("exit", resolve)),
          new Promise((r) => setTimeout(r, 1500)),
        ]);
      }
      proc.unref();
      await rm(userDataDir, { recursive: true, force: true }).catch(() => {});
    },
  };
}

// Note: `playwright` npm package is intentionally not installed (package installation
// requires explicit owner confirmation). This suite uses native Node 24 WebSocket CDP
// against installed headless Google Chrome + a local Miniflare HTTP server.
test("Headless Chrome CDP walkthrough: phone (390x844) & desktop (1280x800), light & dark mode, zero console/page errors & zero horizontal overflow", async (t) => {
  if (!existsSync(CHROME_PATH)) {
    t.skip(`Chrome executable not found at ${CHROME_PATH}`);
    return;
  }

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
    assets: {
      directory: "dist/client",
      routerConfig: { has_user_worker: true },
    },
    bindings: { SITE_ADMIN_EMAIL: OWNER_EMAIL },
  });

  let browser;
  try {
    const db = await mf.getD1Database("DB");
    await migrate(db);
    // The site has no built-in courses: seed the catalogue the way an approved course is stored.
    await seedFixtureCourses(db, { cOpen: false });

    // Seed courses, active faculty, enrolled student application, and portal sessions.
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

    const facId = "11111111-1111-4111-8111-111111111111";
    const facAccId = "22222222-2222-4222-8222-222222222222";
    const facEmail = "meera.browser@example.invalid";
    await db
      .prepare(
        "INSERT INTO faculty_profiles(id,email,name,department,designation,qualification,bio,active,created_at) VALUES(?,?,?,?,?,?,?,1,?)",
      )
      .bind(
        facId,
        facEmail,
        "Meera Kulkarni",
        "CSE",
        "Associate Professor",
        "Ph.D.",
        "Distributed systems instructor.",
        new Date().toISOString(),
      )
      .run();
    await db
      .prepare(
        "INSERT INTO faculty_accounts(id,username,email,first_name,last_name,verified_at,created_at) VALUES(?,?,?,?,?,?,?)",
      )
      .bind(
        facAccId,
        "meera.browser",
        facEmail,
        "Meera",
        "Kulkarni",
        Date.now(),
        Date.now(),
      )
      .run();
    await db
      .prepare(
        "INSERT INTO faculty_assignments(slug,batch,faculty_id,earned,paid) VALUES(?,?,?,?,?)",
      )
      .bind("dbms", "dds-2612-01", facId, 4000, 1000)
      .run();

    const studentHeaders = {
      "oai-authenticated-user-id": "browser-stu-1",
      "oai-authenticated-user-email": "browser.student@example.invalid",
    };
    const adminHeaders = {
      "oai-authenticated-user-id": "browser-owner",
      "oai-authenticated-user-email": OWNER_EMAIL,
    };

    const { cookie: stuCookie } = await activatePortal(mf, studentHeaders, "/student");
    const { cookie: admCookie } = await activatePortal(mf, adminHeaders, "/admin");
    const rawFacToken = randomBytes(32).toString("hex");
    await db
      .prepare(
        "INSERT INTO faculty_auth_sessions(key,account_id,expires_at) VALUES(?,?,?)",
      )
      .bind(sha256Hex(rawFacToken), facAccId, Date.now() + 3600_000)
      .run();
    const facCookie = `__Host-scs-faculty=${rawFacToken}`;

    await db
      .prepare(
        `INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,review_state,payment_state,class_access,student_user_id)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .bind(
        "SCS-BBBBBBBBBBBBBBBBBBBB",
        "hash",
        "dbms",
        "dds-2612-01",
        "Browser Student",
        "browser.student@example.invalid",
        "GL Bajaj",
        new Date().toISOString(),
        0,
        "accepted",
        "waived",
        1,
        studentHeaders["oai-authenticated-user-id"],
      )
      .run();

    const baseUrl = (await mf.ready).href.replace(/\/$/, "");
    browser = await launchHeadlessChrome();
    const { cdp } = browser;

    const { targetId } = await cdp.send("Target.createTarget", {
      url: "about:blank",
    });
    const { sessionId } = await cdp.send("Target.attachToTarget", {
      targetId,
      flatten: true,
    });

    await cdp.send("Page.enable", {}, sessionId);
    await cdp.send("Runtime.enable", {}, sessionId);
    await cdp.send("Log.enable", {}, sessionId);
    await cdp.send("Network.enable", {}, sessionId);

    const consoleErrors = [];
    const externalNetworkFailures = new Set();
    const pageErrors = [];
    const serverErrors = [];

    cdp.on(
      "Runtime.exceptionThrown",
      (params) => {
        pageErrors.push(
          params.exceptionDetails?.exception?.description ||
            params.exceptionDetails?.text ||
            "Unknown Runtime exception",
        );
      },
      sessionId,
    );
    cdp.on(
      "Runtime.consoleAPICalled",
      (params) => {
        if (params.type === "error") {
          consoleErrors.push(
            params.args.map((a) => a.value ?? a.description ?? "").join(" "),
          );
        }
      },
      sessionId,
    );
    cdp.on(
      "Log.entryAdded",
      (params) => {
        if (params.entry?.level === "error") {
          // A third-party asset (Google Fonts, CDN) that the machine running the test cannot reach fails with a
          // network-level error (e.g. ERR_TUNNEL_CONNECTION_FAILED in a sandbox or CI with an egress proxy).
          // That is the test environment, not the site, so it is reported but not counted. A failure of a
          // resource served by the site itself (same origin) or any script error still fails the test.
          const entry = params.entry;
          const external =
            entry.source === "network" &&
            /net::ERR_/.test(entry.text || "") &&
            entry.url &&
            new URL(entry.url).origin !== new URL(baseUrl).origin;
          if (external) externalNetworkFailures.add(new URL(entry.url).host);
          else consoleErrors.push(entry.text || "Browser log error");
        }
      },
      sessionId,
    );
    cdp.on(
      "Network.responseReceived",
      (params) => {
        const status = params.response?.status ?? 0;
        const url = params.response?.url ?? "";
        if (status >= 500 || (status >= 400 && url.includes("/_next/static/"))) {
          serverErrors.push(`${status} ${url}`);
        }
      },
      sessionId,
    );

    const evalPage = async (expression) => {
      const res = await cdp.send(
        "Runtime.evaluate",
        { expression, returnByValue: true, awaitPromise: true },
        sessionId,
      );
      if (res.exceptionDetails) {
        throw new Error(
          res.exceptionDetails.exception?.description || "Eval failed",
        );
      }
      return res.result?.value;
    };

    const navigate = async (path, theme, headers = {}) => {
      await cdp.send("Network.setExtraHTTPHeaders", { headers }, sessionId);
      const loaded = cdp.once("Page.loadEventFired", sessionId);
      await cdp.send("Page.navigate", { url: `${baseUrl}${path}` }, sessionId);
      await loaded;
      // Apply theme via localStorage + data-theme and wait for layout settle.
      await evalPage(`(() => {
        localStorage.setItem('scs-theme', ${JSON.stringify(theme)});
        if (${JSON.stringify(theme)} === 'dark') {
          document.documentElement.dataset.theme = 'dark';
        } else {
          document.documentElement.dataset.theme = 'light';
        }
        return document.fonts ? document.fonts.ready.then(() => true) : true;
      })()`);
      await new Promise((r) => setTimeout(r, 120));
    };

    const viewports = [
      { name: "phone", width: 390, height: 844, mobile: true },
      { name: "desktop", width: 1280, height: 800, mobile: false },
    ];
    const themes = ["light", "dark"];

    const routes = [
      {
        path: "/",
        headers: {},
        selector: 'nav[aria-label="Main"]',
      },
      {
        path: "/courses",
        headers: {},
        selector: 'nav[aria-label="Main"]',
      },
      {
        path: "/courses/dbms",
        headers: {},
        selector: 'a[href*="/apply?course=dbms"]',
      },
      {
        path: "/apply?course=dbms",
        headers: { ...studentHeaders, cookie: stuCookie },
        selector: 'form[action="/forms/apply"]',
      },
      {
        path: "/student",
        headers: { ...studentHeaders, cookie: stuCookie },
        selector: 'nav[aria-label="Student sections"]',
      },
      {
        path: "/student?view=courses&course=SCS-BBBBBBBBBBBBBBBBBBBB",
        headers: { ...studentHeaders, cookie: stuCookie },
        selector: '[aria-label="Course journey timeline"]',
      },
      {
        path: "/faculty",
        headers: { cookie: facCookie },
        selector: 'nav[aria-label="Faculty sections"]',
      },
      {
        path: "/faculty?view=proposals",
        headers: { cookie: facCookie },
        selector: 'form[action="/forms/faculty/proposal"]',
      },
      {
        path: "/admin",
        headers: { ...adminHeaders, cookie: admCookie },
        selector: 'nav[aria-label="Admin sections"]',
      },
      {
        path: "/admin/batches?course=dbms",
        headers: { ...adminHeaders, cookie: admCookie },
        selector: "#launch-wizard",
      },
      {
        path: "/admin?section=courses&view=catalogue&course=dbms",
        headers: { ...adminHeaders, cookie: admCookie },
        selector: "#catalogue-controls",
      },
      {
        // Faculty directory cards are a client component (hydration is checked by the zero-error assertion below).
        path: "/admin?section=faculty&view=directory",
        headers: { ...adminHeaders, cookie: admCookie },
        selector: "#faculty-list .admin-faculty-card",
      },
      {
        path: "/admin?section=finance",
        headers: { ...adminHeaders, cookie: admCookie },
        selector: "#finance-workspace",
      },
    ];

    let checksCount = 0;
    const overflowFindings = [];
    for (const vp of viewports) {
      await cdp.send(
        "Emulation.setDeviceMetricsOverride",
        {
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: 1,
          mobile: vp.mobile,
        },
        sessionId,
      );

      for (const theme of themes) {
        for (const route of routes) {
          await navigate(route.path, theme, route.headers);
          const metrics = await evalPage(`(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
            innerWidth: window.innerWidth,
            stylesheets: document.styleSheets.length,
            overflowEls: Array.from(document.querySelectorAll('*'))
              .filter((el) => el.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
              .slice(-10)
              .map((el) => el.tagName + '.' + String(el.className || '').trim().replace(/\\s+/g, '.') + ':' + Math.round(el.getBoundingClientRect().right)),
            theme: document.documentElement.dataset.theme || '',
            hasMainNav: Boolean(document.querySelector('nav[aria-label="Main"]')),
            hasTarget: Boolean(document.querySelector(${JSON.stringify(route.selector)})),
            invalidPatterns: Array.from(document.querySelectorAll('input[pattern]'))
              .flatMap((el) => {
                const p = el.getAttribute('pattern') || '';
                try {
                  new RegExp('^(?:' + p + ')$', 'v');
                  return [];
                } catch (err) {
                  return [
                    (el.getAttribute('name') || 'input') + ': ' + p + ' -> ' + String(err),
                  ];
                }
              }),
            bodyText: document.body ? document.body.innerText.slice(0, 1000) : '',
            path: location.pathname + location.search
          }))()`);

          assert.equal(
            metrics.hasMainNav,
            true,
            `${vp.name}/${theme} ${route.path} missing Main nav`,
          );
          assert.equal(
            metrics.hasTarget,
            true,
            `${vp.name}/${theme} ${route.path} missing selector ${route.selector} (at ${metrics.path})`,
          );
          assert.equal(
            metrics.theme,
            theme,
            `${vp.name}/${theme} ${route.path} theme mismatch`,
          );
          assert.ok(
            !metrics.bodyText.includes("Something went wrong"),
            `${vp.name}/${theme} ${route.path} hit error boundary`,
          );
          assert.ok(
            !metrics.bodyText.includes("We could not find that page"),
            `${vp.name}/${theme} ${route.path} rendered 404`,
          );
          assert.deepEqual(
            metrics.invalidPatterns,
            [],
            `${vp.name}/${theme} ${route.path} invalid <input pattern> for /v mode`,
          );
          if (metrics.scrollWidth > metrics.clientWidth) {
            overflowFindings.push(
              `${vp.name}/${theme} ${route.path}: scrollWidth=${metrics.scrollWidth} > clientWidth=${metrics.clientWidth} els=${JSON.stringify(metrics.overflowEls)}`,
            );
          }
          checksCount++;
        }
      }
    }
    assert.deepEqual(
      overflowFindings,
      [],
      `Horizontal overflow detected:\n${overflowFindings.join("\n")}`,
    );

    // Real interactive browser actions at desktop:
    // 1. Toggle theme via .theme-toggle button on /
    await cdp.send(
      "Emulation.setDeviceMetricsOverride",
      { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
      sessionId,
    );
    await navigate("/", "light", {});
    // Wait for React to hydrate the button; clicking before hydration does nothing (slow sandbox race).
    await evalPage(`new Promise((resolve) => {
      const started = Date.now();
      const tick = () => {
        const b = document.querySelector('.theme-toggle');
        if ((b && Object.keys(b).some((k) => k.startsWith('__reactProps'))) || Date.now() - started > 15000) resolve(true);
        else setTimeout(tick, 100);
      };
      tick();
    })`);
    const afterToggle = await evalPage(`(() => {
      const btn = document.querySelector('.theme-toggle');
      if (!btn) return null;
      btn.click();
      return {
        datasetTheme: document.documentElement.dataset.theme,
        storedTheme: localStorage.getItem('scs-theme')
      };
    })()`);
    assert.deepEqual(afterToggle, {
      datasetTheme: "dark",
      storedTheme: "dark",
    });

    // 2. Real navigation link click from / to /courses
    const navDone = cdp.once("Page.loadEventFired", sessionId);
    await evalPage(`document.querySelector('a[href="/courses"]')?.click()`);
    await navDone;
    assert.equal(await evalPage(`location.pathname`), "/courses");

    // 3. Real form input interaction on /apply?course=dbms
    await navigate("/apply?course=dbms", "light", {
      ...studentHeaders,
      cookie: stuCookie,
    });
    const formState = await evalPage(`(() => {
      const form = document.querySelector('form[action="/forms/apply"]');
      const nameInput = form?.querySelector('input[name="name"]');
      if (!form || !nameInput) return null;
      nameInput.value = 'CDP Interactive Student';
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
      return {
        hasSubmit: Boolean(form.querySelector('button[type="submit"], button:not([type])')),
        nameValue: nameInput.value
      };
    })()`);
    assert.deepEqual(formState, {
      hasSubmit: true,
      nameValue: "CDP Interactive Student",
    });

    assert.deepEqual(
      pageErrors,
      [],
      `Uncaught browser page errors: ${pageErrors.join("; ")}`,
    );
    assert.deepEqual(
      consoleErrors,
      [],
      `Browser console errors: ${consoleErrors.join("; ")}`,
    );
    assert.deepEqual(
      serverErrors,
      [],
      `Server 5xx errors during browser walkthrough: ${serverErrors.join("; ")}`,
    );

    if (externalNetworkFailures.size)
      console.log(`Ignored unreachable third-party hosts (test environment): ${[...externalNetworkFailures].join(", ")}`);
    console.log(
      `PASS: Headless Chrome CDP walkthrough (${checksCount} viewport/theme/route checks across public, student, faculty, admin; 0 console/page/5xx errors; 0 horizontal overflow; playwright not installed, covered via Node 24 WebSocket CDP).`,
    );
  } finally {
    if (browser) await browser.close();
    await mf.dispose();
  }
});
