# Swarm 2 Publish Checklist (For Jarvis / ChatGPT Sites)

Give this checklist to Jarvis when publishing Short Course Studio from `develop`. **Do not publish from `main`; do not enable any feature flag before post-publish checks pass.**

## 1. Release Target
- **Branch:** `develop`
- **Commit SHA:** `447c434c80474fce48cd98aa56da7d54519d9138` (`447c434`)
- **Rollback tag (pre-Swarm 2):** `pre-swarm2` (`63f1a27`)
- **Verified gates on `447c434`:** `npx tsc --noEmit` (0 errors), `npm run lint` (0 errors), `npm run build` (PASS), `tests/*.mjs` (**66/66 pass**, 0 fail, 0 skip across 45 test files including 48 Chrome CDP checks), `ui-inventory --diff` (`0` removals), `text-freeze --diff` (empty across 34 routes × 2 themes).

## 2. D1 Migrations That Will Run (Additive Only)
1. `drizzle/0033_swarm2_payments_lifecycle.sql` — 6 new tables (`seat_holds`, `late_payments`, `payment_refunds`, `payment_disputes`, `payment_webhook_events`, `offline_payment_proofs`).
2. `drizzle/0034_swarm2_operations.sql` — 18 new tables (`course_waitlist`, `batch_lifecycle_events`, `bulk_messages`, `bulk_message_deliveries`, `meeting_link_history`, `marks_disputes`, `assessment_question_adjustments`, `makeup_requests`, `proctoring_flag_reviews`, `course_feedback`, `certificate_lifecycle`, `device_check_logs`, `support_thread_messages`, `support_ticket_sla`, `student_data_requests`, `daily_reconciliation_reports`, `faculty_payout_statements`, `batch_completion_checklists`).

*No existing table or column is dropped/renamed, and `applications.payment_state` (`unpaid`, `paid`, `test_paid`, `waived`, `refunded`) meanings are unchanged.*

## 3. Feature Flags Confirmation (All 18 Default OFF)
Stored in `admin_settings` under key `swarm2_feature_flags` (managed at `/admin/payments/flags`, admin-only, audit-logged). Every flag defaults to **OFF** (`false`), and `seat_hold_minutes` defaults to `12`:
- `seat_hold`, `late_payment`, `refund_flow`, `chargeback_dispute`
- `waitlist_notify`, `batch_postpone_cancel`, `bulk_messages`
- `marks_dispute`, `question_void_rescore`, `makeup_extension`, `proctoring_review`, `student_feedback`, `certificate_lifecycle`, `device_check`
- `support_threads`, `student_data_requests`
- `reports_insights`, `payout_tds_statements`

With all 18 flags OFF, live site routes, copy, and payment behavior stay unchanged on publish.

## 4. Owner Post-Publish Verification (Before Turning Any Flag ON)
1. **Home page (`/`):** Confirm exact existing copy/sections/order, Kaksha light styling, serif wordmark + marigold dot, and clean mobile (`390px`) layout.
2. **Dark mode toggle:** Click the header theme toggle on desktop and phone; confirm warm near-black (`#0C0D0C` / `#3DBFA4`) applies cleanly with readable contrast and persists across reload.
3. **Login (`/login`, `/faculty/login`, `/admin/login`):** Confirm sign-in and portal isolation work without errors.
4. **Apply flow (`/courses` → `/courses/[slug]` → `/apply` → `/apply/billing`):** Confirm Course ID, Batch ID, and billing save work cleanly.
5. **Payment verification:**
   - First check payment checkout in test mode (if staging/test) or run **one real ₹1 payment** on a NEW application in live mode: verify Razorpay shows **Captured**, live webhook delivery returns **200 OK**, and the application shows **Paid** with class access.
6. **Admin faculty dropdowns (`/admin?section=courses&view=batch` & Admissions):** Confirm the live-only **v128 faculty dropdown** on the new-batch form and the **Faculty for this batch** dropdown both load active faculty and save cleanly.
7. **Only after checks 1–6 pass:** Open `/admin/payments/flags` to turn on individual Wave 3 features one at a time.
