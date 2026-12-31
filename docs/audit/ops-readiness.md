# Audit: Ops readiness, tests, dependencies (Area O)

Audited on branch `develop` @ `46869db` (multi-programme areas A–E already merged). Everything below was checked in this repo or by a run. Items marked **not verified** could not be proven from code or a local run.

Tests were run against a local Miniflare build (`npm run build`, then `node --test tests/<file>.mjs` one file at a time). No credentials, payments or real notifications were used.

## 1. Test suite

86 test files. After the fixes below, every file passes except the two listed under "still failing".

| Test | Cause (diagnosed) | Action |
|---|---|---|
| `tests/portal-login.mjs` | **Outdated test.** It asserted `/student`, `/faculty`, `/admin` links on the homepage. The homepage intentionally has no portal chooser any more (the same test asserts "Choose your portal" is absent; footer was made platform-neutral in `11a102d`). Faculty/Staff/Admin links live on `/contact#site-portals`; students use the header "Sign in / Sign up" link, which the test already asserts. | **Fixed the test**: it now asserts the faculty, staff and admin links on `/contact`. Passes. |
| `tests/qa-browser.mjs` (Headless Chrome CDP) | Two stale parts and one open issue. (a) It never seeded the course catalogue, but the site has no built-in courses, so `/courses/dbms` was 404. (b) It clicked the theme toggle before React had hydrated the button. | **Fixed (a) and (b)** in the test (seed `seedFixtureCourses`; wait for hydration). The walkthrough now gets through every page and the overflow checks. It still fails on the final "zero page errors" assertion, see finding F-1. |
| `tests/workflows.mjs` | **Outdated test, not fixed.** It asserts the old built-in catalogue: 36 courses, five `/faculty-courses/*` template pages, 30 "Course summary" cards, "Duration set by instructor", ₹2,500 template pages. Those built-in/template courses were removed on purpose ("no built-in courses", commit `8c3c867`). The first failing line (C poster must not link to `/apply`) is also stale: the seeded C batch is open, so its poster correctly shows "Apply now". More assertions below it would fail the same way. | Left as is. Not weakened or deleted. Needs a rewrite against the fixture catalogue; I did not want to half-patch 300 lines and call it green. |
| `tests/swarm4-brainstorm.mjs` | Passes on current `develop`. | none |
| `tests/swarm4-bug-sweep.mjs` | Passes alone (4/4, ~30 s). It hit my 240 s per-file limit once on a loaded machine. | none |

Still failing: `tests/workflows.mjs` (stale, see above) and `tests/qa-browser.mjs` (finding F-1).

New tests: `tests/audit-ops.mjs` (health endpoint, error pages, graceful degradation with no optional secrets, logging, env-inventory completeness).

### F-1 (medium, not fixed): React hydration error #418 on admin pages

In headless Chrome (production build), `/admin` and `/admin/batches?course=dbms` log "Minified React error #418" (server HTML differs from the first client render). React recovers by re-rendering on the client, so pages work, but it is a real defect and the only thing left failing in `qa-browser`. The server HTML has no invalid nesting (checked: no `a` in `a`, `form` in `form`, `p` containing blocks, bad table structure). The cause needs a non-minified (dev) build to locate. Not fixed because there is no safe small guess. Repro: `node --test tests/qa-browser.mjs` (needs Chrome at `CHROME_PATH` or `/usr/bin/google-chrome`).

## 2. Dependencies

`npm audit --omit=dev` before changes: 8 vulnerabilities (1 critical, 4 high, 3 moderate).

