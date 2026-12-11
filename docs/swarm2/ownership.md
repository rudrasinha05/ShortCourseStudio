# Swarm 2 File-Ownership Map (Kaksha Redesign + Feature Parity)

Rule: **No two concurrent agents may edit the same file.** `app/globals.css`, `db/schema.ts`, and `drizzle/` have a single owner per wave. Any Wave 3 DB requirement from `G2`–`G5` is submitted as a markdown spec in `docs/swarm2/db-requests/` for `G1` to batch into numbered migrations starting at `0033`.

---

## Wave 0 — Orchestrator (`coordinator`, Gemini 4 Neon High)
- `docs/kaksha-reference/**` (baseline reference pack)
- `scripts/ui-inventory.mjs`
- `docs/swarm2/ui-inventory-before.json`
- `docs/swarm2/ownership.md`
- `docs/swarm2/baseline.md`
- `docs/swarm2/db-requests/**`

---

## Wave 1 — Foundation (Must pass R1 gate before Wave 2 starts)
### A1 — Design System & Theme (`claude-sonnet-5-5-medium`)
- **Styles & Theme:** `app/globals.css`, `app/layout.tsx`, `app/theme-toggle.tsx`
- **Shared Chrome & Helpers:** `app/ui.tsx`, `app/portal-ui.tsx`, `app/menu-toggle.tsx`, `app/back-button.tsx`, `app/back-link.tsx`, `app/reveal.tsx`, `app/effects.tsx`
- **Brand Constant:** `lib/programme.ts` (adds `BRAND_NAME` while keeping `SITE_NAME` backwards-compatible)
- **Shared UI Primitives:** `components/ui/**`, `components/connector-error.tsx`

---

## Wave 2 — Restyle (A2–A6 parallel after Wave 1; A7 sequentially after A2–A6)
Notice: While A2–A6 run in parallel, none of them edits `app/globals.css` directly; if any Wave 2 route needs route-local styles beyond A1's classes/tokens, it places them in its own colocated `<area>.css` imported from that page or component, which A7 may consolidate.

### A2 — Public (`gemini-4-neon-medium`)
- **Routes:** `app/page.tsx`, `app/courses/page.tsx`, `app/courses/[slug]/page.tsx`, `app/faculty-courses/[slug]/page.tsx`, `app/about/page.tsx`, `app/faq/page.tsx`, `app/help/page.tsx`, `app/contact/page.tsx`, `app/guidelines/students/page.tsx`, `app/terms/page.tsx`, `app/privacy/page.tsx`, `app/refund-policy/page.tsx`, `app/certificate/page.tsx`, `app/login/page.tsx`, `app/not-found.tsx`, `app/error.tsx`
- **Components:** `app/hero-3d.tsx`, `app/home-carousel.tsx`, `app/home-course-discovery.tsx`, `app/home-sections.tsx`, `app/homepage-signout-return.tsx`, `app/upcoming-banner.tsx`, `app/batch-countdown.tsx`, `app/programme-glance.tsx`, `app/course-rail.tsx`, `app/course-format-filter.tsx`, `app/catalogue.tsx`, `app/policy-text.tsx`, `app/google-sign-in.tsx`, `app/portal-login-shell.tsx`, `app/voice-assistant.tsx`
- **Reference Screens:** `V_Home`, `V_Catalogue`, `Main`, `V_SignIn`, `V_Verify`, `V_FAQ`, `V_Policy`, `V_Status`, `P_Course`, `P_Cert`

