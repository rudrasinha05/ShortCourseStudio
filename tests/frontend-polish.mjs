import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { Miniflare } from "miniflare";
import { scopedFetch } from "./helpers/scoped-fetch.mjs";

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

test("globals.css preserves existing rules, appends polish block, and enforces dark-mode, table-scroll, and reduced-motion invariants", () => {
  const css = readFileSync("app/globals.css", "utf8");
  assert.match(css, /\/\* === ROUND 2 FRONTEND-POLISH === \*\//);

  // Header tagline preserved on phones and homepage intro keyframes intact
  assert.match(css, /\.nav-with-search \.brand small,\s*\.brand small\s*\{\s*display:\s*block/);
  for (const kf of ["hi-logo", "hi-top", "hi-bottom", "hi-right", "hi-drop"]) {
    assert.match(css, new RegExp(`@keyframes ${kf}\\b`));
  }

  // Table wrappers scroll horizontally inside their own container
  assert.match(css, /\.student-table-wrap,\s*\.tablewrap\s*\{[^}]*overflow-x:\s*auto/);
  assert.match(css, /\.student-table-wrap,\s*\.tablewrap\s*\{[^}]*max-width:\s*100%/);

  // Student featured-course slide: picture on the left, 3-line justified description with a More button
  assert.match(css, /\.portal-slide-art\s*\{/);
  assert.match(css, /\.portal-blurb p\{[^}]*text-align:justify[^}]*-webkit-line-clamp:3/);
  assert.match(css, /\.portal-blurb p\.open\{[^}]*overflow:visible/);

  // One shape for every course card: fixed height, picture on the left, justified 3-line overview with More
  const cardCss = readFileSync(new URL("../app/course-card-design.css", import.meta.url), "utf8");
  assert.match(cardCss, /\.clamp-text\{[^}]*-webkit-line-clamp:var\(--clamp-lines,3\)[^}]*text-align:justify/);
  assert.match(cardCss, /height:var\(--scs-card-h,376px\)/);
  assert.match(cardCss, /flex-direction:row/);
  // Dark mode contrast fixes for secondary buttons, portal shells, subject posters, and login fields
  const polishSection = css.split("/* === ROUND 2 FRONTEND-POLISH === */")[1] ?? "";
  assert.match(polishSection, /html\[data-theme=dark\]\s+\.secondary\s*\{/);
  assert.match(polishSection, /html\[data-theme=dark\]\s+\.admin-shell\s*\{[^}]*--admin-ink:\s*var\(--ink\)/);
  assert.match(polishSection, /html\[data-theme=dark\]\s+\.admin-tabs\s+a\[aria-current=page\]\s*\{/);
  assert.match(polishSection, /html\[data-theme=dark\]\s+\.portal-slideshow\s*\{/);
  assert.match(polishSection, /html\[data-theme=dark\]\s+\.upcoming-banner\.subject-poster\s+\.primary\s*\{/);
  assert.match(polishSection, /html\[data-theme=dark\]\s+\.admin-credentials\s+label>span\s*\{/);
  assert.match(polishSection, /html\[data-theme=dark\]\s+\.google-auth-button\s*\{/);

  // Reduced motion disables animations and hover transitions including crest shine and cards
  assert.match(polishSection, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(polishSection, /\.crest3d:not\(\.custom\)::after/);
  assert.match(polishSection, /\.home-track:hover/);
});

test("every <img> and <table> in app/ satisfies dimension, lazy-loading, wrapper, and markup invariants", () => {
  const tsxFiles = walk("app").filter((f) => f.endsWith(".tsx"));
  for (const file of tsxFiles) {
    const src = readFileSync(file, "utf8");
    const imgs = [...src.matchAll(/<img\b[^>]*>/g)];
    for (const [tag] of imgs) {
      assert.match(tag, /\bwidth=/, `${file} <img> missing width: ${tag}`);
      assert.match(tag, /\bheight=/, `${file} <img> missing height: ${tag}`);
    }
    if (src.includes("<table")) {
      assert.match(src, /className="[^"]*(?:student-table-wrap|tablewrap)[^"]*"/, `${file} has <table> without scroll wrapper`);
    }
  }

  // Below-fold images use loading="lazy"
  assert.match(readFileSync("app/page.tsx", "utf8"), /<img[^>]*p\.logo[^>]*loading="lazy"/);
  assert.match(readFileSync("app/home-sections.tsx", "utf8"), /<img[^>]*sample-certificate\.webp[^>]*loading="lazy"/);
  assert.match(readFileSync("app/admin/page.tsx", "utf8"), /<img[^>]*data\.photo[^>]*loading="lazy"/);

  // Critical markup invariants
  const ui = readFileSync("app/ui.tsx", "utf8");
  assert.match(ui, /<nav aria-label="Main">/);
  assert.match(ui, /Independently organised · Private review draft/);

  const errPage = readFileSync("app/error.tsx", "utf8");
  assert.match(errPage, /<nav aria-label="Main">/);
  assert.match(errPage, /<MenuToggle\/>/);
});

test("rendered pages pass SSR image-dimension, table-wrapper, and error-free invariants", async () => {
  const root = "dist/server";
  const modules = [
    "index.js",
    ...(await readdir(root, { recursive: true })).filter((x) => /\.m?js$/.test(x) && x !== "index.js"),
  ].map((x) => ({ type: "ESModule", path: `${root}/${x.replaceAll("\\", "/")}` }));

  const mf = new Miniflare({
    modulesRoot: root,
    modules,
    compatibilityDate: "2026-05-15",
    compatibilityFlags: ["nodejs_compat"],
    d1Databases: ["DB"],
    r2Buckets: ["BUCKET"],
    bindings: { SITE_ADMIN_EMAIL: "admin@example.invalid" },
  });

  try {
    const db = await mf.getD1Database("DB");
    for (const f of (await readdir("drizzle")).filter((x) => x.endsWith(".sql")).sort()) {
      for (const s of (await readFile(`drizzle/${f}`, "utf8")).split("--> statement-breakpoint")) {
        if (s.trim()) await db.prepare(s.trim()).run();
      }
    }

    const admin = { "oai-authenticated-user-id": "admin-id", "oai-authenticated-user-email": "admin@example.invalid" };
    const student = { "oai-authenticated-user-id": "student-a", "oai-authenticated-user-email": "student@example.invalid" };

    const publicRoutes = [
      "/",
      "/about",
      "/courses",
      "/courses/python-for-data-analytics",
      "/faculty-courses/data-analytics-anant-verma",
      "/apply",
      "/application-status",
      "/certificate",
      "/login",
      "/faculty/login",
      "/admin/login",
      "/faq",
      "/help",
      "/contact",
      "/guidelines/students",
      "/terms",
      "/privacy",
      "/fee-policy",
    ];

    for (const path of publicRoutes) {
      const res = await scopedFetch(mf, `https://site.test${path}`);
      assert.equal(res.status, 200, `${path} returned ${res.status}`);
      const html = await res.text();
      assert.doesNotMatch(html, /Something went wrong/, `${path} hit error boundary`);
      assert.match(html, /<nav aria-label="Main">/, `${path} missing Main nav`);
      assert.match(html, /class="brand"[^>]*>.*?<small>/s, `${path} missing header tagline`);
      for (const [img] of html.matchAll(/<img\b[^>]*>/g)) {
        assert.match(img, /\bwidth="/, `${path} SSR <img> missing width: ${img}`);
        assert.match(img, /\bheight="/, `${path} SSR <img> missing height: ${img}`);
      }
    }

    const homeHtml = await (await scopedFetch(mf, "https://site.test/")).text();
    assert.match(homeHtml, /gl-bajaj-emblem\.png[^>]*loading="lazy"/);
    assert.match(homeHtml, /sample-certificate\.webp[^>]*loading="lazy"/);

    // Portal routes with tables & layouts
    for (const [path, headers] of [
      ["/student", student],
      ["/admin", admin],
      ["/admin?section=courses&view=catalogue", admin],
      ["/admin?section=finance", admin],
    ]) {
      const res = await scopedFetch(mf, `https://site.test${path}`, { headers });
      assert.equal(res.status, 200, `${path} returned ${res.status}`);
      const html = await res.text();
      assert.doesNotMatch(html, /Something went wrong/, `${path} hit error boundary`);
      const tableCount = (html.match(/<table\b/g) ?? []).length;
      if (tableCount > 0) {
        assert.match(html, /student-table-wrap|tablewrap/, `${path} rendered <table> without scroll wrapper`);
      }
    }

    // Not found page renders cleanly
    const notFoundRes = await scopedFetch(mf, "https://site.test/non-existent-route-check");
    assert.equal(notFoundRes.status, 404);
    const notFoundHtml = await notFoundRes.text();
    assert.match(notFoundHtml, /We could not find that page/);
  } finally {
    await mf.dispose();
  }
});
