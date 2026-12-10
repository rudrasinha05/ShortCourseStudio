# Short Course Studio — Production Launch Checklist

Updated for final Round 2 `origin/develop` (`ca9135c`, PRs `#73`–`#85` merged, 39 `tests/*.mjs` files / 45 tests passing).

> [!IMPORTANT]
> **Strict Proof Rule:** A criterion cell is marked `[x]` **only** when directly proven by a named automated test in `tests/*.mjs` (or recorded headless Chrome CDP/screenshot verification). Items awaiting owner production content, live credentials, or owner decisions are explicitly marked **`BLOCKED`**, and automated gaps (e.g., routes without a live Chrome CDP run or Playwright package) are noted transparently.

## Nine Production Criteria (`1..9`)

| # | Criterion | Proof Basis |
|---|---|---|
| **1** | **Route & Rendering** | Route renders expected HTTP status (`200` / `404` / role redirect) with `force-dynamic` where per-request state applies (`app/`). |
| **2** | **Auth, Role & Ownership** | Server-side identity, role scoping (`student`, `faculty`, `staff`, `admin`, owner-only), and ownership checks enforced (`security-hardening.mjs`, role tests). |
| **3** | **Core Workflow & State** | Primary reads/writes persist cleanly to D1 (`DB`) / R2 (`BUCKET`) with no dead UI controls. |
| **4** | **Validation, Error & Edge** | Malformed inputs, stale versions, origin/CSRF (`same-site` + `cross-site` + `Origin: null`), rate limits, empty/disabled-with-reason states handled cleanly. |
| **5** | **IDs, Business Rules & Privacy** | `Course ID` / `Batch ID` (`lib/ids.ts`), GL Bajaj `₹0` waiver, 5-day format, `PAYMENTS_MODE` test/live isolation, `publicCourseTitle` anonymity, no client-bundle secrets. |
| **6** | **UI Polish & Responsive** | Checked via `frontend-polish.mjs` (CSS tokens, dark contrast, table-scroll wrappers, `prefers-reduced-motion`, `<img width/height>`) **and** `qa-browser.mjs` (Chrome CDP at `390x844` & `1280x800` light/dark, 0 overflow, 0 console/5xx errors). Note: `768px` was verified by `FRONTEND-POLISH` screenshots (PR `#83`) on core routes, not in `qa-browser.mjs`; routes without a Chrome CDP run keep `[ ]` here. |
| **7** | **Accessibility (A11y)** | Verified by `seo-and-a11y.mjs`: landmarks, single `<h1>`, zero duplicate `id`s, `<img alt>`, `<label>`/`aria-label`, icon-button labels, `:focus-visible`, table scroll wrappers. |
| **8** | **SEO & Metadata** | Verified by `seo-and-a11y.mjs`: public `title`/`description`/`openGraph`/`canonical`, private `robots: noindex, nofollow`, `/sitemap.xml`, `/robots.txt`, plain `<a>` links (`no-client-links.mjs`). |
| **9** | **Test & Gate Coverage** | Named `tests/*.mjs` suite passes under `npx tsc --noEmit`, `npm run lint` (0 errors), `npm run build`, and `node --test`. |

## Coordinator Owner Roles

