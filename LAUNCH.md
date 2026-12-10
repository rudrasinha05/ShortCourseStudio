# GL Bajaj CSAI and Career Development Center (CDC) short-term course launch

> **Related docs:** [Course format & assessment guide](docs/short-course-format.md) · [Production checklist](docs/production-checklist.md) · [Workflow matrix](docs/workflow-matrix.md) · [Owner operations runbook](docs/owner-runbook.md) · [Repository overview](README.md)

- Regular tracks have five separate course cards each, with a five-day / 15-hour plan, individual batch, and application per card. Exclusive courses condense all five modules into one 15-hour course (three hours per day for five days) taught by one instructor, with one application and one fee (`₹2,500` default, configurable per batch in **Admin → Courses → Fees, deadlines & batches**).
- In `/admin`, use **Admin → Courses & batches → Fees, deadlines & batches** (`#launch-batch-form`) to launch or restore a batch in one unified form (schedule, delivery mode, fee, seats, deadline, live-only active faculty dropdown, and open-applications toggle with auto-suggested `<COURSE_ID>-<YYMM>-<NN>` batch keys and collision-safe auto `Course ID`s), or use **Open or close applications** (`Faculty for this batch` + schedule/status). Courses marked **Batch announcement soon** or **Applications closed** do not render an application form or accept new submissions. Existing applications and tracking remain intact. For an exclusive course without a default instructor, save an instructor in its banner settings (or assign an active faculty profile) before opening applications.
- The admin can filter student applications by course, batch, review state, or payment state, review them, and download the displayed page as CSV. An acceptance records the admin's decision; it does not collect a fee or send an email by itself.
- A submitted form gives the student a reference (`SCS-...`) and private tracking code. The student can use both on `/application-status` (or `/apply`) to recover status on another device, or link an older application to their signed-in Student Portal account. Do not share tracking codes.
- Featured batch banners are managed in **Admin → Website → Course banners** and rendered in the **Featured batches · Now opening** carousel on `/courses` (up to 5 slides). Public course cards, banners, and syllabus pages hide instructor names (`publicCourseTitle`) while internal faculty records keep them. Set a start time in IST or let it fall back to the first scheduled class; past batches disappear (except the launch C batch while intake remains open). The homepage (`/`) displays the hero, latest updates (notices), 5-day journey, programme overview, subject tracks, Popular courses rail, sample certificate preview, permitted student reviews, GL Bajaj at a glance, and connected platforms (CodeChef, Cisco Webex, GL Bajaj by default).
- Class scheduling is independent of the video platform. In **Admin → Classes → Timetable & recordings**, set Day 1–5 start/end times in IST and add live (e.g., Cisco Webex) and recording HTTPS links for the current batch. Under **Class resources and assignments**, add optional Day 1–5 resources, assignments, lecture slides (which unlock for students after that class ends), Day 1–5 proctored MCQ tests, and the Day 6 **Final assessment · CodeChef** HTTPS URL (`codechef.com` / `*.codechef.com`). Accept an application and grant class access explicitly (or enroll via verified payment / GL Bajaj fee waiver). Declining or moving out of Accepted clears access; closing applications does not remove access for enrolled students.
- Students open **My courses** in `/student` to view the unified 6-stage journey timeline (`Application → Payment → Class access → Day 1–5 classes/tests → CodeChef final assessment → Verifiable certificate`), join live classes, watch recordings, take Day 1–5 proctored tests (`/student/assessment`), open the CodeChef final assessment after all 5 classes finish, and view issued or revoked certificate status (`/certificate?id=...`). Configure video links as restricted to enrolled students on the provider itself; hiding a link on this site does not make a public link private.
- This Site remains private until its owner changes the audience. Review the organiser's contact, terms, and refund information before opening paid enrollment to outside students.
- Razorpay is optional. Do not put credentials in source or chat. When ready, configure `PAYMENTS_MODE=test` or `live`, matching `RAZORPAY_KEY_ID` (`rzp_test_*` for test, `rzp_live_*` for live), `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` as server bindings. Test keys must be rehearsed first, with `payment.captured` and `refund.processed` subscribed at `/api/payments/webhook`.
  - **Live vs. test safety:** Orders record `payment_order_mode` so test and live orders are never mixed. Test captures set `payment_state='test_paid'`, which counts as enrolled **only** while `PAYMENTS_MODE=test`; switching to `PAYMENTS_MODE=live` never turns a `test_paid` record into live class access (`enrolledSql()`). A verified capture in the matching mode enrolls the student automatically (accepts and grants class access, unless declined).
  - **GL Bajaj fee waiver:** GL Bajaj students who upload a college ID during `/profile/complete` and are approved at `/admin/college-ids` receive `payment_state='waived'` (`₹0`) and automatic acceptance + class access on subsequent applications. Replacing a college ID resets verification to `pending` until re-approved.
