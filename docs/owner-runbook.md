# Short Course Studio — Owner Operations Runbook

This runbook is the day-to-day operational guide for the **Admin Owner** (`SITE_ADMIN_EMAIL`) and authorised administrators running Short Course Studio in production. See also [LAUNCH.md](../LAUNCH.md), [production-checklist.md](production-checklist.md), [workflow-matrix.md](workflow-matrix.md), and [short-course-format.md](short-course-format.md).

---

## 1. Daily Admin Tasks

Open `/admin` (Overview) at the start and end of each day during an active cohort:

1. **Triage Overview queues (`/admin`):**
   - **Actionable queues (`Pending reviews`, `Upcoming classes`, `Payment exceptions`, `Support requests`):** Click any queue card on `/admin` Overview to jump straight to the filtered view.
   - **Awaiting review (`review=pending`):** Review new applications in **Admin → Students → Applications** (unified per-application view showing review, payment, class access, allowed next actions, and disabled-with-reason explanations). Remember: verified online payments and verified GL Bajaj `waived` applications auto-accept and grant class access; `c-by-horesh-sir` requires verified payment or `waived` before class access can be toggled.
   - **GL Bajaj College ID queue (`/admin/college-ids`):** Inspect each uploaded institutional ID (`View private college ID`), verify enrollment against trusted GL Bajaj records, and click **Approve verified ID** or **Reject ID**. Approved IDs waive fees (`₹0`, `waived`) on **subsequent** applications.
   - **Open support requests (`/admin?section=students&view=support`):** Reply to student corrections, payment queries, and refund requests. Never ask students for their private 64-character tracking code, card number, or UPI PIN.
   - **Faculty course proposals (`/admin?section=faculty&view=proposals`):** Approve, request revisions, or decline submitted 5-day syllabi.
   - **Upcoming classes without meeting links / tests (`/admin?section=classes`):** Ensure every session in the next 7 days has IST start/end times, restricted Cisco Webex live links, and configured Day 1–5 proctored tests before class begins.
2. **During and after daily sessions (Days 1–5):**
   - Confirm faculty marked the day complete in `/faculty` (or check **Admin → Classes → Timetable & recordings → Batch progress**), unlocking that day's lecture slides and Day `N` proctored test.
   - Add HTTPS recording (`replay_url`) links after each session.
   - Record/verify attendance checkboxes, overall score (`0–100`), and final result (`passed` / `not_passed`) in **Applications** (or delegate to `academic` staff on `/staff`).
   - Issue sequential `SCS-...` certificates for `passed` students and verify one at `/certificate?id=<CERT_ID>`.
3. **Audit trail (`/admin?section=reports&view=audit`):**
   - Spot-check recent admin changes and use **Restore settings before this change** if website content or notice templates were edited in error.

---

## 2. Launching a New Batch

1. **Ensure course visibility and instructor readiness:**
   - In **Admin → Courses & batches → Publish or hide courses**, confirm the target course is `Published · listed`.
   - For any **Exclusive** course (`exclusive: true`, such as `c-by-horesh-sir` or a track intensive), ensure an instructor is saved in **Admin → Website → Course banners** (or assigned via an active faculty profile) before opening applications.
   - Do **not** open applications on individual C day slugs (`c-programming-*` day plans); always launch on the full course (`c-by-horesh-sir`).
2. **Create or switch to the new batch using the unified Launch a batch form:**
   - Open **Admin → Courses & batches → Fees, deadlines & batches** (`#launch-batch-form`).
   - Close the prior batch first if still open, verify the auto-assigned **Course ID** (`lib/ids.ts`), and create a new draft batch (suggested format `<COURSE_ID>-<YYMM>-<NN>`, e.g., `dds-2701-01`). Previous applications and student access remain isolated on their original batch.
   - Directly inside **Launch a batch**, set:
     - **Schedule & delivery** (IST start date/time and delivery mode / venue),
     - **Fee, seats & deadline** (Course fee in ₹ or blank for `₹2,500` default, seat limit, IST deadline, and online checkout pause toggle),
     - **Faculty & admissions** using the live-only active faculty dropdown (**v128 faculty dropdown**, `name="faculty"` — lists active faculty only), and choose either **Save as draft** or **Announce batch and open applications** (live `LaunchBatchChecklist` validates readiness before submit).
   - *(Backward-compatible admissions editor)* You can also adjust schedule, delivery mode, **Faculty for this batch**, and application status anytime in **Admin → Courses & batches → Open or close applications** (`intake-panel.tsx`), or tweak existing batch rules in **Edit current batch rules** (`/forms/admin/control/batch-rules`).
