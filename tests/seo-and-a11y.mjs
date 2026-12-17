import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { Miniflare } from "miniflare";
import { scopedFetch } from "./helpers/scoped-fetch.mjs";

function stripTags(html) {
  return html
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;|&#160;/g, " ")
    .trim();
}

function assertPageAccessibility(path, html) {
  assert.doesNotMatch(html, /Something went wrong/, `${path} hit error boundary`);
  assert.match(html, /<nav aria-label="Main">/, `${path} missing Main nav`);
  assert.match(html, /<main id="main">/, `${path} missing main landmark`);
  assert.match(html, /href="#main" class="skip"/, `${path} missing skip link`);

  // Exactly one <h1> per rendered page
  const h1Matches = html.match(/<h1\b/gi) ?? [];
  assert.equal(h1Matches.length, 1, `${path} expected 1 <h1>, found ${h1Matches.length}`);

  // No duplicate HTML id attributes
  const seenIds = new Map();
  for (const m of html.matchAll(/\bid="([^"]+)"/g)) {
    const id = m[1];
    seenIds.set(id, (seenIds.get(id) ?? 0) + 1);
  }
  const duplicates = [...seenIds.entries()].filter(([, count]) => count > 1);
  assert.deepEqual(duplicates, [], `${path} has duplicate HTML ids: ${JSON.stringify(duplicates)}`);

  // Every <img> has alt (decorative alt="" must be aria-hidden="true" or inside aria-hidden="true")
  for (const [imgTag] of html.matchAll(/<img\b[^>]*>/gi)) {
    assert.match(imgTag, /\balt="/i, `${path} <img> missing alt attribute: ${imgTag}`);
    const altMatch = /\balt="([^"]*)"/i.exec(imgTag);
    if (altMatch && altMatch[1] === "") {
      const idx = html.indexOf(imgTag);
      const contextBefore = html.slice(Math.max(0, idx - 400), idx);
      const hiddenSelf = /\baria-hidden="true"/i.test(imgTag);
      const hiddenAncestor = /aria-hidden="true"[^>]*>(?:(?!(?:<\/div>|<\/span>|<\/a>)).)*$/i.test(
        contextBefore
      );
      assert.ok(
        hiddenSelf || hiddenAncestor,
        `${path} decorative <img alt=""> missing aria-hidden="true": ${imgTag}`
      );
    }
  }

  // Every form field (<input>, <select>, <textarea>) has <label>, htmlFor, or aria-label/aria-labelledby
  const labelForIds = new Set([...html.matchAll(/<label\b[^>]*\bfor="([^"]+)"/gi)].map((m) => m[1]));
  const withoutLabelWrappers = html.replace(/<label\b[^>]*>[\s\S]*?<\/label>/gi, " ");
  for (const m of withoutLabelWrappers.matchAll(/<(input|select|textarea)\b([^>]*)>/gi)) {
    const tag = m[1].toLowerCase();
    const attrs = m[2];
    if (tag === "input" && /\btype="(?:hidden|submit|button|reset)"/i.test(attrs)) continue;
    const hasAria = /\b(?:aria-label|aria-labelledby)="[^"]+"/i.test(attrs);
    const idMatch = /\bid="([^"]+)"/i.exec(attrs);
    const hasFor = Boolean(idMatch && labelForIds.has(idMatch[1]));
    assert.ok(hasAria || hasFor, `${path} unlabeled <${tag}>: <${tag}${attrs}>`);
  }

  // Every <button> has either visible text or aria-label/aria-labelledby
  for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)) {
    const attrs = m[1];
    const text = stripTags(m[2]);
    const hasAria = /\b(?:aria-label|aria-labelledby)="[^"]+"/i.test(attrs);
    assert.ok(text.length > 0 || hasAria, `${path} icon-only button missing aria-label: ${m[0]}`);
  }

  // Any <table> sits inside a scrollable wrapper
  if (/<table\b/i.test(html)) {
    assert.match(html, /student-table-wrap|tablewrap/, `${path} <table> missing scroll wrapper`);
  }
}

