# Swarm 4 Wave 0 Coverage & Fidelity Audit

- **Branch audited:** `swarm4/restyle` (`develop` @ `0f356fb`)
- **Reference pack:** [`docs/kaksha-reference/screens/INDEX.md`](../kaksha-reference/screens/INDEX.md) (78 screens), [`docs/kaksha-reference/scs-gap-list.md`](../kaksha-reference/scs-gap-list.md), [`docs/swarm2/fidelity-report.md`](../swarm2/fidelity-report.md), [`docs/swarm2/fidelity-gaps.md`](../swarm2/fidelity-gaps.md)
- **Verification environment:** Live local Miniflare (`dist/server` + `dist/client`) + Headless Chrome CDP (`1280px` & `390px`, `light` & `dark` themes) with all 18 `swarm2_feature_flags` enabled for Wave 3 route rendering, plus direct code inspection of `app/`.

## Summary Counts (78 Reference Screens)

| Verdict | Count | Share | Meaning |
|---|---|---|---|
| **PASS** | **55** | 70.5% | Implemented in `app/`, restyled with Kaksha tokens/fonts, and matches reference workflow & layout (including honest P3/media adaptations). |
| **FAIL** | **17** | 21.8% | Route/backend exists partially or is flag-gated in generic wrappers, OR fails visual/CSS/mobile fidelity (`07`, `65`) or missing key screen sub-flows (`02`, `06`, `15`, `29`, `32`, `43`, `45`, `46`, `48`, `53`, `59`, `62`, `66`, `70`, `78`). |
| **MISSING** | **6** | 7.7% | No SCS UI/route exists yet (`24`, `28`, `35`, `39`, `41`, `44`). |
| **Total** | **78** | **100%** | Every screen in `docs/kaksha-reference/screens/INDEX.md` accounted for. |

---

## 1. Full 78-Screen Coverage Matrix

> **Legend:** `Restyled?` = `Yes` (Kaksha tokens `--k-*` / `--surface`, Fraunces/Inter/JetBrains Mono), `Partial` (fallback tokens or missing `s3-admin.css`), or `No`. `Light` / `Dark` / `390px` = `PASS` / `FAIL` / `N/A` (for `MISSING`). `Owner` = `A2` Public/Apply, `A3` Student, `A4` Faculty, `A5` Admin People/Courses/Staff, `A6` Admin Money/Settings/Reports, `B1` Student Missing, `B2` Faculty Missing, `B3` Staff & Admin Missing.