4. **Configure timetable, materials, and promotional banner:**
   - In **Admin → Classes → Timetable & recordings**, set Day 1–5 IST `Starts` / `Ends` and live Cisco Webex links.
   - In **Admin → Classes → Resources & assignments**, add Day 1–5 resources, assignments, slides, Day 1–5 MCQ tests, and the Day 6 **Final assessment · CodeChef** HTTPS URL (`codechef.com` / `*.codechef.com`).
   - In **Admin → Website → Course banners**, enable the banner if you want it featured in the `/courses` **Featured batches · Now opening** carousel with an IST countdown.
5. **Post-publish faculty dropdown check (CRITICAL):**
   - Immediately after publishing the batch, reload **both** `/admin?section=courses&view=batch&course=<slug>` (checking the live-only **v128 faculty dropdown** / current batch summary), `/admin?section=courses&view=admissions&course=<slug>` (checking **Faculty for this batch**), and `/admin?section=faculty&view=assignments`, and confirm the active faculty member is shown as assigned for `<slug>` + `<batch>`.
   - Verify the public course page (`/courses/<slug>`) hides the instructor's name (`publicCourseTitle`, including in wishlist button labels) while showing the open registration status, `Course ID`/`Batch ID` on `/apply`, fee, and schedule.

---

## 3. Handling a Refund via Razorpay Dashboard + Reconciliation

Short Course Studio never initiates refunds from the app UI; real refunds are always executed in the **Razorpay Dashboard** and synced back via the `refund.processed` webhook.

