# Audit S: security and access control

Scope: every route handler (`app/**/route.ts`, 94 files, 82 export `POST`), the form router `app/forms/[...action]`, the API router `app/api/[...path]`, the worker session layer (`worker/index.ts`, `lib/portal-session.ts`), and the student, faculty, staff and admin portals. There are no `"use server"` actions in this repo (grep: none).
Migration slot 0060 was **not needed**: no schema change.
Method: read each handler and the lib code it calls, then prove behaviour with direct requests (`tests/audit-security.mjs`, Miniflare against the built worker). Anything not run is marked **not verified**.

## How access control works here (verified by reading `worker/index.ts` and `lib/portal-session.ts`)
- Every request passes `scopePortalRequest`. It deletes any client-sent `scs-active-portal`, `scs-owner-auth-method`, `scs-unverified-student-contact` header and, unless the session role is allowed for that URL prefix, every `oai-authenticated-user-*` header. So a route sees an identity only when the cookie session matches the path prefix (`/admin`, `/staff`, `/faculty`, `/student`, ...). Header spoofing is covered by the existing `tests/security-hardening.mjs`.
- Session cookies: `__Host-` prefix, `Secure; HttpOnly; SameSite=Lax; Path=/`, 8 hour life, stored as SHA-256 hash. Verified in the new test on a real sign-up response.
- CSRF: every state-changing route checks Origin / `Sec-Fetch-Site` (`approvedFormOrigin` or the same logic inline). I scripted a scan of all `POST` exports: none lacks a check (the three reports routes check it inside `canWriteReports`). The new test sends a cross-site POST to eight route families: all 403.

## Findings

| # | Severity | Finding | Status |
|---|---|---|---|
| S1 | **High** | External expert identity leaked on public pages. `/courses/<slug>` printed the expert's name, qualification and photo, `/courses/<slug>/instructor` showed name, organisation (department), qualification, and `/faculty/photo/<id>` served the portrait. This broke the rule that external instructor names and photos stay internal. | **Fixed** |
| S2 | **Medium** | Owner-only features were protected by the page only. A delegated administrator is redirected away from these pages, but the POST routes accepted any administrator: student deletion (single and bulk), batch create/lifecycle actions, batch room actions, content ownership, payment feature flags, data-request decisions, batch postpone/cancel, and engagement approval (the engagement route also made a delegated admin "finance"). Direct requests worked. | **Fixed** (`lib/owner-gate.ts`, same rule as `/admin/data-reset`) |
| S3 | **Medium** | No browser security headers at all (no HSTS, nosniff on HTML pages, Referrer-Policy, Permissions-Policy, frame protection). Admin and staff screens could be framed by another site. | **Fixed** in `worker/index.ts` via `lib/security-headers.ts`. Full script CSP **not done** (see below) |
| S4 | Low | `/profile/phone` told any signed-in student whether any mobile number belongs to another account, with no limit (number probing). | **Fixed** (30 per 15 min per student) |
| S5 | Low | `/certificate?id=` is public and certificate numbers follow a pattern (`SCS-CODE-YYYY-Bnn-nnnn`), so names could be harvested in bulk without any limit. | **Mitigated**: 60 lookups per 15 min per visitor. The page stays public by design |
| S6 | Low | `/host/submit` and `/experts/register/submit` read the whole multipart body before any size check. | **Fixed** (413 on a declared body over 256 KB) |
| S7 | Info | Admin owner password login limits per IP only (30 per 15 min), not per account, so a spread-out attack is only slowed by the 14+ character minimum. Student, faculty and staff sign-in limit per account (8 per 15 min) and per IP. | Not changed: a per-account lock would let anyone lock the owner out. Owner can use Google sign-in. |
| S8 | Info | Application receipt cookie is `SameSite=None; Secure; Partitioned` on https (needed for the embedded preview). It is HttpOnly, scoped to `/apply`, and every state-changing route still checks Origin. | Not changed |
| S9 | Info | `/profile/username` (anonymous username availability) and sign-up "email-taken/username-taken" messages allow account enumeration. | Not changed: normal sign-up behaviour, and changing the messages would change the user experience |
| S10 | Info | A full script/style CSP is not set. The site uses inline theme and framework scripts, Razorpay checkout and Google sign-in; Chrome also applies `form-action` to redirects (would break Google sign-in). Needs a nonce rollout. | **Not fixed**, recommended follow-up |