- `SITE_ADMIN_EMAIL` identifies the site's Admin Owner. D1 (`DB`) stores courses, applications, learning records, assessments, and settings; R2 (`BUCKET`) stores private GL Bajaj college IDs and faculty syllabus PDFs. Native links and forms handle the catalog, applications, tracking, admin editing, review, and CSV export.

## Role portals

- **`/student`**: Shows linked applications, enrolled courses, class timeline/links/recordings, Day 1–5 proctored tests, CodeChef final assessment, certificate links, course recommendations, wishlist, support requests, and notification/reminder preferences.
- **`/faculty`**: Opens for active faculty registered by the administrator in **Admin → Faculty → Directory & profiles**. Faculty submit a five-day course plan (optional syllabus PDF up to 2 MB stored privately in R2 or HTTPS link), mark assigned sessions complete, upload lecture slides, and view payouts/bank details (`/faculty/payout-bank`).
- **`/staff`**: Role-scoped workspace for staff assigned by email in **Admin → Permissions / Staff** (`admissions`, `academic`, `finance`, `reports`):
  - `admissions`: Review student applications and reply to student support requests.
  - `academic`: Record Day 1–5 attendance, scores (0–100), and results (`pending` / `passed` / `not_passed`) for enrolled students.
  - `finance`: Review unpaid applications and record independently verified offline payments.
  - `reports`: View batch totals for applications, enrollments, and verified fees.
- **`/admin`**: Restricted to the Admin Owner (`SITE_ADMIN_EMAIL`) and **delegated admins** added by exact Gmail / Google Workspace email in **Admin → Reports & access → Administrators**. Delegated admins sign in with Google at `/admin/login` and can manage courses, applications, staff, and other delegated admins, while only the Admin Owner can remove delegated admins, manage Admin security (`/admin/security`), or view/reveal faculty payout bank details (`/admin/payout-bank/reveal`).

## Enrollment controls

- Open **Admin → Courses → Open or close applications** (or **Fees, deadlines & batches**). Select a course and active batch, set its schedule, delivery mode, seat limit, deadline (IST), optional custom fee, and extra fields, then open, close, or return it to draft without editing the syllabus.
- **Admin → Website → Site-wide settings** pauses or resumes new applications globally, pauses online checkout globally, and sets an optional site-wide announcement banner. Pausing does not remove existing student access or change the hosted site's audience.
- The one-time C batch launch uses `SCS_INITIAL_C_BATCH_OPEN=1` in the hosted environment. It creates the opening record only if no `course_settings` row exists for `c-by-horesh-sir`; subsequent admin changes always take precedence.

## Homepage countdown and class reminders

- A published banner for an open batch in `/courses` shows a live countdown to the first scheduled class in IST. Set an exact start time under **Class schedule & recordings** (or **Course banners**). Pausing or closing applications hides the countdown at the next page load.
- The delivery job (`/jobs/class-reminders`) looks for classes starting within 24 hours. Recipients are students with accepted enrollment and class access (plus verified payment or waiver for C Programming), and active faculty assigned to the exact batch. Students and faculty manage WhatsApp opt-in in their portals.
- Configure email sender `REMINDER_EMAIL_FROM` (verified sender/domain) and secret `RESEND_API_KEY`. Configure WhatsApp Business settings `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_API_VERSION`, `WHATSAPP_TEMPLATE_NAME`, `WHATSAPP_TEMPLATE_LANGUAGE`, and secret `WHATSAPP_ACCESS_TOKEN`. The approved utility template body must take exactly three text parameters in order: course/batch/day, start time in IST, and the portal URL.
- Set a separate random `REMINDER_JOB_SECRET` of at least 32 characters. Configure a trusted scheduler to POST `/jobs/class-reminders` every 15 minutes with `Authorization: Bearer <REMINDER_JOB_SECRET>`. While the Site is access-gated, the caller also needs a valid Sites service access key in `OAI-Sites-Authorization`. Test with controlled recipients before enabling a live schedule.
- In **Admin → Classes → Timetable & recordings**, each batch shows sender configuration and delivery attempt counts (`accepted`, `failed`, `attempting`), deduplicated by batch, session date, recipient, role, and channel.