### A3 — Student (`claude-sonnet-5-5-medium`)
- **Apply & Status Routes:** `app/apply/page.tsx`, `app/apply/application-form.tsx`, `app/apply/billing/page.tsx`, `app/apply/payment/page.tsx`, `app/apply/checkout-ui.tsx`, `app/apply/payment-checkout.tsx`, `app/apply/payment-status-check.tsx`, `app/application-status/page.tsx`
- **Student Portal & Profile Routes:** `app/student/page.tsx`, `app/student/course-journey.tsx`, `app/student/course-slideshow.tsx`, `app/student/course-timeline.tsx`, `app/student/assessment/page.tsx`, `app/student/assessment/proctored-test.tsx`, `app/student/notifications/page.tsx`, `app/wishlist/page.tsx`, `app/wishlist-client.tsx`, `app/wishlist-course-card.tsx`, `app/profile/page.tsx`, `app/profile/complete/page.tsx`, `app/profile/complete/profile-modal.tsx`, `app/profile/complete/programme-field.tsx`, `app/profile/verify/page.tsx`, `app/profile/photo-editor.tsx`, `app/profile-avatar.tsx`, `app/profile-banner.tsx`, `app/username-field.tsx`, `app/learning-preference-fields.tsx`, `app/reminder-contact-form.tsx`, `app/student-privacy-consent.tsx`
- **Reference Screens:** `SignUp`, `S_ChooseBatch`, `Apply`, `AppStatus`, `PhonePending`, `StudentHome`, `ClassDay`, `TestScreen`, `S_PayFailed`, `S_Final`, `S_Result`, `S_MyCourses`, `S_Account`, `S_Notifs`, `Certificate`, `Support`, `P_Home`, `P_Pay`, `P_Test`, `P_Status`

### A4 — Faculty (`gemini-4-carbon-medium`)
- **Routes & Components:** `app/faculty/page.tsx`, `app/faculty/login/page.tsx`, `app/faculty/guidelines.tsx`, `app/faculty/payout-bank-panel.tsx`
- **Reference Screens:** `F_Signup`, `F_Agreement`, `F_Dashboard`, `FacultyDay`, `F_TestBuilder`, `F_LiveClass`, `FacultyProposal`, `F_Payout`

### A5 — Admin People & Courses (`claude-sonnet-5-5-medium`)
- **Routes & Components:** `app/admin/page.tsx`, `app/admin/admin-ui.tsx`, `app/admin/applications.tsx`, `app/admin/batch-schedule-fields.tsx`, `app/admin/bulk-tools.tsx`, `app/admin/college-ids/page.tsx`, `app/admin/control-center.tsx`, `app/admin/course-bulk-tools.tsx`, `app/admin/course-overview.tsx`, `app/admin/form-helpers.tsx`, `app/admin/intake-panel.tsx`, `app/admin/list-filter.tsx`, `app/admin/payout-bank-panel.tsx`, `app/admin/payout-bank-reveal.tsx`, `app/admin/portal-panel.tsx`, `app/admin/staff-panel.tsx`, `app/admin/student-directory.tsx`, `app/admin/students/delete/page.tsx`, `app/admin/students/delete/bulk/page.tsx`, `app/staff/page.tsx`
- **Reference Screens:** `AdminOverview`, `A_Admissions`, `A_Courses`, `AdminBatch`, `A_Proposals`, `A_Payouts`, `StaffToday`, `StaffID`, `T_App360`, `T_ClassMonitor`, `T_Certs`, `A_BatchPage`

### A6 — Admin Money & Settings (`gemini-4-neon-medium`)
- **Routes & Components:** `app/admin/finance-workspace.tsx`, `app/admin/launch-readiness.tsx`, `app/admin/permissions-dashboard.tsx`, `app/admin/administrator-panel.tsx`, `app/admin/admin-owner-entry.tsx`, `app/admin/login/page.tsx`, `app/admin/security/page.tsx`
- **Reference Screens:** `A_Ledger`, `A_Recon`, `T_Match`, `T_Offline`, `A_Settings`, `A_Roles`, `T_Reports`

### A7 — Mobile, Accessibility & Dark QA (`gemini-4-carbon-medium`, sequential after A2–A6)
- **Owns:** `app/globals.css` (and any Wave 2 colocated `.css` files) for 390px/1280px layout, focus rings, contrast >= 4.5:1, tap targets >= 44px in both light & dark themes. Does **not** alter business logic, routes, forms, or button/link labels.

---

