# Swarm 4 Gaps & Deferred High-Risk Flows

## 1. `59_A_Waive` — Student Account Merge (Deferred / Not Implemented)

**Decision:** Do **not** implement automated student account merging in SCS.

**Why it is unsafe in the current schema (`db/schema.ts`):**
1. **Unique Application Collisions:** `applications` enforces `UNIQUE(slug, batch, email)` (`applications_course_batch_email`). If two accounts both applied to the same `(slug, batch)` (e.g., one unpaid draft and one paid enrollment), moving applications to a single email collides with the unique index.
2. **Paid & Certified Identity Integrity:**
   - `learning_records` stores `certificate_id`, `issued_name`, and `issued_course` bound to `application_id`. Re-pointing an application to another `student_accounts` row creates a name/email mismatch between the public certificate verification record and the owning account.
   - `payment_refunds`, `payment_disputes`, `late_payments`, and Razorpay `order_id` / `payment_id` trails are tied to the original `applications` row and its `email` / `student_user_id`.
   - `lib/student-deletion.ts` explicitly treats paid, refunded, waived, enrolled, accepted, and learning-history records as protected and refuses cross-email mutation (`"linked"`).
   - `lib/admin-students.ts` explicitly enforces: *"The application email is the contact identity. A matching name is never used to merge applicants."*
3. **Fee-Waiver Spoofing Risk:** `student_onboarding` binds verified GL Bajaj college ID status (`college_type = 'glbajaj'`, `id_status = 'verified'`, `college_id_key`) to `student_id`. Merging an unverified external account into a verified GL Bajaj account could allow unauthorized fee waivers unless every onboarding proof is re-verified.
4. **Auth & Privacy Consent Coupling:** `student_google_identities`, `portal_sessions`, and `student_privacy_consents` are keyed per `student_id` / `user_id` and cannot be silently combined without invalidating consent and OAuth provenance.

**Safe Operational Path Today:**
- Use existing **Admin → Students → Applications** to manage fee waivers, review states, and applicant notes (`59_A_Waive` waive/manual enrol flow).
- Keep separate accounts distinct when either account has paid, waived, accepted, or certified records.
- Only delete duplicate **unpaid / unprotected** accounts via the existing `/admin/students/delete` workflow.

---

## 2. `44_F_Grading` — Subjective Answer Grading (MISSING / P3 Out-of-Scope)

**Decision:** Not implemented in Swarm 4; remains **MISSING** as P3 out-of-scope per [`docs/kaksha-reference/scs-gap-list.md`](../kaksha-reference/scs-gap-list.md).

**Why it cannot be honestly added without a new assessment model:**
1. **MCQ-Only Schema (`db/schema.ts`):** `assessments.questions` stores JSON multiple-choice questions (`q`, `options[]`, `answer` index), and `assessment_attempts.answers` stores an integer index array auto-scored on submission (`correct`, `total`, `score_percent`).
2. **No Free-Text / Rubric / Manual-Score Pipeline:** There are no tables or columns for open-ended student text responses, multi-point grading rubrics, anonymous grader queues, or partial-credit overrides, and final course pass/fail is already handled separately in `learning_records` (`score`, `result`).

---

## 3. Unbacked Media, Video, Tax & Third-Party Elements Honestly Omitted

Consistent with [`docs/swarm2/fidelity-gaps.md`](../swarm2/fidelity-gaps.md) and [`docs/swarm4/brainstorm.md`](./brainstorm.md), the following Kaksha reference UI elements were intentionally **not** fabricated because Short Course Studio has no backing data or third-party integration:

1. **Live Video & Meeting Controls (`04_TestScreen`, `43_F_LiveClass`, `52_T_ClassMonitor`):**
   - SCS does not host video calls, stream webcams during proctored MCQ tests, control meeting recordings, switch backup video streams, track Webex join-duration minutes, or run live in-class polls/Q&A chat. `/faculty/live` and `/staff` honestly reflect saved `class_sessions`, meeting/replay URLs, and recorded attendance.
2. **GST Tax Invoices & Coupons (`09_Apply`, `/apply/receipt`):**
   - No institutional GSTIN, SAC/HSN tax rates, sequential tax-invoice counters, or coupon/scholarship engine exist in D1 (P3 in `scs-gap-list.md`). `/apply/receipt` renders an itemized non-GST payment receipt and explicitly states it is not a GST tax invoice.
3. **Two-Way WhatsApp Inbox (`scs-gap-list.md` P3):**
   - WhatsApp integration (`lib/class-reminders.ts`) is outbound template delivery only; no inbound webhook or two-way support chat exists.
4. **Other Unbacked Reference Widgets:**
   - Passwordless SMS/email OTP login (`20_V_SignIn`), course hero photo galleries (`18_V_Home`, `01_Main`, `74_P_Course`), Mbps speed tests (`30_S_DeviceCheck`), LinkedIn credential deep-linking (`12_Certificate`), and per-question miss-rate analytics (`48_F_Feedback`).

---

Screen 44 (44_F_Grading): not supported — existing assessment schema is MCQ-only (no written-answer storage); needs product decision