| Package | Severity | Direct? | Fix | Decision |
|---|---|---|---|---|
| `next` 16.3.4 | critical (RCE in `next/og`, image optimisation, `use cache`/ISR cache issues, dev-server MCP leak, others) | direct, pinned exact | 16.5.3 (minor) | **Updated to 16.5.3** (exact pin kept). Build and tests re-run (see section 8). Note: this app runs on `vinext` on Workers; several of those advisories concern features this deployment probably does not use (image optimisation, ISR, dev server). **Not verified** which apply. |
| `sharp` | high (librsvg CVE) | transitive; **pinned by `overrides` to 0.35.4** | needs 0.35.5+ | Not changed: the override is deliberate and changing it affects the platform image build. Owner/Jarvis decision. |
| `zod` 3.25.76 | high (memory exhaustion on huge collections) | direct | 4.6.7 = **major** | Not changed: major upgrade touches every validator. Mitigation in code: request bodies are size-capped (40 KB on `/api`). |
| `es-toolkit` | high | transitive (recharts) | `npm audit fix` | Not changed (lockfile-only change, to be done in a quiet window together with a rebuild). |
| `source-map-js` | high | transitive (build tool) | `npm audit fix` | same |
| `semver`, `fast-uri`, `baseline-browser-mapping` | moderate | transitive | `npm audit fix` | same |

Outdated, not critical (no action taken): `vinext` 1.0.0-beta.5 → 1.4.9, `wrangler` 4.92 → 4.177, `@cloudflare/vite-plugin` 1.37 → 2.2, `typescript` 5.9 → 7, `eslint` 9 → 10, `react` 19.2.6 → 19.3.1. These are majors or beta-framework changes and need their own release.

## 3. Error handling and logging

| Check | Result | Evidence |
|---|---|---|
| Custom 404 page | Present, leaks nothing. | `app/not-found.tsx`; `tests/audit-ops.mjs` requests an unknown page and an unknown `/api/*` path and scans for stack/binding/secret strings. |
| Custom 500 page | Present. Shows only the React error `digest` as a reference, never `message` or `stack`. | `app/error.tsx`, `app/global-error.tsx`; test asserts no `error.message/stack` use. |
| Global error boundary | `app/global-error.tsx` (root) and `app/error.tsx` (route level). | files |
| API errors | `/api/*` returns generic JSON (`{"error":"Temporarily unavailable..."}`, 503) and logs only `error.name`. | `app/api/[...path]/route.ts` catch block |
| Server logging | Only 3 `console.*` calls in the whole app, none print bodies, emails, tokens or secrets. They log route path and error class name only. | `app/api/[...path]/route.ts`, `app/forms/[...action]/route.ts`, `lib/passwords.ts`; checked by test |
| Structured logging | **Not present** (plain strings, no request id). Low severity: logs reach whatever Workers log sink the platform offers (**not verified**). Not changed: adding a logger everywhere would be a refactor. |
| Audit trail | Admin actions go to `admin_audit` in D1 (existing). | `lib/admin-controls.ts` |
| Health endpoint | **Was missing. Added** `GET /api/health` (`lib/health.ts`, one line in `app/api/[...path]/route.ts`). Runs `SELECT 1` on D1. Returns `{"status":"ok"}` 200, or `{"status":"degraded"}` 503 if the DB is missing or unreachable. No details, versions, binding names or counts. No auth, no origin check, so uptime monitors can call it. Sent `no-store`. | `tests/audit-ops.mjs` (ok with DB; 503 without DB; body has no internals) |
| Existing status page | `/status` is a human page (payments mode, open batches), uses D1 but does not return an error code when D1 is down. Use `/api/health` for monitors. | `app/status/page.tsx` |

## 4. Config / environment inventory (names only, no values)

Bindings come from `.openai/hosting.json` (`d1: DB`, `r2: BUCKET`) and the Sites platform secrets. "Required" means the feature or the site does not work without it. Everything optional is guarded: `tests/audit-ops.mjs` boots the real worker with **no optional secrets at all** and checks that public pages render and gated endpoints refuse (401/503) instead of crashing.