- `FRONTEND-POLISH` & `SEO-AND-A11Y`: Public, legal, static, and error/404 pages (`/`, `/about`, `/courses`, `/courses/[slug]`, `/faculty-courses/[slug]`, `/faq`, `/help`, `/contact`, `/guidelines/students`, `/terms`, `/privacy`, `/refund-policy`, `error`, `404`).
- `STUDENT-EXPERIENCE`: `/apply`, `/apply/billing`, `/application-status`, `/certificate`, `/login`, `/profile*`, `/student*`, `/wishlist`.
- `PAYMENTS-ENGINEER`: `/apply/payment`, payment APIs/resets, and `/admin` Launch readiness + Finance payment checks.
- `FACULTY-AND-CLASSES`: `/faculty`, `/faculty/login`, `/staff`, and `/faculty-courses/[slug]` (shared with `FRONTEND-POLISH` & `SEO-AND-A11Y`).
- `ADMIN-UX-A`: `/admin` Overview, Courses & batches (`admissions`, `batch`, `syllabus`, `catalogue`), and Classes (`schedule`, `resources`).
- `ADMIN-UX-B`: `/admin` Students (`roster`, `applications`, `support`), Finance, Faculty (`directory`, `proposals`, `assignments`, `payouts`), Staff, Permissions, Website, Reports (`summary`, `audit`), `/admin/college-ids`, `/admin/students/delete*`.
- `SECURITY-ENGINEER`: `/admin/login`, `/admin/security`, `/admin` Administrators (`?section=reports&view=admins`), `app/error.tsx`, `app/not-found.tsx`, and cross-route security hardening.

---

## Page & Role-View Matrix

### 1. Public, Catalogue, Error & Legal Pages