## Checked and found sound (with the code that proves it)
- **Unauthenticated / wrong role.** The new test POSTs every route handler as anonymous, student and faculty (feature flags forced on so a flag 404 cannot hide a missing check). Admin, staff and `forms/admin` routes: always 400/401/403/404/415 or a login/invalid redirect, never a saved result. No route returns 5xx.
- **IDOR, students.** Student B requests student A's receipt, payment, billing, offline slip, withdraw, assessment, feedback and status pages and the `/api/applications/status`, `/payments/order`, `/payments/reconcile` APIs: no data shown, APIs 404; the owner still reads it. Other lookups go through `getOwnedApplication`, `studentApplications` or `ownedTicket`. `/student/data/download` exports only the signed-in student. Slides need an enrolled student, a completed class day, an assigned faculty member or an admin.
- **IDOR, faculty.** Another faculty member cannot save progress or a class session for a batch they are not assigned to (DB unchanged). Proposal documents need the proposal's own faculty or an admin. Desk actions (disputes, flags, make-ups, concerns, backup links, office hours, final results) call `canManage` or filter by `faculty_id`.
- **Programme coordinator.** Programme edits use `canAdminProgramme`; staff management and course approval outside the coordinator's own programme are refused in `lib/course-approval`; reports scope to the coordinator's programmes. Not changed.
- **Owner-only tools.** `/admin/data-reset` (never executed in this audit): a delegated admin and an anonymous caller get 403 for GET and POST. `/admin/payout-bank/reveal`, `/admin/certificate-templates/action`, `/admin/auth/members/remove`, programme staff management were already owner-only in the route.
- **SQL.** All `prepare()` calls use `?` binds. Every concatenated fragment (`enrolledSql`, `paidStatesSql`, placeholder lists, `data-reset` table names from `sqlite_master`) is built from constants or from the count of bound values. No user text reaches SQL text.
- **XSS.** Only three `dangerouslySetInnerHTML` uses: a fixed theme script, JSON-LD with `<` escaped, and the chart CSS helper. No markdown renderer. The hand-built `/admin/data-reset` HTML escapes every cell. Reflected input on `/certificate`, `/application-status`, `/login`, `/courses` checked in the test.
- **Open redirects.** `return_to`/`next` go through `safePortalTarget` (fixed path allow-list); handover, payments and notifications use fixed targets. Checked with `//evil`, `https://`, `/\`, `javascript:`.
- **Uploads.** Slides: extension and file signature, 20 MB. Photos: PNG signature and size, dimensions, 2 MB. Proposal PDFs, offline slip (4 MB) size-capped. R2 keys are built from validated slugs or UUIDs. Download filenames are sanitised.
- **Webhook.** Razorpay webhook verifies the HMAC before any effect, constant-time compare, mode check, replay protection; missing or wrong signature gives 401 (tested). No Razorpay config was touched.
- **Secrets and errors.** `console.error` calls log only the route and error class. Error pages show no message or stack. Client bundle secret scan exists in `tests/security-hardening.mjs`.
- **Brute force.** Student sign-in locks after 8 wrong passwords per account even across different addresses (tested, and the correct password is refused while locked). OTP send/verify, password reset, waitlist, application submit and status lookup are limited (existing code, existing tests).

## Fix details and how each was verified
- S1: `lib/public-instructor.ts`, `app/faculty/photo/[id]/route.ts`, `app/courses/[slug]/page.tsx`, `app/courses/[slug]/instructor/page.tsx`. STEP faculty (no `expert_profiles` row) are untouched: name, instructor page and photo test unchanged. For an expert course the page shows a neutral "Industry expert" card, the instructor page and photo URL return 404, and the markup contains no name, qualification, organisation or faculty id. The stored photo and the admin view are unchanged. Test: section 3.
- S2: `lib/owner-gate.ts`, used in eight routes plus `lib/engagement-route.ts`. A delegated admin gets 403, the owner still passes, ordinary admin routes (for example host enquiries) stay open to a delegated admin. Test: section 1.
- S3: `lib/security-headers.ts`, `worker/index.ts`. Never overrides a header a route sets (the faculty photo route keeps `Content-Security-Policy: sandbox`). `X-Frame-Options`/`frame-ancestors` only on `/admin`, `/staff`, `/forms/admin`, `/api/admin`, so the public pages remain embeddable for the preview. Camera and microphone are not restricted (device check needs them). Test: section 2.
- S4, S5, S6: tests in section 9 (429 after the limit; another visitor unaffected; oversize body 413).

## Not verified / limits
- Rate limits key on `cf-connecting-ip`, which exists only behind Cloudflare. Tested with that header; behind a different proxy every visitor would share the "unknown" bucket.
- Not run: real Razorpay, real email/SMS, live Google sign-in, the live site, a browser (headers were checked on the worker response only).
- The sweep proves "refused", not every business rule behind each route. Routes not listed in the IDOR section were read, not exercised.
- `X-Frame-Options`: if the owner embeds `/admin` in another site on purpose, that now fails (public pages are unaffected).