## Contact verification OTP and faculty payout encryption

- **Student contact OTP (`/profile/verify`, `/profile/otp/[action]`):**
  - Email OTP requires `RESEND_API_KEY` and `OTP_EMAIL_FROM` (falls back to `REMINDER_EMAIL_FROM` or `FACULTY_EMAIL_FROM`). Google-authenticated students already have verified email.
  - Mobile SMS OTP requires `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM`.
  - Codes are 6 digits, valid for 10 minutes, with a 45-second resend cooldown and a 5-attempt lock.
- **Faculty payout bank encryption (`/faculty/payout-bank`, `/admin/payout-bank/reveal`):**
  - Set `FACULTY_PAYOUT_ENCRYPTION_KEY` to a 64-character hexadecimal string (32-byte AES-GCM key). Without it, faculty cannot save payout bank details and the Admin Owner cannot decrypt/reveal them. Every Admin Owner reveal is written to `admin_audit`.

- **Launch readiness, exception queues, and wrong-mode resets (`/admin`):**
  - `/admin` Overview surfaces actionable queues (`Pending reviews`, `Upcoming classes`, `Payment exceptions`, `Support requests`), and **Students → Applications** renders a unified per-application view with explicit disabled-with-reason explanations.
  - **Reports & access → Launch readiness** renders real green/red indicators for `PAYMENTS_MODE=live`, `rzp_live_` key prefix, key secret, webhook secret, support contact, refund policy, terms & contact, open admissions, and class reminders.
  - **Finance → Payment ledger** flags wrong-mode orders and declined-paid refund-due exceptions; Admins (not Finance staff) can safely reset wrong-mode or stuck unpaid orders via `POST /admin/payments/reset` (blocked if `paid`, `test_paid`, `waived`, or `refunded`, and logged to `admin_audit`).
- **SEO, error handling, and security hardening:**
  - Public routes emit canonical, OpenGraph, and description metadata (`lib/seo.ts`), `/sitemap.xml` lists public routes + published courses, and `/robots.txt` + `noindex, nofollow` protect all private/auth/portal/checkout/status/cert routes.
  - `app/error.tsx` and `app/not-found.tsx` provide friendly recovery pages without leaking stack traces or secrets.
  - Mutating routes enforce `Origin` + `Sec-Fetch-Site` (`cross-site` and `same-site` rejected while preserving `Origin: null` + `same-origin`) and D1 rate limits (`lib/rate-limit.ts`).

## Billing, payment, and refund policy

