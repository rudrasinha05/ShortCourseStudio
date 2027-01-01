# Area F audit: frontend, routes, mobile, accessibility, SEO

Scope: every page route in `app/**`, crawled in a real browser against the local Miniflare build of `develop` (commit 46869db). Migration slot 0063 was **not needed** (no schema change).

## How it was checked

- **Routes.** 104 `page.tsx` files, expanded to 118 URLs (dynamic routes with sample slugs: a published course, the C course, a draft course, a missing course, `/programs/step`, a visible programme, a hidden programme, a missing programme, plus `/robots.txt` and `/sitemap.xml`). `route.ts` POST handlers were not crawled (they are covered by the area test files).
- **Roles.** anonymous, student (seeded account with a paid application), faculty (seeded profile), staff (`admin_staff` row, role admissions) and owner (`SITE_ADMIN_EMAIL`). Identity uses the same `oai-authenticated-user-*` headers and portal-session cookie as `tests/helpers/scoped-fetch.mjs`.
- **Browser.** Playwright Chromium, all requests routed to the Worker through `scopedFetch`; the Worker in Miniflare does not serve `dist/client`, so the harness serves static files itself (harness only, not repo code). 1280px pass (HTTP status, redirect chain, console and page errors, failed requests, h1 count and heading jumps, duplicate ids, images without alt, title, description, canonical, OG, robots meta, JSON-LD parse, axe-core 4.10.2 with wcag2a/aa, wcag21aa, best-practice) and a 390px pass (real horizontal-scroll check plus the widest elements).
- **Dark theme.** axe colour-contrast re-run with the dark theme on 12 key pages (after a 1.2 s settle; an earlier run without the settle gave false results because of CSS transitions).
- **Links.** 229 unique internal `href`s found by the crawl were requested again with the role that saw them (redirects followed, auth and `/forms` links skipped).
- **Keyboard.** skip link, mobile menu open and Escape, desktop Programs menu open and Escape.
- **Screenshots.** `docs/audit/screens/*.jpg`: 17 key pages at 390px and 1280px (home, courses, course detail, apply, programs, STEP, host, student overview, admin programmes, experts, engagements, programme reports, certificate sample, admin home, faculty home, login, expert registration). All were looked at: no overflow and no layout break; one momentary text overlap on the C course card (N6); light theme read on all 17, dark theme read on 6 (home, courses, course detail, STEP, student overview, admin programmes).

## Route matrix (status, anonymous / student / faculty / staff / owner)

- Public pages (about, accessibility, contact, courses, course detail, faq, fee-policy, guidelines, help, home, host, privacy, programs, STEP, terms, status, login, certificate, certificate/sample, apply, application-status, experts/register, faculty/login, admin/login, session-expired, notifications/preferences): 200 for every role.
- `/refund-policy` 307 to `/fee-policy` (no refund wording added).
- Unknown course, draft course, missing and hidden programme: 404 with `noindex` and the branded not-found page.
- Protected pages: anonymous gets 307 to the right login (`/admin/login`, `/faculty/login`, `/login?return_to=...`). Feature-flagged pages (all flags default OFF) answer 404 for every role until the flag is on: `/admin/{conduct-cases,conduct-reports,data-requests,mail,oversight,payments/*,reports,students/duplicates,support-threads}`, `/staff/{handover,mail,proctoring,reports,support-threads,today}`, `/student/{data,feedback,withdraw,support/1,assessment/device-check}`, `/faculty/{invite,agreement,flags,disputes,feedback,payout-statement}`, `/apply/offline`, `/forgot-password`, `/reset-password`.
- No 5xx, no redirect loop, no error boundary text on any of 118 URLs x 5 roles.
- Console and page errors: one (finding F1). Failed requests: only `fonts.googleapis.com` (blocked by the sandbox proxy, not a site fault) and aborted prefetches.
- Images without `alt`: 0. Form fields without a label (axe `label` rule): 0. Duplicate ids: 0. Pages with title, description, OG and (when indexable) canonical: all. JSON-LD on home and course pages parses and has the required Course/Organization fields. Duplicate title/description only between `/fee-policy` and its redirect `/refund-policy`.
- `robots.txt`: allows `/`, disallows admin, staff, faculty, experts, student, profile, api, forms, apply, application-status; sitemap URL present. `sitemap.xml`: 50 URLs, no draft course, no hidden programme (`hidden-prog`, `scs-independent`), no `/experts/register`; visible programme `/programs/ai-lab` is listed. `/experts/register` has `noindex, nofollow`.

## Findings

