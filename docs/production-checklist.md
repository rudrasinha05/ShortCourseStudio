# Short Course Studio — Production Launch Checklist

Baseline repository snapshot: `origin/develop` (`d68bd88`, after Wave 1 PRs `#74` and `#73`, 30 `tests/*.mjs` suites).

> [!IMPORTANT]
> **Strict Proof Rule:** A criterion cell is marked `[x]` **only** when directly proven by a named automated test in `tests/*.mjs` on `origin/develop`. Criteria awaiting Round 2 implementation, browser QA, or accessibility/SEO verification remain `[ ]` with row status `pending` or `blocked`.

## Nine Production Criteria (`1..9`)

| # | Criterion | Definition |
|---|---|---|
| **1** | **Route & Rendering** | Route renders expected status (`200` or role redirect) with `force-dynamic` where per-request state applies (`app/`). |
| **2** | **Auth, Role & Ownership** | Server-side identity, role scoping (`student`, `faculty`, `staff`, `admin`, owner-only), and ownership checks enforced; unauthorized users denied. |
| **3** | **Core Workflow & State** | Primary reads/writes persist cleanly to D1 (`DB`) / R2 (`BUCKET`) with no dead UI controls. |
| **4** | **Validation, Error & Edge** | Malformed inputs, stale versions, origin/CSRF (`tests/null-origin.mjs`), empty states, and conflict/locked states handled cleanly. |
| **5** | **IDs, Business Rules & Privacy** | `Course ID` / `Batch ID` (`lib/ids.ts`), GL Bajaj `₹0` waiver, 5-day format, `PAYMENTS_MODE` test/live isolation, `publicCourseTitle` anonymity, and no tracking-code/secret leaks. |
| **6** | **UI Polish & Responsive** | Visual hierarchy, consistent tokens/spacing, desktop & mobile viewport behavior without overflow or clipping. |
| **7** | **Accessibility (A11y)** | Landmarks, heading order, form labels, `aria-current`/`role="alert"`/`role="status"`, keyboard focus, contrast. |
| **8** | **SEO & Metadata** | Accurate `<title>` / `description`, `robots: noindex` on private/auth/checkout/portal pages, plain `<a>` navigation (`tests/no-client-links.mjs`). |
| **9** | **Test & Gate Coverage** | Dedicated automated coverage in `tests/*.mjs` passes under `npx tsc --noEmit`, `npm run build`, `npm run lint`, and `node --test`. |

## Coordinator Owner Roles

- `FRONTEND-POLISH` & `SEO-AND-A11Y`: Public, legal, static, and error pages (`/`, `/about`, `/courses`, `/courses/[slug]`, `/faculty-courses/[slug]`, `/faq`, `/help`, `/contact`, `/guidelines/students`, `/terms`, `/privacy`, `/refund-policy`, `error`, `404`), plus shared layout polish/a11y.
- `STUDENT-EXPERIENCE`: `/apply`, `/apply/billing`, `/application-status`, `/certificate`, `/login`, `/profile*`, `/student*`, `/wishlist`.
- `PAYMENTS-ENGINEER`: `/apply/payment`, payment APIs/resets, and `/admin` Launch readiness + Finance payment checks.
- `FACULTY-AND-CLASSES`: `/faculty`, `/faculty/login`, `/staff`, and `/faculty-courses/[slug]` (shared with `FRONTEND-POLISH` & `SEO-AND-A11Y`).
- `ADMIN-UX-A`: `/admin` Overview, Courses & batches (`admissions`, `batch`, `syllabus`, `catalogue`), and Classes (`schedule`, `resources`).
- `ADMIN-UX-B`: `/admin` Students (`roster`, `applications`, `support`), Finance, Faculty (`directory`, `proposals`, `assignments`, `payouts`), Staff, Permissions, Website, Reports (`summary`, `audit`), `/admin/college-ids`, `/admin/students/delete*`.
- `SECURITY-ENGINEER`: `/admin/login`, `/admin/security`, and `/admin` Administrators (`?section=reports&view=admins`).

---

## Page & Role-View Matrix

### 1. Public, Catalogue & Legal Pages