1. **Review the student request:**
   - Open the application in **Admin → Students → Applications** (or `/admin?section=finance&view=finance-ledger`) and verify the `order_id`, `payment_id`, `amount`, and `payment_state` (`paid`).
   - Check your published `/refund-policy` rules (custom terms in `admin_settings` or the default non-refundable / duplicate-or-debited-unpaid resolution policy from PR #73).
2. **Issue the refund in Razorpay Dashboard:**
   - Log in to the Razorpay Dashboard (ensure you are in **Live** mode for real payments, **Test** mode for staging tests), locate the `pay_...` Payment ID, and click **Issue Refund** (Full or Partial).
   - If you also decline the application in Admin before or after initiating the refund, note the Admin notice (`reviewed-refund`): declining alone does **not** return money in Razorpay.
3. **Verify webhook reconciliation (`POST /api/payments/webhook`):**
   - Confirm `refund.processed` is subscribed in Razorpay (**Developers → Webhooks**) pointing to `https://<host>/api/payments/webhook`.
   - **Full refund (`refund.amount >= application.amount`):** The webhook calls `markRefunded()`, sets `payment_state = 'refunded'`, sets `class_access = 0` (ending access), and logs `razorpay webhook · full refund recorded; class access removed` to `admin_audit`.
   - **Partial refund (`refund.amount < application.amount`):** The webhook preserves enrollment and logs `razorpay webhook · partial refund of <amount> paise; access unchanged` to `admin_audit`.
4. **Post-refund check:**
   - Open **Admin → Finance → Payment ledger** and **Admin → Reports & access → Change history** to verify the status shows **Refunded** and the student's **Student Portal → My courses** no longer grants access (for full refunds).
   - Inform the student via their **Support request** thread (banks typically credit within 5–7 working days).

---

## 4. Handling a Payment Exception / Wrong-Mode Order Reset

### A. Debited / Delayed Capture ("Paid on bank/UPI, still shows Unpaid")

1. Have the student click **Check payment status** on `/apply?ref=<ID>` or `/apply/payment?ref=<ID>` (calls `POST /api/payments/reconcile`).
   - If Razorpay reports `captured`, the student is enrolled immediately.
   - If Razorpay reports `authorized` (not captured), advise the student **not** to pay again—Razorpay automatically refunds uncaptured authorized payments, or you can inspect/capture it in Razorpay Dashboard if automatic capture was off.
2. Check **Admin → Finance → Payment reconciliation** (`Online orders awaiting payment` filter) and **Admin → Reports & access → Change history** for any `razorpay webhook` entries (`unmatched captured payment ...` or `captured payment ... could not be applied`).
3. If the student paid via an independently verified institutional/offline transfer instead of Razorpay, open **Record verified offline payment** in **Finance → Payment ledger** or **Applications** (`/forms/admin/control/offline-payment`), enter the verified bank/receipt reference and exact amount in rupees, and save. Never record an unverified payment.

### B. Wrong-Mode Orders (`payment_order_mode` Mismatch)

Every Razorpay order stores `payment_order_mode` (`'test'` or `'live'`), and `enrolledSql()` strictly isolates test transactions (`test_paid`) from live enrollment (`PAYMENTS_MODE=live`):

- **`test_paid` application after switching to live:** A `test_paid` record **never** grants live class access when `PAYMENTS_MODE=live`. The student must submit a fresh live application (or pay on a live order) rather than treating a test receipt as real enrollment.
- **Unpaid order created in the wrong mode (`order_id` exists with `payment_order_mode !== currentMode`):**
  - `/api/payments/order` and `/api/payments/reconcile` block checkout with `409`, and both `/apply?ref=...` and `/apply/payment?ref=...` show the student a clear wrong-mode message with recovery/support links (`/contact`, `/help`).
  - **Resolution:** Inspect the order in Razorpay (**Test** vs **Live** mode). Once confirmed unpaid/unused, open **Admin → Finance → Payment ledger** (or filter `financeCheck=wrong-mode` / `refund-due` for declined paid refunds) and use the admin-only **Reset payment order** action (`POST /admin/payments/reset`). It atomically clears `order_id` and `payment_order_mode` (keeping `amount` intact) for `unpaid` records with no `payment_id`, writes an `admin_audit` entry (`reset wrong-mode payment order (...)` or `reset unpaid payment order`), and is strictly blocked (`409`) for `paid`, `test_paid`, `waived`, or `refunded` records (and blocked `403` for non-admin Finance staff). The student can then retry payment cleanly in the active mode.

---

## 5. Post-Publish Verification Checklist

Run this checklist after every production deploy or batch launch before sharing the URL with students:

- [ ] **Launch readiness (`/admin?section=reports&view=launch`):** Confirm all green/red indicators (`data-status="green"`) are green: `PAYMENTS_MODE=live`, `rzp_live_` key prefix, key secret set, webhook secret set, support contact present, refund policy present, terms & contact page published, open admissions > 0, and class reminders configured.
- [ ] **Live ₹1 payment rehearsal & webhook reachability:** Verify Razorpay can reach `https://<host>/api/payments/webhook` without being blocked by private-site/owner-only hosting access controls, send a test event for `payment.captured` and `refund.processed`, and perform a real ₹1 live rehearsal once `PAYMENTS_MODE=live` is enabled.
- [ ] **Open batch & v128 faculty dropdown check:** Open `/admin?section=courses&view=admissions&course=<slug>` and verify the live-only **v128 faculty dropdown** and **Faculty for this batch** reflect the published batch's active instructor.
- [ ] **Public anonymity & rendering:** Open `/`, `/courses`, and `/courses/<slug>` in an incognito browser; confirm instructor names are hidden (`publicCourseTitle`), the `/courses` featured carousel shows the open batch with IST countdown, and `/contact`, `/terms`, `/refund-policy`, `/privacy` render institution-approved copy.
- [ ] **Non-owner Student E2E rehearsal:** Sign in with a separate non-owner student browser profile, verify `/profile/complete` (including optional GL Bajaj ID upload/review at `/admin/college-ids`), check `/apply` → `/apply/billing` → `/apply/payment`, and confirm `/admin` returns access denied for that student.
- [ ] **Certificate verification:** Check `/certificate?id=<TEST_OR_ISSUED_ID>` shows the expected breakdown (`Course ID` / `Batch ID`) and revoked certificates are rejected.
- [ ] **Class reminders scheduler:** Confirm external cron calls `POST /jobs/class-reminders` every 15 minutes with `Authorization: Bearer <REMINDER_JOB_SECRET>` (and `OAI-Sites-Authorization` if gated) and check attempt counts in **Admin → Classes**.
- [ ] **Secrets hygiene:** Confirm zero credentials (`RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `FACULTY_PAYOUT_ENCRYPTION_KEY`, `REMINDER_JOB_SECRET`, `RESEND_API_KEY`, `TWILIO_AUTH_TOKEN`, OAuth secrets) appear in source, logs, or chat.

---

## 6. Owner-Only Production Decisions

Only the **Admin Owner** (`SITE_ADMIN_EMAIL`) or site owner should execute or sign off on these decisions:

1. **Footer wording decision (`app/ui.tsx` L59):**
   - Current `develop` wording: `"Independently organised · Private review draft"` (preserved for Wave 1 review).
   - Production-ready alternative: `"Short Course Studio · GL Bajaj CSAI & Career Development Centre"`.
   - **Owner sign-off required** before final public launch to decide whether to replace `"Private review draft"` with the institutional attribution string.
2. **Site audience transition:** Switching the ChatGPT Site / Cloudflare Worker audience from **Owner-only / Private** to **Public / Student-accessible** (required for outside students and direct Razorpay webhooks).
3. **Live Razorpay activation:** Setting `PAYMENTS_MODE=live` with `rzp_live_*` key ID, live key secret, live webhook secret, and confirming **Settings → Payment capture = Automatic** in Razorpay. Never touch or test live keys during development/CI.
4. **Institution-approved policies & contact details:** Saving official organiser support email, phone, postal address (`/contact`), Terms & conditions (`/terms`), and approved Cancellation & refund policy (`/refund-policy`) in **Admin → Website → Contact and policies** before accepting paid outside enrollments.
5. **Delegated admins & Owner security:** Managing the Owner password at `/admin/security`, adding/removing delegated Google Workspace admins in **Admin → Reports & access → Administrators**, setting `FACULTY_PAYOUT_ENCRYPTION_KEY` (64-hex AES-GCM key), and revealing encrypted faculty payout bank details (`/admin?section=faculty&view=payouts`).
6. **Legacy launch flag (`SCS_INITIAL_C_BATCH_OPEN`):** Confirm whether `SCS_INITIAL_C_BATCH_OPEN=1` is still needed or can be retired once `c-by-horesh-sir` is explicitly managed via **Admin → Courses & batches**.

---

## 7. Swarm 2 Rollout & Feature Flag Runbook

Wave 1 & Wave 2 (Kaksha visual redesign, tokens, public/portal restyles, and 34-route QA polish) are already on `develop` (`d571e00`). Wave 3 introduces 18 operational workflows across five PRs, all shipping **default OFF** behind `admin_settings` (`key = 'swarm2_feature_flags'`).

### A. Owner Merge Order for Wave 3 PRs (`develop` Only — Never `main`)

Merge Wave 3 branches into **`develop`** strictly in the order below (remember: Short Course Studio deploys from `develop` via **Jarvis / ChatGPT Sites**, **never** by merging to `main` or via GitHub Actions):

1. **PR #95 — G1 (`swarm2/g1-payments-lifecycle`) FIRST:** Introduces `lib/feature-flags.ts`, `/admin/payments/flags`, `POST /admin/payments/flags/save`, `drizzle/0033_swarm2_payments_lifecycle.sql`, seat holds, late-payment queue, refund approval flow, and chargeback disputes (`tests/swarm2-payments-lifecycle.mjs`). Every later Wave 3 PR builds on this flag store and migration baseline.
2. **PR #96 — G2 (`swarm2/g2-batch-ops`):** Adds `drizzle/0034_swarm2_operations.sql`, course waitlist & notify-me, batch postpone/cancel with preview count, bulk messaging with delivery reports, and meeting-link replacement history (`tests/swarm2-batch-ops.mjs`).
3. **PR #97 — G4 (`swarm2/g4-support-data`):** Adds threaded support tickets, internal staff/admin notes, 48-hour reply SLA escalation, student own-data JSON export, and archive-protected deletion requests (`tests/swarm2-support-data.mjs`).
4. **PR #98 — G3 (`swarm2/g3-academic`):** Adds marks disputes, question void/re-score, make-up/extension requests, proctoring flag review with student reply, student course feedback, certificate hold/correct/reissue lifecycle, and advisory pre-test device check (`tests/swarm2-academic.mjs`).
5. **PR #99 — G5 (`swarm2/g5-reports`):** Adds daily IST reconciliation reports with formula-escaped CSV export, faculty payout statements with TDS, funnel insights, and batch completion checklists (`tests/swarm2-reports.mjs`).
6. **T1 Docs PR (`swarm2/t1-docs-runbook`) LAST:** Lands the updated [workflow-matrix.md](workflow-matrix.md) and this runbook on `develop`.

After merging into `develop`:
- Run `npx tsc --noEmit`, `npm run lint`, `npm run build`, and `node --test` across all `tests/*.mjs` files locally.
- Apply new D1 migrations (`0033_swarm2_payments_lifecycle.sql`, `0034_swarm2_operations.sql`) on the target environment before toggling any flag ON.
- Publish via **Jarvis / ChatGPT Sites** and immediately run the **Post-Publish Verification Checklist** (Section 5, including the **v128 faculty dropdown** check).

### B. Enabling & Configuring the 18 Swarm 2 Feature Flags (`/admin/payments/flags`)

- **Access:** Sign in as **Admin** (Owner or Delegated Admin; all Staff roles are blocked `403`) and open `/admin/payments/flags` (also linked from **Admin → Finance**).
- **Default-OFF guarantee:** With no `swarm2_feature_flags` row in `admin_settings`, all 18 boolean flags evaluate to `false` and `seat_hold_minutes` defaults to `12` (clamped to `1..120`). Only an explicit checked box / boolean `true` enables a feature.
- **Audit trail:** Submitting `POST /admin/payments/flags/save` writes one `admin_audit` record per changed setting (`target = 'feature-flags'`, e.g., `feature flag seat_hold on`, `feature flag seat_hold_minutes 15`).
- **Refund policy alignment:** Keep `/refund-policy` on its non-refundable default (PR #73) until you intentionally edit and publish institution-approved refund terms in **Admin → Website → Contact and policies** (`admin_settings`).

| Module | Flag Key | Admin UI Label | Purpose When Enabled |
|---|---|---|---|
| G1 (PR #95) | `seat_hold` | Seat hold at payment | Holds checkout seats for `seat_hold_minutes` (`1`–`120`, default `12`), counting only paid + active/bank-pending holds against `application_limit` |
| G1 (PR #95) | `late_payment` | Late payment queue | Queues captures arriving after hold expiry or batch close into `late_payments` (`pending_admin`) — **never auto-refunds** |
| G1 (PR #95) | `refund_flow` | Refund approval flow | Enables Admin-only refund requests/approvals under an atomic paid-amount cap + Razorpay webhook tracking |
| G1 (PR #95) | `chargeback_dispute` | Chargeback cases | Tracks `payment.dispute.*` webhooks, pauses new live-class links on open disputes while keeping recordings & certificates |
| G2 (PR #96) | `waitlist_notify` | Waitlist notify | Shows **Join the waitlist** on closed `/courses/[slug]` pages and enables Admin / `admissions` Staff waitlist notifications |
| G2 (PR #96) | `batch_postpone_cancel` | Batch postpone or cancel | Enables Admin batch postpone/cancel preview & execution at `/admin/batch-ops` plus meeting-link replacement history & alerts |
| G2 (PR #96) | `bulk_messages` | Bulk messages | Enables Admin & `admissions` Staff batch messaging with per-recipient delivery reports (`/admin/batch-ops`, `/staff/batch-ops`) |
| G3 (PR #98) | `marks_dispute` | Marks disputes | Lets students question a graded test item and assigned faculty resolve it once with an audited reply |
| G3 (PR #98) | `question_void_rescore` | Question void and re-score | Lets Admin or `academic` Staff void or change the answer key of a Day 1–5 test question and recompute submitted scores |
| G3 (PR #98) | `makeup_extension` | Make-up and extensions | Lets students request test make-ups/extensions and assigned faculty approve or reject once |
| G3 (PR #98) | `proctoring_review` | Proctoring flag review | Lets assigned faculty open reviews on attempts with `violations > 0`, collect owning student reply, and mark `cleared` or `upheld` |
| G3 (PR #98) | `student_feedback` | Student feedback | Collects one post-attempt rating/comment per student and shows an anonymised batch summary to assigned faculty |
| G3 (PR #98) | `certificate_lifecycle` | Certificate lifecycle | Enables Admin / `academic` Staff certificate `hold`, `release`, `correct`, and `reissue` (with replacement ID cross-linking on `/certificate`) |
| G3 (PR #98) | `device_check` | Device check | Enables advisory pre-test camera/mic/fullscreen/network check at `/student/assessment/device-check` |
| G4 (PR #97) | `support_threads` | Support threads | Enables threaded replies, hidden internal staff/admin notes, and 48-hour SLA overdue warnings on support tickets |
| G4 (PR #97) | `student_data_requests` | Student data requests | Enables student own-data JSON export (`/student/data`) and Admin-decided delete requests with archive protection |
| G5 (PR #99) | `reports_insights` | Reports and insights | Enables daily IST reconciliation reports & CSV export, 6-stage batch funnel, and batch completion checklist (`/admin/reports`, `/staff/reports`) |
| G5 (PR #99) | `payout_tds_statements` | Payout TDS statements | Enables Admin issuance & approval of faculty TDS payout statements (requires `reports_insights` ON for `/admin/reports`) and `/faculty/payout-statement` |

### C. Operating the New Queues & Desks Once Enabled

1. **Late-payment queue (`late_payment` — never auto-refund):**
   - If a payment captures after a student's seat hold expired and another student took the last seat (`hold_expired`), or after admissions closed (`batch_closed`), the application stays `unpaid` and lands in `late_payments` (`pending_admin`).
   - Resolve in Admin Finance (`POST /admin/payments/lifecycle`):
     - **Move batch (`op=late-move`):** Select an open target batch (`late`, `batch`) to transfer the application, mark `payment_state='paid'`, and grant `class_access=1` (strictly blocked if `payment_order_mode` does not match the live mode).
     - **Queue refund (`op=late-refund`):** Creates a `pending` row in `payment_refunds` (enforcing the atomic paid-amount cap). Then issue the actual refund in **Razorpay Dashboard** (Section 3); `refund.processed` marks the refund row `processed` without altering `payment_state='unpaid'`.
2. **Admin-only refund approvals (`refund_flow`):**
   - Only **Admin** can execute `op=refund-request`, `op=refund-approve`, or `op=refund-reject` (Finance staff receive `403`).
   - Choose `partial`, `full`, or `duplicate` (for a second accidental `pay_...` different from the enrolled `payment_id`). Total non-failed/non-rejected refunds on a payment can **never** exceed the amount paid.
   - Approving sets `status='pending'`; issue the refund in **Razorpay Dashboard** so `refund.processed` finalizes it (`partial` and `duplicate` keep class access; `full` sets `payment_state='refunded'`, `class_access=0`, and withdraws any issued certificate).
3. **Chargeback disputes (`chargeback_dispute`):**
   - Subscribe Razorpay webhooks to `payment.dispute.*`. On `payment.dispute.created`, SCS records the dispute and pauses new live-class links (`access_paused=1`) while keeping `payment_state='paid'`, recordings, and issued certificates intact (if an approved/processed refund already exists, it links `linked_refund_id` without pausing).
   - Submit evidence in Razorpay Dashboard and log your case note via `op=dispute-note` (`status=evidence_submitted`). `payment.dispute.won` automatically clears `access_paused`.
4. **Waitlist, Batch postpone/cancel preview, Bulk messaging & Meeting links (`waitlist_notify`, `batch_postpone_cancel`, `bulk_messages`):**
   - **Waitlist:** When ready to invite waitlisted learners for `<slug>|<batch>`, trigger **Notify waitlist** from `/admin/batch-ops` (or `/staff/batch-ops` as `admissions` staff).
   - **Postpone / Cancel (Admin-only):** Open `/admin/batch-ops?mode=lifecycle`, choose `postpone` (with new IST start time) or `cancel`, enter a reason, and **verify the exact preview student count** (and paid student count on cancel) before confirming. Cancelling notifies students and writes `refund review needed` to `admin_audit` without mutating `applications` or auto-refunding.
   - **Bulk messages (Admin & `admissions` Staff):** Preview recipients at `/admin/batch-ops?mode=bulk` (or `/staff/batch-ops`), send once, and inspect `/admin/batch-ops?report=<id>` for any unlinked legacy emails (`failed` in-app notification delivery) that need direct email follow-up.
   - **Meeting links:** Replacing a previously saved Day 1–5 live class URL automatically logs `old_url` → `new_url` in `meeting_link_history` and notifies enrolled students.
5. **Academic desk (`/admin/academic`, `/faculty/academic`):**
   - **Assigned Faculty** review marks questions (`marks_dispute`), approve/reject make-up or extension requests (`makeup_extension`), open/decide proctoring flag reviews after student replies (`proctoring_review` — raw `violations` counts remain untouched), and read anonymised batch feedback (`student_feedback`).
   - **Admin & `academic` Staff** handle `question_void_rescore` (recomputes submitted Day `N` attempt scores in place with full audit; cannot void every question down to zero) and `certificate_lifecycle` (`hold`, `release`, `correct` recipient name, or `reissue` a new `SCS-...` certificate number that cross-references the replaced ID on `/certificate?id=...`).
   - **Device check (`/student/assessment/device-check`):** Advisory self-test for students before proctored assessments; skipping or failing a check never locks out `/student/assessment`.
6. **Support ticket threads, internal notes & 48h SLA (`support_threads`):**
   - Triage tickets at `/admin/support-threads` or `/staff/support-threads` (`admissions` staff), prioritizing items badged **Reply overdue** (>48h without first reply).
   - Choose **`reply`** for student-visible answers (sends notification and records `first_replied_at`) or **`note`** for internal staff/admin handoff notes (strictly excluded from `/student/support/[id]` and `/student/data/download`).
7. **Student data requests (`student_data_requests`):**
   - Students can self-download their sanitised JSON archive at `/student/data/download` and submit deletion requests (`confirm=DELETE`) at `/student/data`.
   - Review pending requests at `/admin/data-requests` (**Admin-only**): clicking **Approve** permanently deletes unpaid-only accounts (`completed`), while any student with `paid`, `test_paid`, `waived`, `refunded`, `accepted`/enrolled, or certificate records is automatically preserved as **`archived_protected`** so financial audit and certificate verification records are never lost.
8. **Daily reconciliation, Batch completion checklist & TDS payout statements (`reports_insights`, `payout_tds_statements`):**
   - Open `/admin/reports` (or `/staff/reports` for `reports`/`finance` staff) for any IST date (`YYYY-MM-DD`), download the formula-escaped CSV (`/admin/reports/reconciliation?date=YYYY-MM-DD`), verify captured online orders, offline receipts, refunds, and late/pending mismatches, and click **Save snapshot** (Admin-only).
   - Check the 6-stage batch funnel and completion checklist (`/admin/reports?slug=<slug>&batch=<batch>`); once all 5 class days, test grades, passed certificates, and faculty payouts are settled, Admin clicks **Sign off** (`final_review`).
   - With `payout_tds_statements` ON, Admin issues a TDS statement (`0`–`30%` TDS, default `10%`) for newly paid faculty assignment deltas (`draft`) and clicks **Approve** (`approved`) to publish it to that instructor's `/faculty/payout-statement` page (encrypted bank account/IFSC details are never displayed on statements; reveal remains Owner-only via Section 6.5).

### D. Rollback & Emergency Kill-Switch

1. **Instant no-deploy rollback (Turn flags OFF):**
   - Open `/admin/payments/flags`, uncheck the affected feature flag(s) (or all 18 flags), and click **Save feature flags**.
   - Every disabled Swarm 2 route immediately returns `404` / refuses mutations and public/portal pages revert to pre-Swarm 2 workflow behavior while preserving all existing D1 rows for audit.
2. **Git rollback via `pre-swarm2` tag (if full code revert is needed):**
   - If you ever need to revert `develop` to the pre-Swarm 2 codebase snapshot, compare or reset/revert against the `pre-swarm2` git tag on `develop` (never force-push `main`, and never drop D1 `applications` or payment tables—additive Wave 3 tables are harmless when unused), re-run the build/test gate, and republish via **Jarvis / ChatGPT Sites**.

### E. Owner-Only Launch & Environment Prerequisites Summary

Before enabling paid public cohorts or Swarm 2 flags in production, confirm all owner-only prerequisites remain satisfied:

- [ ] **Jarvis / ChatGPT Sites publish & v128 faculty dropdown check:** Publish from `develop` via Jarvis / ChatGPT Sites, switch site audience to public when ready for external students & Razorpay webhooks (Section 6.2), and verify the live-only **v128 faculty dropdown** + **Faculty for this batch** on `/admin?section=courses&view=batch&course=<slug>` and `view=admissions` (Section 2.5 & Section 5).
- [ ] **Live Razorpay webhook & secret check:** Confirm `PAYMENTS_MODE=live`, `RAZORPAY_KEY_ID` (`rzp_live_*`), `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` are bound in production (never entered in source/CI), automatic capture is ON, and `https://<host>/api/payments/webhook` subscribes to `payment.captured`, `refund.processed` (plus `payment.authorized`, `payment.failed`, `refund.failed`, `payment.dispute.*` before enabling G1 flags).
- [ ] **Real ₹1 live payment rehearsal:** Complete one end-to-end ₹1 live payment (and optional Razorpay refund reconciliation check) on production after switching `PAYMENTS_MODE=live`.
- [ ] **Required environment bindings:**
  - `STUDENT_GOOGLE_CLIENT_ID`, `STUDENT_GOOGLE_CLIENT_SECRET` (Student/Admin/Faculty Google OAuth)
  - `RESEND_API_KEY` (plus `OTP_EMAIL_FROM`, `REMINDER_EMAIL_FROM` for email OTPs & class reminders)
  - `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID` / `TWILIO_FROM_NUMBER` (and `WHATSAPP_*` if WhatsApp class reminders are used)
  - `FACULTY_PAYOUT_ENCRYPTION_KEY` (64-hex AES-GCM key for faculty bank encryption & Owner reveal)
  - `REMINDER_JOB_SECRET` (authenticated every 15 minutes by external cron calling `POST /jobs/class-reminders`)
- [ ] **Brand & dark-mode customization:** Confirm `BRAND_NAME` in `lib/programme.ts` (`SITE_NAME` aliases `BRAND_NAME`) and the Kaksha light/dark CSS custom properties in `app/globals.css` (sourced from `docs/kaksha-reference/tokens.css` for `:root`, `:root[data-theme="dark"]`, and `prefers-color-scheme: dark`), plus final footer attribution wording in `app/ui.tsx` (Section 6.1) and official contact/legal copy in `admin_settings` (Section 6.4).