| Screen # | Key | PDF/PNG Name | SCS Route or MISSING | Restyled? | Matches Reference | Light | Dark | 390px | Owner | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| 01 | `01_Main` | Course detail (visitor) | `/courses/[slug]` | Yes | **PASS** | PASS | PASS | PASS | A2 | 2-column syllabus + sticky Registration details (`public-restyle.css`). |
| 02 | `02_PhonePending` | Payment pending (phone) | `/apply/payment` (`PaymentStatusCheck`) | Yes | **FAIL** | PASS | PASS | FAIL | B1 | Manual `Check payment status` button exists; lacks mobile auto-polling pending state & countdown. |
| 03 | `03_StudentHome` | Student home | `/student?view=overview` | Yes | **PASS** | PASS | PASS | PASS | A3 | Sidebar + KPI cards + journeys. *(Note: `ProfileBanner` close button is 24px at 390px when profile incomplete.)* |
| 04 | `04_TestScreen` | Daily test (proctored) | `/student/assessment` | Yes | **PASS** | PASS | PASS | PASS | A3 | Fullscreen/tab/blur proctoring; omits webcam video stream (`fidelity-gaps.md`). |
| 05 | `05_FacultyDay` | Faculty: class day | `/faculty?view=teaching` | Yes | **PASS** | PASS | PASS | PASS | A4 | Day 1–5 cards, meeting link, slides, test builder accordions. |
| 06 | `06_StaffToday` | Staff: today's work | `/staff` (partial; shift handover **MISSING**) | Yes | **FAIL** | PASS | PASS | FAIL | B3 | Admissions/academic/finance/reports views exist; missing shift handover notes UI & POST route. |
| 07 | `07_AdminOverview` | Admin: overview | `/admin?section=overview` | Yes | **FAIL** | PASS | PASS | FAIL | A5 | **CSS defect at 390px:** `Course and batch snapshot` 9-col `<table>` squeezes `<th>` to 31–67px (`height: 115px`) instead of scrolling. |
| 08 | `08_SignUp` | Sign up and profile | `/login` + `/profile/complete` | Yes | **PASS** | PASS | PASS | PASS | A2 | Preserved 2-col login + Kaksha onboarding form. |
| 09 | `09_Apply` | Apply: review and pay | `/apply` + `/apply/billing` + `/apply/payment` | Yes | **PASS** | PASS | PASS | PASS | A2 | P3 coupons/GST omitted honestly (`fidelity-gaps.md`). |
| 10 | `10_AppStatus` | Application status | `/application-status` + `/student?view=applications` | Yes | **PASS** | PASS | PASS | PASS | A2 | Recovery lookup + authenticated status cards. |
| 11 | `11_ClassDay` | Student: class day | `/student?view=courses&course=<id>` | Yes | **PASS** | PASS | PASS | PASS | A3 | 6-step course journey, stars, Day 1–5 timeline. |
| 12 | `12_Certificate` | Certificate and verify page | `/certificate` + `/student?view=courses` | Yes | **PASS** | PASS | PASS | PASS | A2 | Preserved verify form + sample PDF; lifecycle states flag-gated (`certificate_lifecycle`). |
| 13 | `13_Support` | Student: support | `/student?view=support` + `/student/support/[id]` | Yes | **PASS** | PASS | PASS | PASS | A3 | Ticket form + Wave 3 thread detail (`/student/support/[id]`, flag `support_threads` OFF). |
| 14 | `14_StaffID` | Staff: ID check | `/admin/college-ids` + `/admin/college-ids/[student]` | Yes | **PASS** | PASS | PASS | PASS | A5 | Pending/verified/rejected tabs, search, private ID viewer, approve/reject actions. |
| 15 | `15_AdminRefunds` | Admin: refunds | `/admin?section=finance` (`PaymentCases`, flag `refund_flow` OFF) | Yes | **FAIL** | PASS | PASS | FAIL | B3 | Queue exists inside `finance-overview` when `refund_flow` ON, but lacks dedicated `?view=refunds` view matching `15_AdminRefunds`. |
| 16 | `16_AdminBatch` | Admin: create a batch | `/admin?section=courses&view=batch` | Yes | **PASS** | PASS | PASS | PASS | A5 | 2-column `Launch a batch` + `Edit current batch rules` + history table. |
| 17 | `17_FacultyProposal` | Faculty: course proposal | `/faculty?view=proposals` | Yes | **PASS** | PASS | PASS | PASS | A4 | Syllabus proposal submission + revision status. |
| 18 | `18_V_Home` | Home | `/` | Yes | **PASS** | PASS | PASS | PASS | A2 | Preserved copy/sections + `.hero3d` shield on Kaksha warm-paper tokens. |
| 19 | `19_V_Catalogue` | Course catalogue | `/courses` | Yes | **PASS** | PASS | PASS | PASS | A2 | Spotlight + `CourseFormatFilter` + grids. *(Unused `app/courses/kaksha-filter-bar.tsx` left in repo.)* |
| 20 | `20_V_SignIn` | Sign in | `/login` | Yes | **PASS** | PASS | PASS | PASS | A2 | Preserved 2-col `.admin-login-panel` on Kaksha `--k-surface-2` + `--k-surface`. |
| 21 | `21_V_Verify` | Verify a certificate | `/certificate` | Yes | **PASS** | PASS | PASS | PASS | A2 | Preserved DOM/copy on Kaksha paper surfaces. |
| 22 | `22_V_FAQ` | FAQ and contact | `/faq` + `/contact` + `/help` | Yes | **PASS** | PASS | PASS | PASS | A2 | Clean editorial layout & accordion cards. |
| 23 | `23_V_Policy` | Refund policy page | `/refund-policy` (+ `/terms`, `/privacy`) | Yes | **PASS** | PASS | PASS | PASS | A2 | Clean editorial typography at 1280px & 390px. |
| 24 | `24_V_Status` | Maintenance and system status | **MISSING** | No | **MISSING** | N/A | N/A | N/A | B3 | `getSiteControls()` pauses intake on `/apply`, but no dedicated `/status` or maintenance page exists. |
| 25 | `25_V_Waitlist` | Notify me and waitlist | `/courses/[slug]` (`WaitlistSlot` + `/waitlist/join`, flag `waitlist_notify` OFF) | Yes | **PASS** | PASS | PASS | PASS | A2 | Rendered under `Registration details` when batch `status === "closed"` and `waitlist_notify` is ON. |
| 26 | `26_S_ChooseBatch` | Apply: choose batch | `/apply` | Yes | **PASS** | PASS | PASS | PASS | A2 | Batch picker with Course ID / Batch ID / fee / schedule. |
| 27 | `27_S_PayFailed` | Payment failed | `/apply/payment` (failed state) | Yes | **PASS** | PASS | PASS | PASS | A2 | Error banner with `Retry payment`, `Contact support`, `Help & support`. |
| 28 | `28_S_Offline` | Pay offline: upload proof | **MISSING** | No | **MISSING** | N/A | N/A | N/A | B1 | `offline_payment_proofs` table & admin recording exist, but no student offline-slip upload UI/route exists. |
| 29 | `29_S_Expired` | Seat expired and late payment | `/application-status` + `/apply/payment` (`seat_hold`/`late_payment` OFF) | Yes | **FAIL** | PASS | PASS | FAIL | B1 | Backend `seat_hold`/`late_payment` notices exist, but no dedicated expired-hold recovery / late-payment action UI. |
| 30 | `30_S_DeviceCheck` | Device check | `/student/assessment/device-check` (Wave 3, flag `device_check` OFF) | Yes | **PASS** | PASS | PASS | PASS | A3 | Verified 200 OK in Chrome (flags ON); `academic-extras.css`, 0px overflow, light/dark/390px pass. |
| 31 | `31_S_Final` | Final assessment | `/student?view=courses` (CodeChef step) | Yes | **PASS** | PASS | PASS | PASS | A3 | CodeChef final link + recorded result in course timeline. |
| 32 | `32_S_Result` | Result page | `/student?view=courses` + `/student/assessment` | Yes | **FAIL** | PASS | PASS | FAIL | B1 | Result shown inline only; no dedicated `32_S_Result` result summary screen. |
| 33 | `33_S_Feedback` | Feedback | `/student/feedback` (Wave 3, flag `student_feedback` OFF) | Yes | **PASS** | PASS | PASS | PASS | A3 | Verified 200 OK in Chrome (flags ON); rating/pace/comment form, `academic-extras.css`, 0px overflow. |
| 34 | `34_S_MyCourses` | My courses and receipts | `/student?view=courses` | Yes | **PASS** | PASS | PASS | PASS | A3 | Enrolled course cards, progress, receipt links. |
| 35 | `35_S_Withdraw` | Withdraw and refund | **MISSING** | No | **MISSING** | N/A | N/A | N/A | B1 | `payment_refunds` exists for admin, but no student self-serve withdraw & refund request UI/route exists. |
| 36 | `36_S_Account` | Account and data | `/profile` + `/student/data` (Wave 3, flag `student_data_requests` OFF) | Yes | **PASS** | PASS | PASS | PASS | A3 | Verified `/student/data` 200 OK in Chrome (flags ON); download JSON + deletion request. *(Link is on `/student?view=support`, not `/profile`.)* |
| 37 | `37_S_Notifs` | Notifications | `/student/notifications` | Yes | **PASS** | PASS | PASS | PASS | A3 | **Verified 200 OK** under authenticated synthetic `student:<uuid>` session (no redirect to `/login`), 0px overflow. |
| 38 | `38_F_Signup` | Faculty sign up and verification | `/faculty/login` + `/profile/complete?role=faculty` | Yes | **PASS** | PASS | PASS | PASS | A4 | Preserved 2-col login/signup + faculty onboarding. |
| 39 | `39_F_Agreement` | Faculty agreement and payout details | `/faculty?view=profile` + `/faculty?view=income` (e-sign **MISSING**) | Yes | **MISSING** | N/A | N/A | N/A | B2 | Encrypted payout bank panel exists, but faculty agreement & e-sign consent flow/table are missing. |
| 40 | `40_F_Dashboard` | Faculty dashboard | `/faculty?view=overview` | Yes | **PASS** | PASS | PASS | PASS | A4 | Left sidebar + 3 metric cards + Quick actions + bio. |
| 41 | `41_F_Invite` | Accept a batch | **MISSING** | No | **MISSING** | N/A | N/A | N/A | B2 | Admin assigns directly in `faculty_assignments`; no accept/decline batch invite screen/POST route exists. |
| 42 | `42_F_TestBuilder` | Build a daily test | `/faculty?view=teaching` | Yes | **PASS** | PASS | PASS | PASS | A4 | Expandable Day 1–5 test builder inside teaching cards. |
| 43 | `43_F_LiveClass` | Faculty: live class panel | `/faculty?view=teaching` (partial) | Yes | **FAIL** | PASS | PASS | FAIL | B2 | Schedule/meeting link/mark-complete exist, lacks dedicated live-class panel states matching `43_F_LiveClass`. |
| 44 | `44_F_Grading` | Grade subjective answers | **MISSING** | No | **MISSING** | N/A | N/A | N/A | A4 | P3 out-of-scope (`scs-gap-list.md`); daily tests are MCQ only. |
| 45 | `45_F_Flags` | Proctoring flags review | `/faculty/academic#ax-flags` (Wave 3, flag `proctoring_review` OFF) | Yes | **FAIL** | PASS | PASS | FAIL | B2 | Generic `AcademicDesk` section renders when flag ON (200 OK), lacks dedicated faculty proctoring flags UI. |
| 46 | `46_F_Dispute` | Marks question | `/faculty/academic#ax-disputes` (Wave 3, flag `marks_dispute` OFF) | Yes | **FAIL** | PASS | PASS | FAIL | B2 | Generic `AcademicDesk` section renders when flag ON (200 OK), lacks dedicated faculty marks dispute UI. |
| 47 | `47_F_Payout` | Payout statement | `/faculty?view=income` + `/faculty/payout-statement` (Wave 3, flag `payout_tds_statements` OFF) | Yes | **PASS** | PASS | PASS | PASS | A4 | Verified `/faculty/payout-statement` 200 OK in Chrome (flags ON); TDS breakdown table, 0px overflow. |
| 48 | `48_F_Feedback` | Feedback and insights | `/faculty/academic#ax-feedback` (Wave 3, flag `student_feedback` OFF) | Yes | **FAIL** | PASS | PASS | FAIL | B2 | Minimal table in `AcademicDesk` when flag ON; lacks dedicated `/faculty/feedback` ratings/insights view. |
| 49 | `49_T_App360` | Application 360 view | `/staff` + `/admin?section=students&view=applications` | Yes | **PASS** | PASS | PASS | PASS | A5 | Applicant search, Application 360 card, review controls. |
| 50 | `50_T_Match` | Match a payment | `/admin?section=finance&view=finance-ledger` + `/staff` (finance) | Yes | **PASS** | PASS | PASS | PASS | A6 | Filterable ledger, order/payment matching, reset stuck order. |
| 51 | `51_T_Offline` | Verify offline payment | `/admin?section=finance` (`LedgerAction`) | Yes | **PASS** | PASS | PASS | PASS | A6 | Verified offline payment recording with reference & amount. |
| 52 | `52_T_ClassMonitor` | Staff: class and test live monitor | `/staff` (academic role) | Yes | **PASS** | PASS | PASS | PASS | A5 | Attendance & result recording (no Webex live stream per `fidelity-gaps.md`). |
| 53 | `53_T_Flags` | Proctoring queue | `/staff/academic#ax-flags` (Wave 3, flag `proctoring_review` OFF) | Yes | **FAIL** | PASS | PASS | FAIL | B3 | Generic `AcademicDesk` section (academic staff only); lacks dedicated `/staff/proctoring` queue view. |
| 54 | `54_T_Support` | Support desk: ticket | `/admin?section=students&view=support` + `/admin/support-threads` + `/staff/support-threads` | Yes | **PASS** | PASS | PASS | PASS | A5 | Verified `/admin/support-threads` & `/staff/support-threads` 200 OK (flags ON); SLA overdue badge + internal notes. |
| 55 | `55_T_Bulk` | Bulk message with preview | `/admin/batch-ops` + `/staff/batch-ops` (`bulk_messages` OFF) | Yes | **PASS** | PASS | PASS | PASS | A5 | Verified 200 OK in Chrome (flags ON); preview + delivery report + 0px overflow. |
| 56 | `56_T_Certs` | Generate certificates | `/admin?section=students&view=applications` (`ApplicantTools`) | Yes | **PASS** | PASS | PASS | PASS | A5 | Issue / revoke certificate per eligible application. |
| 57 | `57_T_Reports` | Reports | `/admin?section=reports&view=summary` + `/admin/reports` + `/staff/reports` | Yes | **PASS** | PASS | PASS | PASS | A6 | Verified `/admin/reports` 200 OK in Chrome (flags ON); daily recon, funnel, completion checklist. |
| 58 | `58_A_Admissions` | Admissions table | `/admin?section=students&view=applications` | Yes | **PASS** | PASS | PASS | PASS | A5 | Multi-filter admissions queue + exception chips + CSV export. |
| 59 | `59_A_Waive` | Waive, manual enrol, merge | `/admin?section=students` + `/admin/college-ids` (merge **MISSING**) | Yes | **FAIL** | PASS | PASS | FAIL | B3 | GL Bajaj waiver & manual review exist; student account merge is missing (safety review by B3). |
| 60 | `60_A_Ledger` | Finance ledger | `/admin?section=finance&view=finance-ledger` | Yes | **PASS** | PASS | PASS | PASS | A6 | 4 KPI cards + filter bar + CSV export + reconciliation table. |
| 61 | `61_A_Recon` | Reconciliation and webhook health | `/admin?section=finance` + `/admin/reports` | Yes | **PASS** | PASS | PASS | PASS | A6 | Reconciliation checklist + daily snapshot + mismatch counts. |
| 62 | `62_A_Chargeback` | Chargeback case | `/admin?section=finance` (`PaymentCases`, flag `chargeback_dispute` OFF) | Yes | **FAIL** | PASS | PASS | FAIL | B3 | Queue renders inside `finance-overview` when flag ON, lacks dedicated chargeback case view/workflow. |
| 63 | `63_A_Payouts` | Faculty payout approval | `/admin?section=faculty&view=assignments` + `/admin/reports#statements` | Yes | **PASS** | PASS | PASS | PASS | A5 | Batch assignments/payouts + TDS statement draft/approve (`payout_tds_statements` OFF). |
| 64 | `64_A_Proposals` | Review a course proposal | `/admin?section=faculty&view=proposals` | Yes | **PASS** | PASS | PASS | PASS | A5 | Syllabus review + approve/decline/request revision. |
| 65 | `65_A_Courses` | Courses and batches list | `/admin?section=courses` | Yes | **FAIL** | FAIL | FAIL | FAIL | A5 | **CSS defect:** `Published · listed` badge wraps into 3+ lines (`white-space: normal`, 64×62px at 1280px, 40×136px at 390px). |
| 66 | `66_A_Postpone` | Postpone or cancel a batch | `/admin/batch-ops` (Wave 3, flag `batch_postpone_cancel` OFF) | Partial | **FAIL** | PASS | PASS | FAIL | B3 | Functional at `/admin/batch-ops` when flag ON, but `s3-admin.css` `.batch-ops` polish is unimported & `/admin` lacks a nav link. |
| 67 | `67_A_Settings` | Settings: payments and providers | `/admin?section=website&view=controls` + `/admin?section=reports&view=launch` + `/admin/payments/flags` | Yes | **PASS** | PASS | PASS | PASS | A6 | Verified `/admin/payments/flags` 200 OK in Chrome; all 18 flags + seat hold minutes, 0px overflow. |
| 68 | `68_A_Roles` | Roles and audit log | `/admin?section=permissions` + `/admin?section=reports&view=audit` | Yes | **PASS** | PASS | PASS | PASS | A6 | Permissions dashboard + searchable/filterable audit log. |
| 69 | `69_A_Certs` | Certificate templates and revoke | `/admin?section=students` (`ApplicantTools`) + `/admin/academic#ax-cert` | Yes | **PASS** | PASS | PASS | PASS | A5 | Issue/revoke + lifecycle hold/correct/reissue (`certificate_lifecycle` OFF). |
| 70 | `70_A_Insights` | Insights | `/admin/reports` + `/staff/reports` (Wave 3, flag `reports_insights` OFF) | Yes | **FAIL** | PASS | PASS | FAIL | B3 | Funnel & recon tables exist when flag ON (200 OK), but lacks `/admin` nav entry & Kaksha insights cards. |
| 71 | `71_A_Data` | Data requests and retention | `/admin/data-requests` (Wave 3, flag `student_data_requests` OFF) | Yes | **PASS** | PASS | PASS | PASS | A5 | Verified 200 OK in Chrome (flags ON); approve/decline + archive protection for paid/certified students. |
| 72 | `72_A_BatchPage` | Batch detail with roster | `/admin?section=reports&view=summary` + `/admin?section=classes&view=schedule` | Yes | **PASS** | PASS | PASS | PASS | A5 | Batch progress, per-day attendance, student performance table. |
| 73 | `73_P_Home` | Phone: student home | `/student` (390px) | Yes | **PASS** | PASS | PASS | PASS | A3 | Clean mobile stack, 0px horizontal overflow. |
| 74 | `74_P_Course` | Phone: course detail | `/courses/[slug]` (390px) | Yes | **PASS** | PASS | PASS | PASS | A2 | Clean mobile stack, 0px horizontal overflow. |
| 75 | `75_P_Pay` | Phone: pay and hold | `/apply/payment` (390px) | Yes | **PASS** | PASS | PASS | PASS | A2 | Clean mobile checkout stack, 0px overflow. |
| 76 | `76_P_Test` | Phone: test question | `/student/assessment` (390px) | Yes | **PASS** | PASS | PASS | PASS | A3 | Mobile test cards & controls. |
| 77 | `77_P_Cert` | Phone: certificate | `/certificate` (390px) | Yes | **PASS** | PASS | PASS | PASS | A2 | Clean mobile verify form & sample PDF panel. |
| 78 | `78_P_Status` | Phone: payment pending | `/apply/payment` pending (390px) | Yes | **FAIL** | PASS | PASS | FAIL | B1 | Manual `Check payment status` only; lacks mobile auto-polling pending screen. |

