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
