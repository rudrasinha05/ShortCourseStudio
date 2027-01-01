# Go-live checklist: multi-programme release

Applies to the release that adds programmes (migration `0048`), external experts and proposals (`0051`), and engagements, payouts and rescheduling (`0052`) on top of what is live today.

**Who:** `Claude` = code/test work in the repo. `Jarvis` = whoever has the hosting/Sites publish access and runs deployments. `Owner` = Rudra (only they can do it: accounts, money, Meta, policy decisions).
**Rules for this release:** nothing here sends a real payment, SMS or WhatsApp except where it says "Owner" and "small real". Never paste secrets in chat, git or this file.
**Site address used below:** `https://www.shortcoursestudio.in` (replace if the live domain differs).
Items marked *(not verified)* depend on platform behaviour that could not be proven from the code.

---

## 0. Before anything (freeze and reconcile)

- [ ] **Jarvis** — Read `docs/LIVE_STATE.md`. Production historically contained code that is **not** on `develop` (the faculty course-submission form) and the live site has a mobile bottom navigation that `develop` does not have. Compare the live tree with `develop` and list every difference.
- [ ] **Jarvis** — Never publish the bare `develop` tree if it would remove live-only features. Apply this release on top of the live tree and keep live-only files (`app/faculty/` per `LIVE_STATE.md`, the mobile bottom nav).
- [ ] **Owner** — Pick a quiet time (low traffic, not during a payment or class window) and tell the faculty/admins.
- [ ] **Claude** — Confirm gates on the release commit: `npx tsc --noEmit`, `npm run lint` (exactly 1 known error in `app/student/student-sidebar.tsx`), `npm run build`, and the test suite. all 97 files in `tests/` pass when run one file at a time, including `tests/workflows.mjs` and `tests/qa-browser.mjs` (see `docs/audit/ops-readiness.md`).
- [ ] **Jarvis** — Confirm what the platform lets you do with D1: export, point-in-time restore, who has the access. *(not verified)*

## 1. Backup (do this before touching the database)

- [ ] **Owner** — Sign in as Owner and download the JSON backup: `/admin/data-reset?download=1`. Save it encrypted, outside git. Do **not** use any wipe/delete button on that page.
- [ ] **Jarvis** — Take a D1 export (`wrangler d1 export` or the platform equivalent) and note the D1 Time Travel timestamp/bookmark for rollback. *(not verified for this account)*
- [ ] **Jarvis** — Copy the R2 bucket (`BUCKET`) to a second location (R2 has no built-in point-in-time restore; unverified). College IDs are sensitive: restrict access.
- [ ] **Jarvis** — Write down the currently live version id (for rollback in section 8).

## 2. Apply migrations (production, additive only)

Three new files, in this order. All use `CREATE TABLE/INDEX IF NOT EXISTS` and `INSERT OR IGNORE`; there is no `ALTER`, `DROP` or `DELETE`, so re-running is safe.

- [ ] **Jarvis** — Apply `drizzle/0048_multi_programme.sql`
- [ ] **Jarvis** — Apply `drizzle/0051_expert_proposals.sql`
- [ ] **Jarvis** — Apply `drizzle/0052_engagements_payouts.sql`
- [ ] **Jarvis** — Check the tables exist and the seed rows are there: `programme_profiles` has `step` and `scs-independent`; `programme_policies` has `scs-independent` (minPaid 500); `programs` has `scs-independent` with `visible = 0`. (Run read-only `SELECT` statements only.)
- [ ] **Jarvis** — If the platform needs contiguous migration numbers or a journal entry, note that `0049`, `0050` are unused and `drizzle/meta/_journal.json` lists the tags. *(not verified)*
- [ ] **Claude** — Keep migration slot numbers unique across parallel work (`0053+` are free).

Do the migration **before** publishing the new code, so the new code never runs against missing tables.

## 3. Configuration (secrets stay in the platform, never in chat)

Use the table in `docs/audit/ops-readiness.md` section 4 (names only).

- [ ] **Jarvis/Owner** — Confirm `DB`, `BUCKET`, `SITE_ADMIN_EMAIL` are set (required).
- [ ] **Owner** — Leave payment and messaging secrets exactly as they are in production today. This release adds **no** new environment variables.
- [ ] **Owner** — Confirm `FACULTY_PAYOUT_ENCRYPTION_KEY` is set (64 hex characters) before any faculty/expert bank details are collected.
- [ ] **Jarvis** — Confirm `REMINDER_JOB_SECRET` and the 15-minute scheduler for `POST /jobs/class-reminders` are still configured (class reminders).

## 4. Publish

- [ ] **Jarvis** — Publish the reconciled tree (step 0) to production. Do **not** touch `main` or the `live-v265/v267-poster` branches.
- [ ] **Claude** — On request, re-run the build on the exact tree being published and report the result.

## 5. Post-publish smoke tests (read-only, no payments)

Open each in a private browser window. Expected result in brackets.