test("CSS, footer/nav invariants, private route noindex, and legal copy checks", () => {
  const css = readFileSync("app/globals.css", "utf8");
  assert.match(css, /\/\* === ROUND 2 FRONTEND-POLISH === \*\//);
  assert.match(css, /\/\* === ROUND 2 SEO-AND-A11Y === \*\//);
  const seoSection = css.split("/* === ROUND 2 SEO-AND-A11Y === */")[1] ?? "";
  assert.match(seoSection, /:focus-visible/);
  assert.match(seoSection, /html\[data-theme=dark\][^\n]*focus-visible/);
  assert.match(seoSection, /overflow-x:\s*clip/);
  assert.match(seoSection, /\.formpanel\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(seoSection, /\.portal-fields,\s*\.apply-batch-facts/);

  const ui = readFileSync("app/ui.tsx", "utf8");
  assert.match(ui, /<nav aria-label="Main">/);
  assert.match(ui, /Independently organised · Private review draft/);

  // Every private/auth/portal/status/cert page declares robots noindex
  const privatePages = [
    "app/apply/page.tsx",
    "app/apply/billing/page.tsx",
    "app/apply/payment/page.tsx",
    "app/application-status/page.tsx",
    "app/certificate/page.tsx",
    "app/login/page.tsx",
    "app/profile/page.tsx",
    "app/profile/complete/page.tsx",
    "app/profile/verify/page.tsx",
    "app/student/page.tsx",
    "app/student/assessment/page.tsx",
    "app/student/notifications/page.tsx",
    "app/wishlist/page.tsx",
    "app/faculty/page.tsx",
    "app/faculty/login/page.tsx",
    "app/staff/page.tsx",
    "app/admin/page.tsx",
    "app/admin/login/page.tsx",
    "app/admin/security/page.tsx",
    "app/admin/college-ids/page.tsx",
    "app/admin/students/delete/page.tsx",
    "app/admin/students/delete/bulk/page.tsx",
  ];
  for (const file of privatePages) {
    const src = readFileSync(file, "utf8");
    assert.match(src, /robots\s*:\s*\{[^}]*index\s*:\s*false[^}]*follow\s*:\s*false|NOINDEX_ROBOTS/, `${file} missing robots noindex`);
  }

  // Legal and informational pages contain no placeholder/lorem/draft wording
  const infoPages = [
    "app/terms/page.tsx",
    "app/privacy/page.tsx",
    "app/fee-policy/page.tsx",
    "app/faq/page.tsx",
    "app/contact/page.tsx",
    "app/about/page.tsx",
    "app/help/page.tsx",
    "app/guidelines/students/page.tsx",
    "lib/programme.ts",
  ];
  for (const file of infoPages) {
    const src = readFileSync(file, "utf8");
    assert.doesNotMatch(src, /\b(?:lorem ipsum|tbd|todo|fixme|coming soon|proposed)\b/i, `${file} has draft/placeholder text`);
  }
});

test("SSR SEO metadata, sitemap.xml, robots.txt, noindex, and accessibility across rendered routes", async () => {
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
    bindings: { SITE_ADMIN_EMAIL: "admin@example.invalid", SITE_URL: "https://site.test" },
  });

  try {
    const db = await mf.getD1Database("DB");
    for (const f of (await readdir("drizzle")).filter((x) => x.endsWith(".sql")).sort()) {
      for (const s of (await readFile(`drizzle/${f}`, "utf8")).split("--> statement-breakpoint")) {
        if (s.trim()) await db.prepare(s.trim()).run();
      }
    }

    const origin = "https://site.test";
    const admin = { "oai-authenticated-user-id": "admin-id", "oai-authenticated-user-email": "admin@example.invalid" };
    const studentUuid = "11111111-1111-4111-8111-111111111111";
    const studentUserId = `student:${studentUuid}`;
    const student = { "oai-authenticated-user-id": studentUserId, "oai-authenticated-user-email": "student@example.invalid" };

    // Seed a student account + onboarding + unpaid application + billing address so /profile*, /student*, /apply/billing, /apply/payment all render 200
    await db
      .prepare("INSERT INTO student_accounts (id, username, email, full_name, password, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(studentUuid, "studenta", "student@example.invalid", "Student Tester", "hashed-placeholder", Date.now())
      .run();
    await db
      .prepare(
        "INSERT INTO student_onboarding (student_id, phone, college_type, college_name, programme, academic_year, privacy_version, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      )
      .bind(studentUuid, "+919876543210", "other", "Test Institute", "B.Tech CSE", "2", "2026-12-02", "2026-12-01T00:00:00.000Z")
      .run();

    const appId = "SCS-SEO00000000000000001";
    const rawToken = "cd".repeat(32);
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");
    await db
      .prepare(
        "INSERT INTO applications (id, token_hash, slug, batch, name, email, college, created_at, amount, payment_state, review_state, class_access, student_user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      )
      .bind(
        appId,
        tokenHash,
        "python-for-data-analytics",
        "batch-1",
        "Student Tester",
        "student@example.invalid",
        "Test Institute",
        "2026-12-01T00:00:00.000Z",
        250000,
        "unpaid",
        "submitted",
        0,
        studentUserId
      )
      .run();
    await db
      .prepare(
        "INSERT INTO application_billing (application_id, name, address_line, address_extra, city, state, pin, privacy_version, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
      )
      .bind(appId, "Student Tester", "12 Campus Road", "", "Greater Noida", "Uttar Pradesh", "201306", "2026-12-02", "2026-12-01T00:00:00.000Z")
      .run();

    // Seed an active faculty profile so /faculty teaching/proposals/income/profile views render 200
    await db
      .prepare("INSERT INTO faculty_profiles (id, name, email, department, designation, bio, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind("fac-1", "Dr. Faculty Tester", "faculty@example.invalid", "CSE (AI)", "Associate Professor", "Teaches AI.", 1, "2026-12-01T00:00:00.000Z")
      .run();

    // Mark one course as draft to verify sitemap excludes unpublished courses
    await db
      .prepare("INSERT INTO course_catalogue (slug, visibility) VALUES (?, 'draft') ON CONFLICT(slug) DO UPDATE SET visibility='draft'")
      .bind("deep-learning-for-data-analytics")
      .run();

    // 1. Public pages: metadata, OG, canonical, no noindex, full a11y
    const publicRoutes = [
      "/",
      "/about",
      "/courses",
      "/courses/python-for-data-analytics",
      "/courses/c-by-horesh-sir",
      "/faculty-courses/data-analytics-anant-verma",
      "/faq",
      "/help",
      "/contact",
      "/guidelines/students",
      "/terms",
      "/privacy",
      "/fee-policy",
    ];

    for (const path of publicRoutes) {
      const res = await scopedFetch(mf, `${origin}${path}`);
      assert.equal(res.status, 200, `${path} returned ${res.status}`);
      const html = await res.text();

      assert.match(html, /<title>[^<]+<\/title>/, `${path} missing <title>`);
      assert.match(html, /<meta name="description" content="[^"]+"/i, `${path} missing description`);
      assert.match(html, /<meta property="og:title" content="[^"]+"/i, `${path} missing og:title`);
      assert.match(html, /<meta property="og:description" content="[^"]+"/i, `${path} missing og:description`);
      assert.match(html, /<meta property="og:type" content="website"/i, `${path} missing og:type`);
      assert.match(html, /<meta property="og:image" content="[^"]*og-image\.png"/i, `${path} missing og:image`);
      assert.match(html, /<meta name="twitter:card" content="summary_large_image"/i, `${path} missing twitter card`);
      if (path === "/") {
        const ld = /<script type="application\/ld\+json">([^<]+)<\/script>/.exec(html);
        assert.ok(ld, "home missing JSON-LD");
        const graph = JSON.parse(ld[1])["@graph"].map((x) => x["@type"]);
        assert.deepEqual(graph, ["EducationalOrganization", "WebSite"]);
      }
      const expectedCanonical = path === "/" ? origin : `${origin}${path}`;
      assert.match(
        html,
        new RegExp(`<link rel="canonical" href="${expectedCanonical.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/?"`, "i"),
        `${path} missing canonical ${expectedCanonical}`
      );
      assert.match(
        html,
        new RegExp(`<meta property="og:url" content="${expectedCanonical.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/?"`, "i"),
        `${path} missing og:url ${expectedCanonical}`
      );
      assert.doesNotMatch(html, /<meta name="robots" content="[^"]*noindex/i, `${path} should not be noindex`);

      assertPageAccessibility(path, html);
    }

    // 2. Private / auth / portal / status / cert pages: robots noindex + full a11y
    const appCookie = { cookie: `scs_application=${appId}.${rawToken}` };
    const faculty = { "oai-authenticated-user-id": "fac-user", "oai-authenticated-user-email": "faculty@example.invalid" };
    const privateChecks = [
      ["/apply", {}],
      ["/apply", student],
      ["/apply?course=dbms", student],
      [`/apply/billing?ref=${appId}`, { ...student, ...appCookie }],
      [`/apply/payment?ref=${appId}`, { ...student, ...appCookie }],
      ["/application-status", {}],
      ["/certificate", {}],
      ["/login", {}],
      ["/profile", student],
      ["/profile/complete", student],
      ["/profile/verify", student],
      ["/student", student],
      ["/student?view=courses", student],
      ["/student?view=applications", student],
      ["/student?view=explore", student],
      ["/student?view=wishlist", student],
      ["/student?view=support", student],
      ["/student/notifications", student],
      ["/faculty/login", {}],
      ["/faculty", faculty],
      ["/faculty?view=teaching", faculty],
      ["/faculty?view=proposals", faculty],
      ["/faculty?view=income", faculty],
      ["/faculty?view=profile", faculty],
      ["/staff", student],
      ["/admin/login", {}],
      ["/admin", admin],
      ["/admin?section=courses&view=admissions", admin],
      ["/admin?section=courses&view=batch", admin],
      ["/admin?section=courses&view=syllabus", admin],
      ["/admin?section=courses&view=catalogue", admin],
      ["/admin?section=classes&view=schedule", admin],
      ["/admin?section=classes&view=resources", admin],
      ["/admin?section=students&view=roster", admin],
      ["/admin?section=students&view=applications", admin],
      ["/admin?section=finance", admin],
      ["/admin?section=reports&view=audit", admin],
      ["/admin/college-ids", admin],
      ["/admin/security", admin],
    ];

    for (const [path, headers] of privateChecks) {
      const res = await scopedFetch(mf, `${origin}${path}`, { headers });
      assert.equal(res.status, 200, `${path} returned ${res.status}`);
      const html = await res.text();
      assert.match(
        html,
        /<meta name="robots" content="[^"]*noindex[^"]*nofollow/i,
        `${path} missing robots noindex, nofollow`
      );
      assertPageAccessibility(path, html);
    }

    // /wishlist redirects cleanly without hitting error boundary
    const wishlistRes = await scopedFetch(mf, `${origin}/wishlist`, { redirect: "manual" });
    assert.ok([302, 303, 307, 308].includes(wishlistRes.status), `/wishlist returned ${wishlistRes.status}`);

    // Draft course renders 404 with noindex
    const draftRes = await scopedFetch(mf, `${origin}/courses/deep-learning-for-data-analytics`);
    assert.equal(draftRes.status, 404);
    const draftHtml = await draftRes.text();
    assert.match(draftHtml, /<meta name="robots" content="[^"]*noindex/i);
    assertPageAccessibility("/courses/deep-learning-for-data-analytics", draftHtml);

    // 404 page has noindex and passes a11y
    const notFoundRes = await scopedFetch(mf, `${origin}/non-existent-seo-a11y-check`);
    assert.equal(notFoundRes.status, 404);
    const notFoundHtml = await notFoundRes.text();
    assert.match(notFoundHtml, /<meta name="robots" content="[^"]*noindex/i);
    assertPageAccessibility("/non-existent-seo-a11y-check", notFoundHtml);

    // 3. /sitemap.xml
    const sitemapRes = await scopedFetch(mf, `${origin}/sitemap.xml`);
    assert.equal(sitemapRes.status, 200);
    assert.match(sitemapRes.headers.get("content-type") ?? "", /xml/);
    const sitemapXml = await sitemapRes.text();
    assert.match(sitemapXml, /<urlset\b/);
    for (const route of publicRoutes) {
      assert.ok(sitemapXml.includes(`<loc>${origin}${route}</loc>`), `sitemap.xml missing ${route}`);
    }
    assert.doesNotMatch(sitemapXml, /deep-learning-for-data-analytics/, "sitemap.xml included draft course");
    for (const blocked of ["/admin", "/staff", "/faculty/", "/student", "/profile", "/apply", "/application-status", "/login"]) {
      assert.ok(!sitemapXml.includes(`${origin}${blocked}`), `sitemap.xml leaked private route ${blocked}`);
    }

    // 4. /robots.txt
    const robotsRes = await scopedFetch(mf, `${origin}/robots.txt`);
    assert.equal(robotsRes.status, 200);
    assert.match(robotsRes.headers.get("content-type") ?? "", /text\/plain/);
    const robotsTxt = await robotsRes.text();
    assert.match(robotsTxt, /User-Agent:\s*\*/i);
    assert.match(robotsTxt, /Allow:\s*\/\b/);
    assert.match(robotsTxt, /Allow:\s*\/faculty-courses\//);
    for (const disallowed of ["/admin", "/staff", "/faculty", "/student", "/profile", "/api", "/forms", "/apply", "/application-status"]) {
      assert.ok(robotsTxt.includes(`Disallow: ${disallowed}`), `robots.txt missing Disallow: ${disallowed}`);
    }
    assert.match(robotsTxt, new RegExp(`Sitemap:\\s*${origin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/sitemap\\.xml`));
  } finally {
    await mf.dispose();
  }
});

test("metadataBase, sitemap.xml, and robots.txt derive canonical origin from forwarded host headers when SITE_URL is unset", async () => {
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
  });

  try {
    const db = await mf.getD1Database("DB");
    for (const f of (await readdir("drizzle")).filter((x) => x.endsWith(".sql")).sort()) {
      for (const s of (await readFile(`drizzle/${f}`, "utf8")).split("--> statement-breakpoint")) {
        if (s.trim()) await db.prepare(s.trim()).run();
      }
    }
    const headers = { "x-forwarded-host": "courses.glbitm.example", "x-forwarded-proto": "https" };
    const aboutHtml = await (await scopedFetch(mf, "https://site.test/about", { headers })).text();
    assert.match(aboutHtml, /<link rel="canonical" href="https:\/\/courses\.glbitm\.example\/about"/i);
    assert.match(aboutHtml, /<meta property="og:url" content="https:\/\/courses\.glbitm\.example\/about"/i);

    const sitemapXml = await (await scopedFetch(mf, "https://site.test/sitemap.xml", { headers })).text();
    assert.ok(sitemapXml.includes("<loc>https://courses.glbitm.example/courses</loc>"));

    const robotsTxt = await (await scopedFetch(mf, "https://site.test/robots.txt", { headers })).text();
    assert.ok(robotsTxt.includes("Sitemap: https://courses.glbitm.example/sitemap.xml"));
  } finally {
    await mf.dispose();
  }
});