## Wave 3 — Missing Features (Additive Only; Migrations Start at `0033`)
Consolidated DB changes live in `G1` after reading `docs/swarm2/db-requests/`. `G2`–`G5` run in parallel on top of `G1`'s merged/rebased schema and expose new workflows via clean route modules without overwriting each other's files.

### G1 — Database & Payments Steward (`claude-opus-5-5-medium`)
- **Owns:** `db/schema.ts`, `drizzle/**` (`0033_*.sql` onward + `_journal.json`), `lib/enrollment.ts`, `lib/finance.ts`, `app/api/[...path]/route.ts`, `app/admin/payments/**`, `app/apply/payment-checkout.tsx`, `app/apply/payment/page.tsx`, `app/apply/payment-status-check.tsx`, `app/application-status/page.tsx`, `app/admin/finance-workspace.tsx` (refunds, chargebacks, late payments, offline-proof hooks), `tests/payments-production.mjs`, new `tests/swarm2-payments-lifecycle.mjs`

### G2 — Batch Operations (`claude-sonnet-5-5-medium`)
- **Owns:** new `lib/batch-operations.ts`, new `app/api/batch-ops/[action]/route.ts`, waitlist & notify-me component on `app/courses/[slug]/page.tsx`, postpone/cancel & bulk-message UI in `app/admin/control-center.tsx` (`batch-ops` sub-panel) & `app/student/notifications/page.tsx` & `app/student/course-journey.tsx`, `tests/swarm2-batch-ops.mjs`

### G3 — Academic (`claude-sonnet-5-5-medium`)
- **Owns:** new `lib/academic-extensions.ts`, new `app/api/academic/[action]/route.ts`, UI hooks for marks question (`F_Dispute`), void/re-score test question (`lib/assessments.ts` audit-preserving helper or wrapper + UI), make-up/extension (`S_Final`), proctoring flag review & student reply (`F_Flags`, `T_Flags`), student/faculty feedback (`S_Feedback`, `F_Feedback`), certificate states (`Held`/`Corrected`/`Reissued` + replaced number on `app/certificate/page.tsx` and `app/admin/applications.tsx`), device check (`app/student/assessment/device-check.tsx` + `app/student/assessment/page.tsx`), `tests/swarm2-academic.mjs`

### G4 — Support & Account (`gemini-4-neon-medium`)
- **Owns:** new `lib/support-and-data.ts`, new `app/api/support/[action]/route.ts`, new `app/api/data-requests/[action]/route.ts`, support thread + internal notes + reply SLA UI (`app/student/page.tsx` support tab, `app/admin/staff-panel.tsx`), student data download & archive-preserving delete UI (`app/profile/page.tsx`, `app/admin/students/data-requests/page.tsx`), `lib/student-notifications.ts` additions, `tests/swarm2-support-data.mjs`

### G5 — Reports (`gemini-4-neon-medium`)
- **Owns:** new `lib/reports-insights.ts`, new `app/api/reports/[action]/route.ts`, daily reconciliation UI module (`app/admin/reports-panels.tsx` rendered from `app/admin/finance-workspace.tsx` & `app/admin/page.tsx` / `app/faculty/page.tsx`), faculty payout statement with TDS, admin funnel insights (`A_Insights`), batch completion checklist (`A_BatchPage`), `tests/swarm2-reports.mjs`

---

## Wave 4 — Verification & Docs
- **R1 — Independent Reviewer (`gemini-4-hydrogen-high`)**: Read-only across all PRs (`ui-inventory --diff`, tests, workflow-matrix diff, dual-theme/width browser review, PR comment verdicts).
- **R2 — Security Reviewer (`claude-opus-5-5-medium`)**: Read-only review of PR diffs touching payments, auth, sessions, uploads, and migrations; posts security verdict comments.
- **T1 — Tests & Docs (`gemini-4-carbon-medium`)**: Owns `docs/workflow-matrix.md`, `docs/owner-runbook.md`, plus fills test gaps identified by `R1`.