Public:
- [ ] **Jarvis** — `https://www.shortcoursestudio.in/api/health` → `{"status":"ok"}` with HTTP 200 (503 + `degraded` means the database is not reachable: stop and roll back).
- [ ] **Jarvis** — `/` and `/courses` load; the Courses page looks exactly as before (no visual change in this release).
- [ ] **Jarvis** — `/programs` and `/programs/step` load. `/programs/scs-independent` should **not** be public yet (it starts hidden) → 404 is correct until the Owner makes it visible.
- [ ] **Jarvis** — `/experts/register` loads (expert registration form).
- [ ] **Jarvis** — `/status`, `/faq`, `/help`, `/terms`, `/privacy`, `/sitemap.xml`, `/robots.txt` load.
- [ ] **Jarvis** — A random bad address such as `/does-not-exist` → friendly "Page not found" page with no technical text.
- [ ] **Jarvis** — An existing STEP course page and its apply page behave as before (STEP behaviour must be unchanged).

Signed in as Owner (use your own login):
- [ ] **Owner** — `/admin` opens; Overview has no error box.
- [ ] **Owner** — `/admin/programmes` shows STEP and SCS Independent; policy editor opens (do not change anything yet).
- [ ] **Owner** — `/admin/course-approval`, `/admin/experts`, `/admin/engagements`, `/admin/content-ownership`, `/admin/certificate-templates`, `/admin/programme-reports` each open without an error.
- [ ] **Owner** — `/admin/payments/flags` opens and shows all flags OFF/ON exactly as before the release.
- [ ] **Owner** — `/admin` → Reports & access → Launch readiness: look at the red/green items and write down any red ones.
- [ ] **Jarvis** — Check the Workers logs for 5xx errors for 15 minutes after publish. *(depends on platform log access; not verified)*

## 6. Things only the Owner can do

- [ ] **Owner** — **Meta (WhatsApp) business verification** for the sender used for class reminders / OTP. Without it Meta limits or blocks messaging. Check status in Meta Business settings.
- [ ] **Owner** — **WhatsApp OTP retest**: after the above, request an OTP to your own number from the profile verify page and confirm it arrives. (One real message to yourself; nobody else.)
- [ ] **Owner** — **Fast2SMS balance**: confirm there is enough credit for the expected number of OTP and notice messages for the first week.
- [ ] **Owner** — **Admin feature flags** (`/admin/payments/flags`): change nothing in this release unless you decide to. Turn flags on in the order from `docs/FLAGS_CHECKLIST.md` (A, then email setup + B, then C after you decide the rules, then D). Refund-related flags (`refund_flow`, `student_withdraw`, `chargeback_dispute`) need the Owner's own policy decision first; this release adds no refund text.
- [ ] **Owner** — **Make the SCS Independent programme visible** only when ready: `/admin/programmes` → SCS Independent → set status/visibility (it ships hidden on purpose).
- [ ] **Owner** — **One small real payment test**: with a real course and payments in the intended mode, pay the smallest allowed amount yourself, confirm the application becomes paid, the receipt/status page is right, and the ledger in `/admin` (Finance) matches. Keep the Razorpay payment id. (Real money moves; only the Owner does this. Refund handling is the Owner's own policy decision.)
- [ ] **Owner** — **Decide the programme policy numbers** (for example the minimum paid students, 500 by default for SCS Independent) in `/admin/programmes` before any non-STEP course opens for applications.

## 7. Monitoring and alerts (set up the day of go-live)

- [ ] **Jarvis** — Uptime monitor on `https://www.shortcoursestudio.in/api/health` every 1–5 minutes; alert on non-200 for 2 checks in a row. Alert to the Owner's phone/email.
- [ ] **Jarvis** — Alert on error spikes in Workers logs (5xx rate) and D1 errors. *(needs platform support; not verified)*
- [ ] **Owner** — Razorpay dashboard: turn on failed-payment and settlement emails; check that the webhook `/api/payments/webhook` shows deliveries without failures.
- [ ] **Owner** — Check Resend (email), Fast2SMS and Meta dashboards once a day for the first week (bounces, balance, template status).
- [ ] **Claude** — On request, add a structured logging helper (request id, route, status, no personal data). Today the app logs only route + error class name (3 places).

## 8. Rollback plan

Decide quickly: if `/api/health` is 503, student sign-in or payments fail, or STEP behaviour changed, roll back.

1. **Jarvis** — Re-publish the previous live version recorded in section 1. The new tables are additive and unused by old code, so the old code keeps working with the migrated database. **Do not drop the new tables.**
2. **Owner** — Make sure the SCS Independent programme stays hidden (it is hidden by default).
3. **Jarvis** — Re-check `/api/health`, `/`, `/courses`, and one STEP apply page.
4. If data itself is damaged (not just code): restore D1 from the section 1 export or Time Travel bookmark *(not verified, practise first)*, then restore R2 objects from the copy so database rows and files match from the same moment. Anything written after the backup is lost: export recent applications/payments to CSV first (`/admin` Finance ledger CSV).
5. Payments made during the window are in Razorpay either way; reconcile them with the Finance ledger and `/admin/reports/reconciliation` after the rollback.
6. **Claude** — Write down what failed (logs, request, time) and fix on `develop` with a regression test before the next attempt.

## 9. After go-live (first week)

- [ ] **Owner** — Daily look at Applications, Payments (exceptions) and Support.
- [ ] **Jarvis** — Do one restore drill of the D1 export into a throwaway database and note how long it took (the restore path is unproven until this is done).
- [ ] **Claude** — Open items from the audit: remaining `npm audit` items (`sharp` override, `zod` major, vite/vinext/wrangler/`@cloudflare/vite-plugin` chain, dev-only packages; see `docs/audit/ops-readiness.md`). The #418 hydration error and the stale `tests/workflows.mjs` are closed.