| Page / Route | Role / View | Owner Role | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | Covering Test(s) | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `/` | Public visitor / signed-in student | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [x] | [x] | [x] | [x] | [x] | [x] | [x] | [x] | `workflows.mjs`, `started-batch.mjs`, `wishlist.mjs`, `frontend-polish.mjs`, `seo-and-a11y.mjs`, `qa-browser.mjs`, `no-client-links.mjs` | `BLOCKED` (owner decision on `app/ui.tsx` footer wording: `"Independently organised · Private review draft"` vs production institutional copy) |
| `/about` | Public visitor | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [ ] | [x] | [ ] | [x] | [ ] | [x] | [x] | [x] | `workflows.mjs`, `payment-gaps.mjs`, `frontend-polish.mjs`, `seo-and-a11y.mjs` | `done (automated)` (SSR polished/a11y/SEO; not in Chrome CDP 11-route loop) |
| `/courses` | Public visitor / student (carousel + catalogue) | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [x] | [x] | [x] | [x] | [x] | [x] | [x] | [x] | `workflows.mjs`, `started-batch.mjs`, `wishlist.mjs`, `frontend-polish.mjs`, `seo-and-a11y.mjs`, `qa-browser.mjs` | `done` |
| `/courses/[slug]` | Public visitor / student (regular, exclusive, C day plan) | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [x] | [x] | [x] | [x] | [x] | [x] | [x] | [x] | `workflows.mjs`, `intake.mjs`, `faculty-and-classes.mjs` (`publicCourseTitle` wishlist fix), `frontend-polish.mjs`, `seo-and-a11y.mjs`, `qa-browser.mjs` | `done` |
| `/faculty-courses/[slug]` | Public visitor (approved faculty template) | `FRONTEND-POLISH`, `SEO-AND-A11Y`, `FACULTY-AND-CLASSES` | [x] | [ ] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | `workflows.mjs`, `faculty-and-classes.mjs`, `frontend-polish.mjs`, `seo-and-a11y.mjs`, `qa-journeys.mjs` | `done (automated)` (not in Chrome CDP 11-route loop) |
| `/faq` | Public visitor | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [ ] | [x] | [ ] | [x] | [ ] | [x] | [x] | [x] | `workflows.mjs`, `frontend-polish.mjs`, `seo-and-a11y.mjs` | `done (automated)` (not in Chrome CDP loop) |
| `/help` | Public visitor / student | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [ ] | [x] | [ ] | [ ] | [ ] | [x] | [x] | [x] | `workflows.mjs`, `portals.mjs`, `frontend-polish.mjs`, `seo-and-a11y.mjs` | `done (automated)` (not in Chrome CDP loop) |
| `/contact` | Public visitor | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [ ] | [x] | [ ] | [x] | [ ] | [x] | [x] | [x] | `payment-gaps.mjs`, `frontend-polish.mjs`, `seo-and-a11y.mjs` | `BLOCKED` (owner must populate real support email, phone & postal address in `admin_settings`) |
| `/guidelines/students` | Public visitor / student | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [ ] | [x] | [ ] | [ ] | [ ] | [x] | [x] | [x] | `frontend-polish.mjs`, `seo-and-a11y.mjs`, `no-client-links.mjs` | `done (automated)` (not in Chrome CDP loop) |
| `/terms` | Public visitor | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [ ] | [x] | [ ] | [x] | [ ] | [x] | [x] | [x] | `payment-gaps.mjs`, `frontend-polish.mjs`, `seo-and-a11y.mjs` | `BLOCKED` (owner must review/publish institution-approved terms in `admin_settings`) |
| `/privacy` | Public visitor | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [ ] | [x] | [ ] | [x] | [ ] | [x] | [x] | [x] | `payment-gaps.mjs`, `frontend-polish.mjs`, `seo-and-a11y.mjs` | `done (automated)` (check contact email in `admin_settings`) |
| `/refund-policy` | Public visitor (custom or PR #73 default non-refundable notice) | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [ ] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | `payment-gaps.mjs` (PR #73), `frontend-polish.mjs`, `seo-and-a11y.mjs` | `BLOCKED` (owner must confirm default PR #73 policy or save institution-approved refund terms in `admin_settings`) |
| `error` (`app/error.tsx`) | Client error boundary recovery | `SECURITY-ENGINEER` & `FRONTEND-POLISH` | [x] | [ ] | [x] | [x] | [x] | [ ] | [ ] | [x] | [x] | `frontend-polish.mjs` (`<nav aria-label="Main">` + `<MenuToggle/>`), `security-hardening.mjs`, `qa-journeys.mjs` | `done (automated)` (unblocked by PR #81; no live Chrome trigger check) |
| `404` (`app/not-found.tsx`) | Missing course / unknown route | `SECURITY-ENGINEER`, `FRONTEND-POLISH`, `SEO-AND-A11Y` | [x] | [ ] | [x] | [x] | [ ] | [ ] | [x] | [x] | [x] | `workflows.mjs`, `security-hardening.mjs`, `frontend-polish.mjs`, `seo-and-a11y.mjs`, `qa-journeys.mjs` | `done (automated)` (also `after-does-not-exist-404-390-dark.png` screenshot in PR #83) |

---

### 2. Student Onboarding, Application, Checkout & Portal Pages

| Page / Route | Role / View | Owner Role | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | Covering Test(s) | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `/login` | Anonymous → Student sign-in / sign-up | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | `portal-login.mjs`, `native-student-auth.mjs`, `student-google-auth.mjs`, `wishlist.mjs`, `frontend-polish.mjs`, `seo-and-a11y.mjs` | `done (automated)` (PR #83 screenshot `after-login-390-dark.png`; Google OAuth live client ID/secret is ops env config) |
| `/login` | Anonymous → Staff sign-in (`?return_to=/staff`) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | [x] | `portal-login.mjs`, `native-student-auth.mjs`, `portals.mjs` | `done (automated)` |
| `/profile` | Authenticated Student / Faculty / Admin (account, photo, Google linking, GL Bajaj ID status) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | `portal-login.mjs`, `student-google-auth.mjs`, `profile.mjs`, `student-experience.mjs`, `seo-and-a11y.mjs` | `done (automated)` |
| `/profile/complete` | Student onboarding (first sign-up / edit profile + GL Bajaj ID) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | `college-id-onboarding.mjs`, `profile-prompts.mjs`, `profile-otp-notifications.mjs`, `launch-readiness-gaps.mjs`, `student-experience.mjs`, `seo-and-a11y.mjs` | `done (automated)` |
| `/profile/complete` | Faculty onboarding (`?role=faculty`) | `STUDENT-EXPERIENCE` (coord. `FACULTY-AND-CLASSES`) | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | [x] | `profile-prompts.mjs`, `faculty-auth.mjs`, `faculty-admin-verify.mjs`, `faculty-and-classes.mjs` | `done (automated)` |
| `/profile/verify` | Student email & mobile OTP verification | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | `profile-otp-notifications.mjs`, `security-hardening.mjs`, `seo-and-a11y.mjs` | `BLOCKED` (owner must configure `RESEND_API_KEY`, `OTP_EMAIL_FROM`, `TWILIO_*` for live OTP delivery) |
| `/apply` | Anonymous visitor (sign-in prompt) | `STUDENT-EXPERIENCE` | [x] | [x] | [ ] | [x] | [ ] | [ ] | [x] | [x] | [x] | `workflows.mjs`, `portals.mjs`, `frontend-polish.mjs`, `seo-and-a11y.mjs` | `done (automated)` |
| `/apply` | Authenticated student (application form, `Course ID` & `Batch ID`, `?course=...`) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [x] | [x] | [x] | [x] | [x] | `student-experience.mjs`, `intake.mjs`, `college-id-onboarding.mjs`, `seo-and-a11y.mjs`, `qa-journeys.mjs`, `qa-browser.mjs` | `done` |
| `/apply` | Applicant / Student (receipt, `Course ID`/`Batch ID`, wrong-mode warning `?ref=...`) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [x] | [x] | `enrollment-flow.mjs`, `c-course-payments.mjs`, `payments-production.mjs`, `student-experience.mjs`, `qa-journeys.mjs` | `done (automated)` |
| `/apply/billing` | Applicant / Student (Indian billing address + `Course ID`/`Batch ID` + consent) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | `enrollment-flow.mjs`, `c-course-payments.mjs`, `student-experience.mjs`, `security-hardening.mjs`, `seo-and-a11y.mjs`, `qa-journeys.mjs` | `done (automated)` |
| `/apply/payment` | Applicant / Student (Razorpay checkout, wrong-mode message, failure recovery + support links) | `PAYMENTS-ENGINEER` | [x] | [x] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | `enrollment-flow.mjs`, `c-course-payments.mjs`, `payments-production.mjs`, `seo-and-a11y.mjs`, `qa-journeys.mjs` | `BLOCKED` (owner live Razorpay rehearsal: `PAYMENTS_MODE=live`, `rzp_live_*`, public webhook, ₹1 real test) |
| `/application-status` | Public / unlinked recovery (`Course ID`/`Batch ID`, reference + 64-char code, rate-limited) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | `workflows.mjs`, `c-course-payments.mjs`, `student-experience.mjs`, `security-hardening.mjs`, `seo-and-a11y.mjs` | `done (automated)` |
| `/certificate` | Public verifier (valid `-B<N>-` / `YYMM-NN`, revoked state clarity, sample PDF) | `STUDENT-EXPERIENCE` | [x] | [ ] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | `admin-controls.mjs`, `launch-readiness-gaps.mjs`, `student-experience.mjs`, `seo-and-a11y.mjs`, `qa-journeys.mjs` | `done (automated)` |
| `/student` | Student — `overview` (metrics + active journey summary) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [x] | [x] | [x] | [x] | [x] | `portals.mjs`, `student-experience.mjs`, `frontend-polish.mjs`, `seo-and-a11y.mjs`, `qa-browser.mjs` | `done` |
| `/student` | Student — `courses` (enrolled list & 6-stage `CourseJourneyTimeline` `?view=courses&course=...`) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [x] | [x] | [x] | [x] | [x] | `portals.mjs`, `enrollment-flow.mjs`, `student-experience.mjs`, `seo-and-a11y.mjs`, `qa-journeys.mjs`, `qa-browser.mjs` | `done` |
| `/student` | Student — `applications`, `explore`, `wishlist`, `support` | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | `portals.mjs`, `wishlist.mjs`, `admin-controls.mjs`, `seo-and-a11y.mjs` | `done (automated)` |
| `/student/assessment` | Enrolled Student (Day 1–5 proctored MCQ test & review) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [x] | [x] | `admin-controls.mjs`, `student-experience.mjs`, `security-hardening.mjs`, `qa-journeys.mjs` | `done (automated)` (proctoring camera/fullscreen tested via API/SSR, not headless Chrome camera) |
| `/student/notifications` | Student (notifications feed & mark all read) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [ ] | [ ] | [x] | [x] | [x] | `profile-otp-notifications.mjs`, `seo-and-a11y.mjs` | `done (automated)` |
| `/wishlist` | Visitor / Student (redirect to `/student?view=wishlist`) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | [x] | `wishlist.mjs`, `seo-and-a11y.mjs` | `done (automated)` |

---

### 3. Faculty & Staff Portals

| Page / Route | Role / View | Owner Role | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | Covering Test(s) | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `/faculty/login` | Anonymous → Faculty sign-in / create account / verify email | `FACULTY-AND-CLASSES` | [x] | [x] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | `faculty-auth.mjs`, `faculty-admin-verify.mjs`, `faculty-and-classes.mjs`, `google-shared-client.mjs`, `seo-and-a11y.mjs` | `done (automated)` |
| `/faculty` | Signed-in Faculty (unverified / disabled / unlinked access guide) | `FACULTY-AND-CLASSES` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | [x] | `faculty-auth.mjs`, `faculty-admin-verify.mjs`, `faculty-and-classes.mjs` | `done (automated)` |
| `/faculty` | Active Faculty — `overview` | `FACULTY-AND-CLASSES` | [x] | [x] | [x] | [ ] | [ ] | [x] | [x] | [x] | [x] | `portals.mjs`, `faculty-and-classes.mjs`, `seo-and-a11y.mjs`, `qa-browser.mjs` | `done` |
| `/faculty` | Active Faculty — `teaching` (sessions, Webex links, slides lock/unlock, day tests, completion, roster) | `FACULTY-AND-CLASSES` | [x] | [x] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | `portals.mjs`, `faculty-and-classes.mjs`, `seo-and-a11y.mjs`, `qa-journeys.mjs` | `done (automated)` |
| `/faculty` | Active Faculty — `proposals` (5-day course submission, PDF upload, revision notes) | `FACULTY-AND-CLASSES` | [x] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | [x] | `portals.mjs`, `faculty-and-classes.mjs`, `seo-and-a11y.mjs`, `qa-browser.mjs` | `done` |
| `/faculty` | Active Faculty — `income` (batch earnings + `/faculty/payout-bank`) | `FACULTY-AND-CLASSES` | [x] | [x] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | `portals.mjs`, `faculty-payout-bank.mjs`, `faculty-and-classes.mjs`, `seo-and-a11y.mjs` | `done (automated)` (`FACULTY_PAYOUT_ENCRYPTION_KEY` required in prod bindings) |
| `/faculty` | Active Faculty — `guidelines` & `profile` (incl. WhatsApp reminder opt-in) | `FACULTY-AND-CLASSES` | [x] | [x] | [x] | [x] | [ ] | [ ] | [x] | [x] | [x] | `faculty-auth.mjs`, `faculty-and-classes.mjs`, `seo-and-a11y.mjs` (`profile`) | `done (automated)` |
| `/staff` | Non-staff denied + `admissions`, `academic`, `finance`, `reports` role-views | `FACULTY-AND-CLASSES` | [x] | [x] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | `portals.mjs`, `admin-controls.mjs`, `admin-ux-b.mjs`, `faculty-and-classes.mjs`, `seo-and-a11y.mjs` | `done (automated)` |

---

### 4. Admin Portal & Restricted Admin Routes

| Page / Route | Role / View | Owner Role | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | Covering Test(s) | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `/admin/login` | Anonymous → Admin Owner / Delegated Admin sign-in | `SECURITY-ENGINEER` | [x] | [x] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | `admin-login.mjs`, `google-shared-client.mjs`, `security-hardening.mjs`, `seo-and-a11y.mjs` | `done (automated)` |
| `/admin/security` | Admin Owner only (set/change password; non-owner blocked) | `SECURITY-ENGINEER` | [x] | [x] | [x] | [x] | [ ] | [ ] | [x] | [x] | [x] | `admin-login.mjs`, `portal-login.mjs`, `security-hardening.mjs`, `seo-and-a11y.mjs` | `done (automated)` |
| `/admin` | Non-admin denied + Overview (actionable queues, classes, tests, batch snapshot) | `ADMIN-UX-A` / `SECURITY-ENGINEER` | [x] | [x] | [x] | [x] | [x] | [x] | [x] | [x] | [x] | `admin-login.mjs`, `admin-launch-batch.mjs`, `security-hardening.mjs`, `frontend-polish.mjs`, `seo-and-a11y.mjs`, `qa-browser.mjs` | `done` |
| `/admin` (`section=courses&view=admissions`) | Admin — Open or close applications (`Faculty for this batch` dropdown) | `ADMIN-UX-A` | [x] | [x] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | `intake.mjs`, `admin-launch-batch.mjs`, `seo-and-a11y.mjs`, `qa-journeys.mjs` | `done (automated)` (owner must verify v128 faculty dropdown after live publish) |
| `/admin` (`section=courses&view=batch`) | Admin — Unified Launch a batch (fee/seats/deadline/live-only v128 faculty dropdown) & batch rules | `ADMIN-UX-A` | [x] | [x] | [x] | [x] | [x] | [x] | [x] | [x] | [x] | `admin-controls.mjs`, `admin-launch-batch.mjs`, `seo-and-a11y.mjs`, `qa-journeys.mjs`, `qa-browser.mjs` | `done` |
| `/admin` (`section=courses&view=syllabus` & `catalogue`) | Admin — Syllabus editor; publish/hide, auto Course IDs, bulk delete/restore with scope | `ADMIN-UX-A` | [x] | [x] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | `intake.mjs`, `admin-course-bulk.mjs`, `admin-launch-batch.mjs`, `frontend-polish.mjs`, `seo-and-a11y.mjs` | `done (automated)` |
| `/admin` (`section=classes`) | Admin — `schedule` (timetable, recordings, audited test reset, reminders) & `resources` (slides, CodeChef, Day 1–5 tests) | `ADMIN-UX-A` (coord. `FACULTY-AND-CLASSES`) | [x] | [x] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | `admin-controls.mjs`, `class-reminders.mjs`, `admin-launch-batch.mjs`, `security-hardening.mjs`, `seo-and-a11y.mjs` | `BLOCKED` (owner must configure `RESEND_API_KEY`, `REMINDER_EMAIL_FROM`, `WHATSAPP_*`, `REMINDER_JOB_SECRET` & 15-min cron for live reminders) |
| `/admin` (`section=students`) | Admin — `roster`, unified `applications` (review/payment/access + disabled-with-reason + learning/cert), `support` | `ADMIN-UX-B` | [x] | [x] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | `admin-controls.mjs`, `admin-students.mjs`, `admin-ux-b.mjs`, `launch-readiness-gaps.mjs`, `seo-and-a11y.mjs` | `done (automated)` |
| `/admin` (`section=finance`) | Admin — Finance overview, ledger, CSV export, batch reconciliation, offline payment, wrong-mode order reset | `ADMIN-UX-B` & `PAYMENTS-ENGINEER` | [x] | [x] | [x] | [x] | [x] | [x] | [x] | [x] | [x] | `admin-controls.mjs`, `payments-production.mjs`, `admin-ux-b.mjs`, `frontend-polish.mjs`, `seo-and-a11y.mjs`, `qa-journeys.mjs`, `qa-browser.mjs` | `done` |
| `/admin` (`section=faculty`, `staff`, `permissions`) | Admin — Faculty directory/proposals/assignments; Owner-only `payouts` reveal; Staff & Permissions | `ADMIN-UX-B` (coord. `FACULTY-AND-CLASSES`) | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [x] | [x] | `portals.mjs`, `faculty-payout-bank.mjs`, `faculty-and-classes.mjs`, `admin-controls.mjs`, `admin-ux-b.mjs`, `security-hardening.mjs` | `done (automated)` |
| `/admin` (`section=website`) | Admin — Content, banners, on-site messages, site-wide controls | `ADMIN-UX-B` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | [x] | `admin-controls.mjs`, `intake.mjs`, `workflows.mjs`, `admin-launch-batch.mjs` | `done (automated)` |
| `/admin` (`section=reports&view=summary` & `audit`) | Admin — Batch & fee reports; filtered change history & restore | `ADMIN-UX-B` | [x] | [x] | [x] | [x] | [ ] | [ ] | [x] | [x] | [x] | `admin-controls.mjs`, `admin-launch-batch.mjs`, `seo-and-a11y.mjs` | `done (automated)` |
| `/admin` (`section=reports&view=launch`) | Admin — Launch readiness green/red indicators (`PAYMENTS_MODE`, keys, secrets, policies, reminders, batches) | `PAYMENTS-ENGINEER` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [x] | [x] | `payments-production.mjs`, `admin-controls.mjs` | `BLOCKED` (shows live-mode/key/policy/reminder red indicators until owner populates live env & policies) |
| `/admin` (`section=reports&view=admins`) | Admin / Owner — Add delegated admins; Owner-only remove | `SECURITY-ENGINEER` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | [x] | `admin-login.mjs` | `done (automated)` |
| `/admin/college-ids` | Admin — GL Bajaj college ID queue (view R2 file, approve, reject, audit-logged) | `ADMIN-UX-B` | [x] | [x] | [x] | [x] | [x] | [ ] | [x] | [x] | [x] | `college-id-onboarding.mjs`, `launch-readiness-gaps.mjs`, `admin-ux-b.mjs`, `seo-and-a11y.mjs` | `done (automated)` |
| `/admin/students/delete` & `/bulk` | Admin — Single & bulk student permanent deletion (scope preview, protected-record block) | `ADMIN-UX-B` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [x] | [x] | `admin-student-delete.mjs`, `admin-student-bulk.mjs`, `admin-ux-b.mjs`, `seo-and-a11y.mjs` (`noindex`) | `done (automated)` |

---

## Known Unrun / Environment-Scoped Notes

- **Browser automation (`tests/qa-browser.mjs`):** `playwright` npm package is not installed; browser walkthroughs ran via installed headless Chrome + Node 24 WebSocket CDP across 11 core routes at `390x844` and `1280x800` (light & dark mode, 44 checks passing). Tablet (`768px`) was checked via `FRONTEND-POLISH` screenshots in PR `#83`, not in the automated `qa-browser.mjs` loop.
- **Owner-gated production blockers:**
  1. `app/ui.tsx` footer wording decision (`"Independently organised · Private review draft"` vs `"Short Course Studio · GL Bajaj CSAI & Career Development Centre"`).
  2. Official organiser `contact`, `phone`, `address`, `terms`, and `refund` copy in `admin_settings`.
  3. Live Razorpay activation (`PAYMENTS_MODE=live`, `rzp_live_*`, secrets, automatic capture, public webhook reachability, and ₹1 live test).
  4. Production email/SMS/WhatsApp/cron/encryption bindings (`RESEND_API_KEY`, `OTP_EMAIL_FROM`, `REMINDER_EMAIL_FROM`, `FACULTY_EMAIL_FROM`, `TWILIO_*`, `WHATSAPP_*`, `REMINDER_JOB_SECRET`, `FACULTY_PAYOUT_ENCRYPTION_KEY`, Google/GitHub OAuth credentials).