| # | Severity | Finding | Status |
|---|---|---|---|
| F1 | Medium | `/admin` (owner overview): React hydration error #418 in the console on every load. Cause: SVG `<title>{a}: {b}</title>` in `app/admin/overview-charts.tsx` has several children; React renders a multi-part `<title>` as empty on the server, so the chart tooltips were empty until JS ran and hydration mismatched. | **Fixed** (single template string). Verified: no page error, no empty chart titles. |
| F2 | Medium | Course page of the C course rendered "View detailed day plan" links to `/courses/undefined` (`C_DAY_SLUGS` is empty). Broken link on a public page. | **Fixed** (link only when a slug exists). Test `audit-frontend`. |
| F3 | Medium | Dead navigation by default: faculty tool tabs (Invites, Agreement, Proctoring flags, Marks questions, Feedback) always linked to pages that 404 while their flag is off; admin batches page linked to `/admin/batch-ops` which 404s unless a batch-ops flag is on. | **Fixed** (links shown only when the page can open). Test `audit-frontend` checks both flag states and the 404. |
| F4 | Low (axe serious) | Invalid definition lists (`dl > div > span`) on home "How it works" and STEP "at a glance". | **Fixed** (icon and kicker moved inside `dt`, line-height pinned). `/programs/step` screenshots are pixel-identical before and after at 390 and 1280; on home only the animated hero differs. |
| F5 | Low | Heading order jumps (h1 to h3/h4): `/application-status`, `/apply/receipt`, `/programs` cards, `/admin/add-course` sections. | **Fixed** with `aria-level` (tags and visuals unchanged). axe clean afterwards. |
| F6 | Low | `/student/notifications`: two landmarks named "Profile reminder" (banner and page callout). | **Fixed** (callout renamed). |
| F7 | Low | Scrollable tables on `/admin/programme-reports` and `/admin/programmes` could not be scrolled by keyboard. | **Fixed** (`tabIndex=0`, region label). |
| F8 | Low | Dark theme: programme status pills (`.bm-pill`) 4.02:1. | **Fixed** (dark text colour `--accent`). axe dark clean on `/admin/programmes`. |
| N1 | Low | White on amber badge ("Announcement soon") 4.45:1 on home and `/courses` (AA needs 4.5). | **Not fixed**: public Courses and home design must not change. |
| N2 | Low | Dark theme: home tips numbers `.tips-no` 4.02:1. | **Not fixed**: home design. |
| N3 | Info | Certificate sample watermark has contrast 1.15:1 by design (aria-hidden, decorative). `/certificate/sample` has no h1 (printed sheet, noindex). | Not fixed, intentional. |
| N4 | Low | `/status` is indexable but has no canonical and is not in the sitemap. | Not fixed (harmless, product decision). |
| N5 | Low | 11 other `.tablewrap` scrollers (admin reports, oversight, faculty statement) have no `tabindex`; axe did not flag them with the audit data (they do not overflow when empty). | Not fixed (out of the multi-programme scope, would need data to confirm). |
| N6 | Info | Public pages seen but untouched by rule: `/programs` subtitle touches the first card at 390px; STEP stats "Instructor-led" wraps at 390px; the C course card on `/courses` shows a rotating tagline that overlaps the description for a moment. | Not changed (public design). |
| N7 | Info | Repo still shows the "Powered by GL Bajaj" strip under the navbar on the student dashboard and the mobile menu has no bottom nav (live-only, per the brief). | **Strip fixed (follow-up)**: removed on student dashboard pages (all `app/student/**` pages) through the existing `hideInstitution` prop of `Frame`; unchanged on public and STEP pages. Test `tests/audit-student-strip.mjs`. Bottom nav: still live-only, not touched. |
| N8 | Info | axe reported `.admin-nav-label` 1.16:1 on `/admin`; the label sits on a dark panel that axe cannot resolve (looked at in the screenshot: readable). Two faculty `landmark-one-main` hits on `/courses` and `/admin/academic` did not reproduce (title and h1 present; hydration timing). | False positive / flake. |

Mobile (390px): after loading the real CSS, **no page scrolls horizontally** on any of the 17 screenshot pages (`scrollX` stays 0) and the full crawl shows no overflowing element.

## Fix list (files)

`app/admin/overview-charts.tsx`, `app/courses/[slug]/page.tsx`, `app/faculty/faculty-missing-shell.tsx`, `app/admin/batches/page.tsx`, `app/how-it-works.tsx`, `app/programme-glance.tsx`, `app/programs/step/page.tsx`, `app/public-restyle.css`, `app/application-status/page.tsx`, `app/programs/page.tsx`, `app/admin/add-course/page.tsx`, `app/student/notifications/page.tsx`, `app/admin/programme-reports/programme-reports-view.tsx`, `app/admin/programmes/page.tsx`, `app/admin/batches/batches.css`. Regression test: `tests/audit-frontend.mjs` (static checks plus rendered checks on a Miniflare worker).

## Verification

- `npx tsc --noEmit` clean; `npm run lint`: exactly 1 error (known, `student-sidebar.tsx`); `npm run build` ok.
- `node --test tests/audit-frontend.mjs`: 2 pass. Also pass: seo-and-a11y, programmes-admin, programme-reports, batch-create, frontend-polish, home-live-courses, swarm4-faculty-missing, scenarios-staff, scenarios-admin, faculty-and-classes, swarm4-bug-sweep, swarm4-admin-staff-missing, admin-launch-batch.
- Post-fix axe re-run (wcag + best-practice) on `/`, `/programs`, `/programs/step`, `/application-status`, `/student/notifications`, `/admin/programmes` (light and dark), `/admin/programme-reports`, `/admin/add-course`, `/admin/engagements`, `/admin/experts`, `/faculty/live`: no violations.

## Not verified

Real devices and Safari; screen-reader output; Google Fonts and CDN headers in production (sandbox blocks fonts.googleapis.com); POST/form route handlers (not a frontend crawl); pages with rich production data (the audit database holds fixtures only, so long tables and big rosters were not seen); the live-only mobile bottom nav.