| Name | Kind | Required? | Used for | If missing |
|---|---|---|---|---|
| `DB` | D1 binding | **Required** | all data | Worker portal sign-in returns 503; `/api/health` returns 503; pages that read data error out to the 500 page |
| `BUCKET` | R2 binding | Required for uploads | college IDs, faculty syllabi/photos, class slides, profile photos, offline payment proofs | upload features return "storage unavailable"; rest of site works |
| `SITE_ADMIN_EMAIL` | var | **Required** | identifies the Owner admin, staff/expert rules | no owner admin sign-in |
| `ADMIN_PASSWORD` | secret | Optional | bearer secret for scripted admin API (must be 16+ chars) | `/api/admin` returns 401 |
| `SITE_URL`, `NEXT_PUBLIC_SITE_URL` | var | Optional | canonical URLs, sitemap, SEO | falls back to request origin |
| `PAYMENTS_MODE` | var | Optional (`test` or `live`) | switches Razorpay on | online payment shows "not enabled" (503) |
| `RAZORPAY_KEY_ID` | var | Needed for payments | checkout key | payments cannot start |
| `RAZORPAY_KEY_SECRET` | secret | Needed for payments | orders, signature verification | payments cannot start |
| `RAZORPAY_WEBHOOK_SECRET` | secret | Needed for payments | `/api/payments/webhook` signature | webhook rejects (401) |
| `FACULTY_PAYOUT_ENCRYPTION_KEY` | secret (64 hex chars) | Needed for faculty bank details | AES-GCM for payout bank data | faculty cannot save, owner cannot reveal bank details |
| `RESEND_API_KEY` | secret | Optional | all email | email features report "not configured", no crash |
| `OTP_EMAIL_FROM`, `TRANSACTIONAL_EMAIL_FROM`, `REMINDER_EMAIL_FROM`, `FACULTY_EMAIL_FROM` | vars | Optional (any one with `RESEND_API_KEY`) | sender addresses | email off |
| `FAST2SMS_API_KEY` | secret | Optional | WhatsApp OTP and notices via Fast2SMS | WhatsApp channel off |
| `FAST2SMS_WA_PHONE_NUMBER_ID`, `FAST2SMS_WA_MESSAGE_ID` | vars | Optional | WhatsApp OTP sender/template | off |
| `FAST2SMS_WA_ID_<TEMPLATE>` (one per template: `APPLICATION_RECEIVED`, `PAYMENT_RECEIVED`, `APPLICATION_ACCEPTED`, `APPLICATION_STATUS`, `CERTIFICATE_READY`, `CLASS_REMINDER`) | vars | Optional | per-event WhatsApp templates | that notice skipped silently |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` | secrets/var | Optional | SMS OTP fallback | phone OTP off |
| `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_API_VERSION`, `WHATSAPP_TEMPLATE_NAME`, `WHATSAPP_TEMPLATE_LANGUAGE` | secret/vars | Optional | Meta WhatsApp Cloud API for class reminders | reminders use email only |
| `REMINDER_JOB_SECRET` | secret (32+ chars) | Optional | bearer for `POST /jobs/class-reminders` | job returns 4xx/503, no reminders |
| `STUDENT_GOOGLE_CLIENT_ID`, `STUDENT_GOOGLE_CLIENT_SECRET` | var/secret | Optional | student Google sign-in | Google sign-in not offered (`studentGoogleConfigured()` false); password login still works |
| `FACULTY_GOOGLE_CLIENT_ID`, `FACULTY_GOOGLE_CLIENT_SECRET`, `FACULTY_GITHUB_CLIENT_ID`, `FACULTY_GITHUB_CLIENT_SECRET` | var/secret | Optional | faculty social sign-in | native faculty login only |
| `CONNECTORS` | service binding | Platform-provided | Sites connectors | n/a |
| `SCS_INITIAL_C_BATCH_OPEN` | var | **Not read by any code** (declared in `cloudflare-env.d.ts` and mentioned in `LAUNCH.md`, but no `src` reference) | none | n/a. The doc is out of date; setting it does nothing. |

Not env: the OneSignal web-push app id is a public client id hard-coded in `app/notifications/preferences/web-push.tsx` (not a secret). Feature flags and site controls live in D1 (`admin_settings` key `swarm2_feature_flags`, `site_controls`) and are edited in the admin UI; every flag defaults to OFF.

Dev/build only (ignore in production): `SITES_*`, `WRANGLER_*`, `MINIFLARE_*`, `CHROME_PATH`, `SHARP_IGNORE_GLOBAL_LIBVIPS`, `CODEX_SANDBOX`.

## 5. Backup, restore and export plan

Platform facts below come from Cloudflare documentation as I know it, **not verified in this repo or against the hosting account**. The site is hosted through the Sites platform (`.openai/hosting.json`), so the owner may not have direct `wrangler`/dashboard access to D1/R2. Ask Jarvis or the platform owner to confirm access before relying on any of it.

**D1 (SQLite)**
1. In-app JSON backup (verified in code): signed in as the **Owner**, open `/admin/data-reset?download=1`. It downloads every table as JSON (`lib/data-reset.ts` `backupJson`), except short-lived sign-in/token tables. It contains personal data: store it encrypted, never in git. Not verified at 1 lakh-student scale (it reads each table in one query; a very large table may hit Worker time or memory limits). Do not use the wipe/delete tools on that page in production without a fresh backup.
2. Cloudflare D1 Time Travel (**unverified for this account**): point-in-time restore for a limited window (about 30 days on paid plans, about 7 on free). Restore is done with `wrangler d1 time-travel restore`. Note the bookmark/timestamp before every release.
3. Cloudflare `wrangler d1 export` (**unverified**): full SQL dump to a file. Run before every migration batch.
4. Reports and CSV exports already in the app (verified): applications CSV, payment ledger CSV, daily reconciliation CSV (`/admin/reports/reconciliation`), programme-wise reports, student self-service JSON export (`/student/data`, behind flag `student_data_requests`).

**R2 (`BUCKET`)** — holds college IDs (`college-ids/`), faculty syllabi (`faculty-syllabi/`), class slides (`class-slides/`), profile photos (`profile-photos/`), faculty photos, offline payment proofs (`offline-proofs/`).
1. R2 has no built-in point-in-time backup (**unverified; check current docs**). Take a periodic copy with `rclone`/S3-compatible tooling to a second bucket or storage account, and keep object versions off assumptions.
2. Restore = copy objects back under the same keys. Keys are stored in D1 rows (for example `college_id_key`), so D1 and R2 must be restored from the same moment.
3. Treat the bucket as containing sensitive personal documents (college IDs): restrict who holds copies.

**Restore drill (not yet done, owner/Jarvis):** restore a D1 export into a throwaway local Miniflare DB and open `/admin`; record how long it took. Until this drill is done the restore path is **unproven**.

## 6. Other findings

| ID | Severity | Finding | Status |
|---|---|---|---|
| F-2 | Info | Migration numbers are not contiguous on `develop` (`0049`, `0050` unused; `0053+` reserved). All three new migrations (`0048`, `0051`, `0052`) use only `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS` and `INSERT OR IGNORE`: no `ALTER`, `DROP` or `DELETE` (checked by grep). They are safe to re-run. Whether the platform applies files by name or needs contiguous numbers is **not verified**. | none needed |
| F-3 | Medium | `docs/LIVE_STATE.md` (last checked 2026-12-13) warns that production (v174 at the time) contains code that is not on `develop` (faculty course-submission form) and that `develop` must never be published as-is. The go-live checklist makes "reconcile live vs develop" step 1. Current live version **not verified**. | in checklist |
| F-4 | Low | `LAUNCH.md` documents `SCS_INITIAL_C_BATCH_OPEN` but no code reads it. | documented here |
| F-5 | Low | No structured/request-id logging (see section 3). | not fixed, accepted |
| F-6 | Info | Health check did not exist. | **Fixed** |

## 7. How this was verified

- `npm ci` copy of `node_modules` identical to the repo lockfile at start; `npm run build` OK.
- Full suite run file by file before and after changes.
- `node --test tests/audit-ops.mjs` (new), `tests/portal-login.mjs`, `tests/qa-browser.mjs` as described.
- `npx tsc --noEmit` clean. See the final report for lint/build/test result lines.

## 8. Results after changes

With `next` 16.5.3 installed and `dist` rebuilt: `npx tsc --noEmit` clean; `npm run lint` shows only the 1 known error (`app/student/student-sidebar.tsx`); `npm run build` OK; full suite 86 files: 83 pass, plus `tests/audit-ops.mjs` (7/7, passes when run alone; it failed once inside the full run only because the doc file it checks was still a placeholder at that moment) and `tests/portal-login.mjs` (fixed). Still failing: `tests/qa-browser.mjs` (F-1) and `tests/workflows.mjs` (stale).