- New web applications route to **Billing address** (`/apply/billing`), then **Course payment** (`/apply/payment`). Existing applicants can resume from `/apply?ref=...` or `/student?view=applications`. The billing form is currently for Indian addresses. Checkout offers UPI, debit/credit cards, net banking, and wallets as enabled by Razorpay.
- **Contact and legal pages (PR #73 note):** In **Admin → Website → Contact and policies**, configure support email, support phone, postal address (`/contact`), Terms & conditions (`/terms`), and Cancellation & refund policy (`/refund-policy`). Under PR #73 (`feat/refund-policy`), when no custom refund policy is saved in `admin_settings`, `/refund-policy` displays a default non-refundable notice (fees are non-refundable once paid and seat is confirmed, while duplicate charges or debited-but-unpaid payment issues are resolved and refunded to the original payment method through Razorpay within 5–7 working days). Before enabling live payments, review and publish your institution-approved refund terms in Admin → Website.

## Production payment handoff

1. Keep the site restricted for provider testing. Configure Razorpay test key ID (`rzp_test_...`), test key secret, webhook signing secret, and `PAYMENTS_MODE=test` in server bindings. Never commit credentials. Turn on automatic capture in Razorpay (**Settings → Payment capture**) and rehearse success, failure, and delayed capture (`Check payment status` / `/api/payments/reconcile`).
2. Confirm webhook reachability from Razorpay at `/api/payments/webhook` for `payment.captured` and `refund.processed`. An owner-only Site blocks anonymous callbacks at the hosting layer even if the app handler verifies signatures; choose a student-accessible audience or use a separately deployed signed relay before launch.
3. Verify the organiser support contact, postal address, Terms & conditions, and approved Cancellation & refund policy in **Admin → Website → Contact and policies**.
4. Use a separate staging deployment and database for provider test transactions. Test and live orders are not interchangeable (`payment_order_mode`), and `test_paid` applications never grant access in `PAYMENTS_MODE=live`. Real refunds are processed in the Razorpay Dashboard; `refund.processed` webhooks remove class access on full refunds.
5. In **Admin → Reports & access → Launch readiness**, confirm all checks, then sign in as a non-owner student to verify the end-to-end journey before sharing the site.

## Authentication across portals

### Shared vs. per-portal Google OAuth

`lib/google-client.ts` supports using a single Google OAuth **Web application** client across portals:

- `STUDENT_GOOGLE_CLIENT_ID` and `STUDENT_GOOGLE_CLIENT_SECRET` with authorized redirect URI `https://<host>/student/auth/google/callback` serve Student Google sign-in and also act as the fallback for Admin and Faculty when their own client pairs are unset (the student callback delegates to `/admin/auth/google/callback` or `/faculty/auth/google/callback` based on the portal's state cookie).
- Dedicated pairs remain supported when both values are set: `ADMIN_GOOGLE_CLIENT_ID` / `ADMIN_GOOGLE_CLIENT_SECRET` (callback `/admin/auth/google/callback`) and `FACULTY_GOOGLE_CLIENT_ID` / `FACULTY_GOOGLE_CLIENT_SECRET` (callback `/faculty/auth/google/callback`).

### Student native and Google sign-in

- Students sign up or sign in natively with username/email and password at `/login` (`/student/auth/*`) or with Google (`/student/auth/google/start`), then complete onboarding at `/profile/complete` (mobile number, college, programme, academic year, optional GL Bajaj college ID upload, and privacy consent) and contact OTP verification at `/profile/verify`.
- New Google users receive a student-only account and choose a custom username during onboarding. Existing native students should sign in with their password and link Google from `/profile`; matching email alone never auto-links accounts. Existing applications can be linked manually using reference + tracking code with the matching email.

### Faculty and Staff sign-in

- Faculty sign in at `/faculty/login` with password, Google (`FACULTY_GOOGLE_CLIENT_*` or shared student client), or GitHub (`FACULTY_GITHUB_CLIENT_ID` and `FACULTY_GITHUB_CLIENT_SECRET`, callback `/faculty/auth/github/callback`).
- Native password faculty accounts and non-authoritative Google emails require email verification (`RESEND_API_KEY` + `FACULTY_EMAIL_FROM`), plus an active profile in **Admin → Faculty → Directory & profiles** matching that verified email.
- Verified accounts whose email matches an active entry in **Admin → Staff** can open `/staff` with their assigned role (`admissions`, `academic`, `finance`, or `reports`).

### Admin sign-in

- Public Admin sign-in is at `/admin/login`. The Admin Owner (`SITE_ADMIN_EMAIL`) can sign in via Google, set a password under **Admin security** (`/admin/security`), or use the owner recovery entry when no admin password exists yet.
- Delegated admins added by email in **Admin → Reports & access → Administrators** sign in via Google at `/admin/login`. No public Admin registration exists.

### Role-by-role rehearsal

Use separate browser profiles to test Student, Faculty, Staff, and Admin accounts without turning a test student into the live owner:

1. **Student:** Sign up or sign in with Google, complete `/profile/complete`, test a course application, billing, and Razorpay rehearsal in test mode, and verify GL Bajaj college ID upload/review at `/admin/college-ids`.
2. **Faculty:** Use the email of an enabled faculty profile; check assigned batches, course proposals, slides/session completion, and payout bank submission (`/faculty/payout-bank`).
3. **Staff:** Assign a test account a role in Admin → Staff, open `/staff`, and confirm role isolation.
4. **Admin:** Confirm owner and delegated-admin login, application review, attendance/results/certificate issuance, `/certificate?id=...` verification, and that non-admins cannot access `/admin`.