---

## 2. Wave 3 Routes Audit (Verified in Miniflare + Headless Chrome)

All 18 Swarm 2 flags default to `false` (OFF) in [`lib/feature-flags.ts`](../../lib/feature-flags.ts) and return `404` when OFF (except `/admin/payments/flags`, which is always available to Owner/Portal Admin). With all 18 flags enabled in D1 (`admin_settings.swarm2_feature_flags`):

| Route | Flag(s) | HTTP Status (Flags ON) | CSS & Tokens | Light / Dark / 390px | Notes |
|---|---|---|---|---|---|
| `/admin/batch-ops` | `batch_postpone_cancel`, `bulk_messages`, `waitlist_notify` | `200 OK` | `batch-ops.css` + Kaksha layout | PASS (`0px` overflow) | `s3-admin.css` contains `.batch-ops` card polish (`bo-card`, `bo-preview`, `bo-stats`), but `s3-admin.css` is not imported anywhere. |
| `/staff/batch-ops` | `bulk_messages`, `waitlist_notify` | `200 OK` (admissions) | Re-exports `/admin/batch-ops` | PASS (`0px` overflow) | Same as above. |
| `/admin/support-threads` | `support_threads` | `200 OK` | `support-data.css` + tokens | PASS (`0px` overflow) | Thread messages, internal notes, 48h SLA overdue pill. |
| `/staff/support-threads` | `support_threads` | `200 OK` (admissions) | Re-exports `/admin/support-threads` | PASS (`0px` overflow) | Role-gated to `admissions` staff or admin. |
| `/admin/data-requests` | `student_data_requests` | `200 OK` | `support-data.css` + tokens | PASS (`0px` overflow) | Paid/certified archive protection shown clearly. |
| `/student/data` | `student_data_requests` | `200 OK` | `support-data.css` + tokens | PASS (`0px` overflow) | JSON download + `DELETE` confirmation form. |
| `/student/feedback` | `student_feedback` | `200 OK` (eligible course) | `academic-extras.css` + tokens | PASS (`0px` overflow) | 1–5 rating, pace, comment form. |
| `/student/assessment/device-check` | `device_check` | `200 OK` (eligible course) | `academic-extras.css` + tokens | PASS (`0px` overflow) | Camera, mic, fullscreen, internet checks. |
| `/student/support/[id]` | `support_threads` | Route present (`404` if ticket not owned) | `support-data.css` + tokens | PASS | Requires `applications.student_user_id` to match signed-in student. |
| `/faculty/payout-statement` | `payout_tds_statements` | `200 OK` | `admin-money-restyle.css` + `reports.css` | PASS (`0px` overflow) | Shows Gross, TDS %, Net, Date; hides bank details. |
| `/admin/payments/flags` | Always ON (Admin only) | `200 OK` | `admin-money-restyle.css` | PASS (`0px` overflow) | Lists all 18 flags + `seat_hold_minutes`. |
| `/admin/academic`, `/faculty/academic`, `/staff/academic` | Any academic flag | `200 OK` (staff requires `academic` role) | `academic-extras.css` | PASS (`0px` overflow) | Shared `AcademicDesk` component; generic list layout rather than screen-specific 45/46/48/53 UIs. |
| `/admin/reports`, `/staff/reports` | `reports_insights` | `200 OK` (staff requires `reports`/`finance` role) | `admin-money-restyle.css` + `reports.css` | PASS (`0px` overflow) | Daily recon, funnel table, completion checklist, draft/approve TDS statements. |