| Page / Route | Role / View | Owner Role | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | Covering Test(s) | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `/` | Public visitor / signed-in student | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `workflows.mjs`, `started-batch.mjs`, `wishlist.mjs`, `no-client-links.mjs` | `pending` (Round 2 polish/a11y/SEO + footer decision) |
| `/about` | Public visitor | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [ ] | [x] | [ ] | [x] | [ ] | [ ] | [ ] | [x] | `workflows.mjs`, `payment-gaps.mjs`, `no-client-links.mjs` | `pending` |
| `/courses` | Public visitor / student (carousel + catalogue) | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `workflows.mjs`, `started-batch.mjs`, `wishlist.mjs`, `no-client-links.mjs` | `pending` |
| `/courses/[slug]` | Public visitor / student (regular, exclusive, C day plan) | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `workflows.mjs`, `intake.mjs`, `wishlist.mjs`, `admin-course-bulk.mjs`, `no-client-links.mjs` | `pending` |
| `/faculty-courses/[slug]` | Public visitor (approved faculty template) | `FRONTEND-POLISH`, `SEO-AND-A11Y`, `FACULTY-AND-CLASSES` | [x] | [ ] | [ ] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `workflows.mjs` (`not-a-template` 404), `no-client-links.mjs` | `pending` (no positive template render test yet) |
| `/faq` | Public visitor | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [ ] | [x] | [ ] | [x] | [ ] | [ ] | [ ] | [x] | `workflows.mjs`, `no-client-links.mjs` | `pending` |
| `/help` | Public visitor / student | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [ ] | [x] | [ ] | [ ] | [ ] | [ ] | [ ] | [x] | `workflows.mjs`, `portals.mjs`, `native-student-auth.mjs`, `no-client-links.mjs` | `pending` |
| `/contact` | Public visitor | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [ ] | [x] | [ ] | [x] | [ ] | [ ] | [ ] | [x] | `payment-gaps.mjs`, `no-client-links.mjs` | `pending` (organiser contact/phone/address populated in `admin_settings` at ops setup) |
| `/guidelines/students` | Public visitor / student | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | `no-client-links.mjs` (static link check only; no route GET test) | `pending` |
| `/terms` | Public visitor | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [ ] | [x] | [ ] | [x] | [ ] | [ ] | [ ] | [x] | `payment-gaps.mjs`, `no-client-links.mjs` | `pending` |
| `/privacy` | Public visitor | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [ ] | [x] | [ ] | [x] | [ ] | [ ] | [ ] | [x] | `payment-gaps.mjs`, `no-client-links.mjs` | `pending` |
| `/refund-policy` | Public visitor (custom or PR #73 default non-refundable notice) | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [ ] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `payment-gaps.mjs` (PR #73), `no-client-links.mjs` | `pending` |
| `error` (`app/error.tsx`) | Unhandled runtime error boundary | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | None (`app/error.tsx` does not exist in `app/`) | `blocked` (missing `app/error.tsx` boundary) |
| `404` (`app/not-found.tsx`) | Missing course / unknown route | `FRONTEND-POLISH` & `SEO-AND-A11Y` | [x] | [ ] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `workflows.mjs` (`/courses/does-not-exist`, `/faculty-courses/not-a-template`), `no-client-links.mjs` | `pending` |

---

### 2. Student Onboarding, Application, Checkout & Portal Pages

| Page / Route | Role / View | Owner Role | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | Covering Test(s) | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `/login` | Anonymous → Student sign-in / sign-up | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `portal-login.mjs`, `native-student-auth.mjs`, `student-google-auth.mjs`, `wishlist.mjs`, `no-client-links.mjs` | `pending` |
| `/login` | Anonymous → Staff sign-in (`?return_to=/staff`) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `portal-login.mjs`, `native-student-auth.mjs`, `portals.mjs` | `pending` |
| `/profile` | Authenticated Student / Faculty / Admin (account & Google linking) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `portal-login.mjs`, `native-student-auth.mjs`, `student-google-auth.mjs`, `profile.mjs` | `pending` |
| `/profile/complete` | Student onboarding (first sign-up / edit profile + GL Bajaj ID) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `college-id-onboarding.mjs`, `profile-prompts.mjs`, `profile-otp-notifications.mjs`, `launch-readiness-gaps.mjs`, `student-google-auth.mjs` | `pending` |
| `/profile/complete` | Faculty onboarding (`?role=faculty`) | `STUDENT-EXPERIENCE` (coord. `FACULTY-AND-CLASSES`) | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `profile-prompts.mjs`, `faculty-auth.mjs`, `faculty-admin-verify.mjs` | `pending` |
| `/profile/verify` | Student email & mobile OTP verification | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `profile-otp-notifications.mjs`, `no-client-links.mjs` | `pending` |
| `/apply` | Anonymous visitor (sign-in prompt) | `STUDENT-EXPERIENCE` | [x] | [x] | [ ] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `workflows.mjs`, `portals.mjs` | `pending` |
| `/apply` | Authenticated student (application form, `?course=...`) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `enrollment-flow.mjs`, `intake.mjs`, `workflows.mjs`, `college-id-onboarding.mjs`, `admin-controls.mjs` | `pending` (Round 2 `Course ID` & `Batch ID` display) |
| `/apply` | Applicant / Student (receipt & status `?ref=...`) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `enrollment-flow.mjs`, `c-course-payments.mjs`, `payment-gaps.mjs`, `college-id-onboarding.mjs`, `portals.mjs` | `pending` (Round 2 `Course ID`/`Batch ID` + wrong-mode notice) |
| `/apply/billing` | Applicant / Student (Indian billing address + consent) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `enrollment-flow.mjs`, `c-course-payments.mjs`, `intake.mjs`, `workflows.mjs`, `admin-controls.mjs` | `pending` |
| `/apply/payment` | Applicant / Student (Razorpay checkout + `Check payment status`) | `PAYMENTS-ENGINEER` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `enrollment-flow.mjs`, `c-course-payments.mjs` | `pending` (Round 2 wrong-mode UX + failure recovery links + `payments-production.mjs`) |
| `/application-status` | Public / unlinked recovery (reference + 64-char code) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `workflows.mjs`, `c-course-payments.mjs`, `admin-controls.mjs` | `pending` (Round 2 `Course ID` & `Batch ID` lookup view) |
| `/certificate` | Public verifier (certificate lookup by `?id=...` + sample PDF) | `STUDENT-EXPERIENCE` | [x] | [ ] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `admin-controls.mjs`, `launch-readiness-gaps.mjs` (`-B<N>-` & `YYMM-NN` breakdown) | `pending` (Round 2 revoked state clarity + `student-experience.mjs`) |
| `/student` | Student — `overview` | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `portals.mjs`, `native-student-auth.mjs`, `student-google-auth.mjs`, `college-id-onboarding.mjs` | `pending` |
| `/student` | Student — `courses` (enrolled list & single-course timeline `?view=courses&course=...`) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `portals.mjs`, `enrollment-flow.mjs`, `admin-controls.mjs`, `college-id-onboarding.mjs` | `pending` (Round 2 unified timeline polish + `student-experience.mjs`) |
| `/student` | Student — `applications` (linked & claim form) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `portals.mjs`, `enrollment-flow.mjs`, `native-student-auth.mjs` | `pending` |
| `/student` | Student — `explore` (learning preferences + recommendations) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `portals.mjs`, `admin-controls.mjs` | `pending` |
| `/student` | Student — `wishlist` | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `wishlist.mjs`, `portals.mjs`, `native-student-auth.mjs`, `student-google-auth.mjs` | `pending` |
| `/student` | Student — `support` (support tickets + WhatsApp reminder opt-in) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `admin-controls.mjs` | `pending` |
| `/student/assessment` | Enrolled Student (Day 1–5 proctored MCQ test & review) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `admin-controls.mjs` (unlock after class end, 3 violations terminate, single attempt, review) | `pending` |
| `/student/notifications` | Student (notifications feed & mark all read) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `profile-otp-notifications.mjs` | `pending` |
| `/wishlist` | Visitor / Student (redirect to `/student?view=wishlist`) | `STUDENT-EXPERIENCE` | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [ ] | [x] | `wishlist.mjs` | `pending` |

---

### 3. Faculty & Staff Portals

| Page / Route | Role / View | Owner Role | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | Covering Test(s) | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `/faculty/login` | Anonymous → Faculty sign-in / create account / verify email | `FACULTY-AND-CLASSES` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `faculty-auth.mjs`, `faculty-admin-verify.mjs`, `google-shared-client.mjs`, `portal-login.mjs` | `pending` |
| `/faculty` | Signed-in Faculty (unverified / no active profile access guide) | `FACULTY-AND-CLASSES` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `faculty-auth.mjs`, `faculty-admin-verify.mjs` | `pending` |
| `/faculty` | Active Faculty — `overview` | `FACULTY-AND-CLASSES` | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [ ] | [x] | `portals.mjs`, `faculty-auth.mjs`, `faculty-admin-verify.mjs` | `pending` |
| `/faculty` | Active Faculty — `teaching` (sessions, links, slides, day tests, completion) | `FACULTY-AND-CLASSES` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `portals.mjs`, `faculty-auth.mjs` | `pending` |
| `/faculty` | Active Faculty — `proposals` (5-day course submission + PDF upload) | `FACULTY-AND-CLASSES` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `portals.mjs` | `pending` |
| `/faculty` | Active Faculty — `income` (batch earnings + `/faculty/payout-bank`) | `FACULTY-AND-CLASSES` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `portals.mjs`, `faculty-auth.mjs`, `faculty-payout-bank.mjs` | `pending` |
| `/faculty` | Active Faculty — `guidelines` & `profile` (incl. WhatsApp reminder opt-in) | `FACULTY-AND-CLASSES` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `faculty-auth.mjs` | `pending` |
| `/staff` | Non-staff user (access denied) | `FACULTY-AND-CLASSES` | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [x] | `portals.mjs`, `native-student-auth.mjs` | `pending` |
| `/staff` | Staff — `admissions` (review applications + reply to support requests) | `FACULTY-AND-CLASSES` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `portals.mjs`, `admin-controls.mjs` | `pending` |
| `/staff` | Staff — `academic` (record attendance, scores, results for class-access students) | `FACULTY-AND-CLASSES` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `portals.mjs` | `pending` |
| `/staff` | Staff — `finance` (ledger, batch reconciliation, offline payment recording) | `FACULTY-AND-CLASSES` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `admin-controls.mjs` | `pending` |
| `/staff` | Staff — `reports` (batch totals) | `FACULTY-AND-CLASSES` | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [ ] | [x] | `portals.mjs` | `pending` |

---

### 4. Admin Portal & Restricted Admin Routes

| Page / Route | Role / View | Owner Role | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | Covering Test(s) | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `/admin/login` | Anonymous → Admin Owner / Delegated Admin sign-in | `SECURITY-ENGINEER` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `admin-login.mjs`, `google-shared-client.mjs`, `portal-login.mjs` | `pending` |
| `/admin/security` | Admin Owner only (set/change password; non-owner blocked) | `SECURITY-ENGINEER` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `admin-login.mjs`, `portal-login.mjs` | `pending` |
| `/admin` | Non-admin user (access denied) | `SECURITY-ENGINEER` / `ADMIN-UX-A` | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [x] | `admin-login.mjs`, `portal-login.mjs`, `portals.mjs` | `pending` |
| `/admin` (`section=overview`) | Admin — Overview (metrics, attention queues, classes, tests, batch snapshot) | `ADMIN-UX-A` | [x] | [x] | [x] | [ ] | [x] | [ ] | [ ] | [ ] | [x] | `admin-controls.mjs`, `portals.mjs`, `admin-login.mjs` | `pending` (Round 2 actionable queue links + `admin-launch-batch.mjs`) |
| `/admin` (`section=courses&view=admissions`) | Admin — Open or close applications (incl. `Faculty for this batch`) | `ADMIN-UX-A` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `intake.mjs` | `pending` (Round 2 unified launch flow + v128 faculty dropdown tests) |
| `/admin` (`section=courses&view=batch`) | Admin — Fees, deadlines, batch switch & history | `ADMIN-UX-A` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `admin-controls.mjs`, `launch-readiness-gaps.mjs` | `pending` (Round 2 unified launch batch form + Course IDs) |
| `/admin` (`section=courses&view=syllabus`) | Admin — Course details & 5-day syllabus editor | `ADMIN-UX-A` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `intake.mjs`, `workflows.mjs`, `portals.mjs` | `pending` |
| `/admin` (`section=courses&view=catalogue`) | Admin — Publish, hide, create draft, bulk delete/restore courses | `ADMIN-UX-A` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `admin-course-bulk.mjs`, `admin-controls.mjs` | `pending` |
| `/admin` (`section=classes&view=schedule`) | Admin — Timetable, recordings, test reset, reminder status | `ADMIN-UX-A` (coord. `FACULTY-AND-CLASSES`) | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `admin-controls.mjs`, `class-reminders.mjs`, `workflows.mjs` | `pending` |
| `/admin` (`section=classes&view=resources`) | Admin — Resources, slides, CodeChef final URL, Day 1–5 tests | `ADMIN-UX-A` (coord. `FACULTY-AND-CLASSES`) | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `admin-controls.mjs` | `pending` |
| `/admin` (`section=students&view=roster`) | Admin — Student directory, student profile, bulk delete entry | `ADMIN-UX-B` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `enrollment-flow.mjs`, `admin-student-delete.mjs`, `admin-student-bulk.mjs` | `pending` |
| `/admin` (`section=students&view=applications`) | Admin — Applications filter, CSV export, review, class access, learning, cert | `ADMIN-UX-B` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `admin-controls.mjs`, `admin-students.mjs`, `launch-readiness-gaps.mjs`, `workflows.mjs` | `pending` |
| `/admin` (`section=students&view=support`) | Admin — Support requests & replies | `ADMIN-UX-B` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `admin-controls.mjs` | `pending` |
| `/admin` (`section=finance`) | Admin — Finance overview, ledger, CSV export, batch reconciliation, offline pay | `ADMIN-UX-B` (coord. `PAYMENTS-ENGINEER`) | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `admin-controls.mjs` | `pending` (Round 2 wrong-mode order reset UI/endpoint) |
| `/admin` (`section=faculty`) | Admin — Directory, proposals, assignments; Owner-only `payouts` | `ADMIN-UX-B` (coord. `FACULTY-AND-CLASSES`) | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `portals.mjs`, `faculty-payout-bank.mjs`, `faculty-admin-verify.mjs` | `pending` |
| `/admin` (`section=staff` & `section=permissions`) | Admin — Staff directory & unified Faculty/Staff permissions | `ADMIN-UX-B` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `admin-controls.mjs`, `faculty-admin-verify.mjs` | `pending` |
| `/admin` (`section=website`) | Admin — Content, banners, on-site messages, site-wide controls | `ADMIN-UX-B` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `admin-controls.mjs`, `intake.mjs`, `workflows.mjs` | `pending` |
| `/admin` (`section=reports&view=summary` & `audit`) | Admin — Batch & fee reports; filtered change history & restore | `ADMIN-UX-B` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `admin-controls.mjs`, `enrollment-flow.mjs` | `pending` |
| `/admin` (`section=reports&view=launch`) | Admin — Launch readiness payment, webhook, policy & batch checks | `PAYMENTS-ENGINEER` | [x] | [x] | [ ] | [ ] | [x] | [ ] | [ ] | [ ] | [x] | `admin-controls.mjs` | `pending` (Round 2 green/red status indicators) |
| `/admin` (`section=reports&view=admins`) | Admin / Owner — Add delegated admins; Owner-only remove | `SECURITY-ENGINEER` | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [ ] | [x] | `admin-login.mjs` | `pending` |
| `/admin/college-ids` | Admin — GL Bajaj college ID queue (view R2 file, approve, reject) | `ADMIN-UX-B` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `college-id-onboarding.mjs`, `launch-readiness-gaps.mjs` | `pending` |
| `/admin/students/delete` | Admin — Single student permanent deletion (protected-record block) | `ADMIN-UX-B` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `admin-student-delete.mjs` | `pending` |
| `/admin/students/delete/bulk` | Admin — Bulk student permanent deletion (up to 50, skips protected) | `ADMIN-UX-B` | [x] | [x] | [x] | [x] | [x] | [ ] | [ ] | [ ] | [x] | `admin-student-bulk.mjs` | `pending` |