---

## 3. Authenticated `/student/notifications` Verification

- **Why Swarm 3 R1 saw a redirect:** [`scripts/a7-visual-audit.mjs`](../../scripts/a7-visual-audit.mjs#L781-L785) authenticated students with `oai-authenticated-user-id: "browser-stu-1"`, whereas [`app/student/notifications/page.tsx`](../../app/student/notifications/page.tsx#L12-L13) calls `studentAccountId(user?.userId ?? "")` ([`lib/onboarding.ts`](../../lib/onboarding.ts#L11)), which requires `/^student:[0-9a-f-]{36}$/`.
- **Wave 0 verified result:** Using a valid `student_accounts` row (`33333333-3333-4333-8333-333333333333`) and `portal_sessions` entry (`account = "student-account:" + uuid`), `scopePortalRequest` resolved `oai-authenticated-user-id` to `student:33333333-3333-4333-8333-333333333333`:
  - **HTTP Status:** `200 OK` (did **not** redirect to `/login`).
  - **Rendered DOM:** `<h1>Notifications</h1>`, `.notice-list` showing seeded notification items, Fraunces + Inter fonts, warm paper background (`rgb(247, 244, 238)` light / `rgb(20, 22, 20)` dark).
  - **Layout:** `0px` horizontal overflow at `1280px` and `390px` in both light and dark modes.
  - **Tap-target defect spotted on student pages (`390px`):** When `profileGaps(studentId)` is non-empty, [`app/profile-banner.tsx`](../../app/profile-banner.tsx#L15) renders a dismiss `<button>` with height `24px` (`< 44px` minimum tap target).

---

## 4. Known CSS & Code Defects Confirmed

1. **`/admin` (`390px`) `Course and batch snapshot` table squeeze (`app/admin/page.tsx:221`):**
   - The `<table>` inside `.student-table-wrap` lacks `className="student-table"` and `thead th { white-space: nowrap }` (those rules live in unimported [`app/admin/s3-admin.css`](../../app/admin/s3-admin.css#L715)).
   - Measured in Chrome at `390px`: all 9 `<th>` headers compress to `31px–67px` wide and `115px` tall (mid-word wrapping on `Course ID`, `Starts`, `Applications`, `Enrolled`) instead of scrolling inside `.student-table-wrap`.
2. **`/admin?section=courses` `Published · listed` pill wrapping (`app/admin/course-overview.tsx:44` & `app/globals.css:1307`):**
   - Measured in Chrome on `.admin-pill.published`: `white-space: normal`, bounding box `64×62px` at `1280px` and `40×136px` at `390px`, wrapping `Published · listed` across 3+ vertical lines.
   - Cause: [`app/globals.css`](../../app/globals.css#L1307) omits `white-space: nowrap` on `.admin-pill`, and [`app/admin/s3-admin.css`](../../app/admin/s3-admin.css#L662) (which defines `white-space: nowrap`) is never imported.
3. **Unused `app/courses/kaksha-filter-bar.tsx`:**
   - Verified via repository-wide search across `app/**/*.{ts,tsx}`: `KakshaCatalogueFilter` is defined in [`app/courses/kaksha-filter-bar.tsx`](../../app/courses/kaksha-filter-bar.tsx#L40) and is **not imported anywhere**. [`app/courses/page.tsx`](../../app/courses/page.tsx) and [`app/catalogue.tsx`](../../app/catalogue.tsx) still use `CourseFormatFilter` + `HomeCourseDiscovery`.
4. **Unimported `app/admin/s3-admin.css`:**
   - Repository-wide import search confirms `s3-admin.css` is never imported in any `.ts` or `.tsx` file (`app/admin/page.tsx` imports `admin-people-restyle.css` instead). As a result, its `.admin-pill`, `thead th { white-space: nowrap }`, and `.batch-ops` Kaksha polish rules are inactive.

---

## 5. Explicit Checklist of All 17 Tracked Gaps

| # | Screen | Current SCS Status | Verdict | Owner |
|---|---|---|---|---|
| 1 | `41_F_Invite` — Faculty batch invite | Direct admin assignment only; no accept/decline UI or POST route. | **MISSING** | B2 |
| 2 | `39_F_Agreement` — E-sign agreement | Payout bank form exists; agreement & e-sign consent missing. | **MISSING** | B2 |
| 3 | `35_S_Withdraw` — Student withdraw & refund | Admin refund queue exists (`refund_flow`); student self-serve flow missing. | **MISSING** | B1 |
| 4 | `28_S_Offline` — Student offline slip upload | `offline_payment_proofs` DB table exists; student upload UI/route missing. | **MISSING** | B1 |
| 5 | `29_S_Expired` — Expired & late payment states | Backend notices exist behind `seat_hold`/`late_payment` (OFF); dedicated UI missing. | **FAIL** | B1 |
| 6 | `24_V_Status` — Maintenance & status | `site_controls` pauses intake on `/apply`; dedicated `/status` page missing. | **MISSING** | B3 |
| 7 | `06_StaffToday` — Shift handover | `/staff` portal exists; shift handover notes UI/POST route missing. | **FAIL** | B3 |
| 8 | `45_F_Flags` — Faculty proctoring flags | Generic `AcademicDesk` section at `/faculty/academic#ax-flags` (flag OFF). | **FAIL** | B2 |
| 9 | `46_F_Dispute` — Marks question | Generic `AcademicDesk` section at `/faculty/academic#ax-disputes` (flag OFF). | **FAIL** | B2 |
| 10 | `48_F_Feedback` — Faculty feedback | Minimal table at `/faculty/academic#ax-feedback` (flag OFF); no dedicated insights view. | **FAIL** | B2 |
| 11 | `53_T_Flags` — Staff proctoring queue | Generic `/staff/academic#ax-flags` (academic role only, flag OFF); no `/staff/proctoring`. | **FAIL** | B3 |
| 12 | `25_V_Waitlist` — Notify-me & waitlist | Implemented in `WaitlistSlot` on `/courses/[slug]` + `/waitlist/join` (flag `waitlist_notify` OFF). | **PASS** | A2 |
| 13 | `15_AdminRefunds` — Admin refunds view | Embedded in `finance-overview` (`PaymentCases`, flag `refund_flow` OFF); no dedicated `view=refunds`. | **FAIL** | B3 |
| 14 | `62_A_Chargeback` — Chargeback case | Embedded in `finance-overview` (`PaymentCases`, flag `chargeback_dispute` OFF); no dedicated view. | **FAIL** | B3 |
| 15 | `66_A_Postpone` — Postpone or cancel | Implemented at `/admin/batch-ops` (flag `batch_postpone_cancel` OFF); `s3-admin.css` polish unimported & no `/admin` nav link. | **FAIL** | B3 |
| 16 | `70_A_Insights` — Insights | Implemented at `/admin/reports` & `/staff/reports` (flag `reports_insights` OFF); no `/admin` nav entry. | **FAIL** | B3 |
| 17 | `71_A_Data` — Data requests | Implemented at `/admin/data-requests` (flag `student_data_requests` OFF); verified 200 OK. | **PASS** | A5 |
