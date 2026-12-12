# Kaksha Reference — Backend & Feature Gaps (`fidelity-gaps.md`)

This document lists visual/functional elements present in [`docs/kaksha-reference/screens/`](../kaksha-reference/screens/INDEX.md) that **Short Course Studio (SCS)** does **not** currently have backend data, integrations, or enabled workflows for, so they were **not** fabricated in the Swarm 3 frontend rebuild (consistent with [`docs/kaksha-reference/scs-gap-list.md`](../kaksha-reference/scs-gap-list.md)).

---

## 1. Reference Elements With No SCS Backend / Feature

| Screen(s) | Reference Element | SCS Status / Reason Not Invented |
|---|---|---|
| `18_V_Home` | `[ photo: students in a live class ]` hero photo & per-card `4 seats left` / `Waitlist open` on Home | SCS has no class-photo media gallery; Home preserves the animated `.hero3d` shield and displays catalogue/intake summary stats from `course_settings`. |
| `20_V_SignIn` | Phone/email 6-digit SMS/email OTP login (`Send code`) + 10-min wrong-code lock alert | Student/Staff/Faculty/Admin auth in SCS uses username/email + password and Google/GitHub OAuth (contact-OTP exists only for profile contact verification, not passwordless login). |
| `01_Main`, `74_P_Course` | Course hero photo (`74_P_Course`), `31 of 40 seats taken` live progress meter, pre-login `Ask Student Support` link | Courses have no hero image assets in DB; seat-progress meter requires seat-hold counting (`seat_hold` flag); support tickets require student sign-in (`/student?view=support` or public `/contact`). |
| `09_Apply`, `02_PhonePending`, `28_S_Offline`, `75_P_Pay`, `78_P_Status` | `Coupon FIRST100 - ₹0`, `GST 18%` tax split (`₹1,271 + ₹229`), same-time batch overlap warning, student offline-payment slip upload, live auto-polling UPI pending screen | Coupon/scholarship codes and GST tax invoicing are P3 (`scs-gap-list.md`). There is no timetable-overlap detector or student-side offline slip upload UI (offline payment recording is admin-side). |
| `04_TestScreen`, `76_P_Test`, `44_F_Grading` | Live webcam `Camera on` stream pill, per-question marks (`2 marks`), amber `Mark for review` state, subjective answer grading | SCS proctoring (`proctoring_review`) logs fullscreen/tab-switch/blur violations (3 strikes terminate); it does not capture or stream webcam video. Daily tests are objective MCQs (subjective grading, negative marking, and retakes are P3). |
| `11_ClassDay`, `03_StudentHome`, `30_S_DeviceCheck`, `35_S_Withdraw` | `Add to calendar` (`.ics`) button, live minute countdown (`Join class in 42 min`), automatic Webex join-duration tracking (`Attended 2 h 58 min`), bandwidth speed test (`18 Mbps`), student self-serve `Withdraw and refund` | No `.ics` generator or Webex join-duration webhook exists. `/student/assessment/device-check` checks camera/mic/fullscreen/browser capabilities rather than Mbps bandwidth. Refunds are admin-processed (`refund_flow` flag). |
| `12_Certificate`, `77_P_Cert` | Embedded QR code on certificate preview, `Add to LinkedIn` button, `Request a correction` button | SCS renders `/sample-certificate.pdf` and verifies certificate IDs on `/certificate`; QR image generation and LinkedIn credential deep-linking do not exist on `/certificate`. |
| `38_F_Signup`, `39_F_Agreement`, `40_F_Dashboard`, `41_F_Invite`, `05_FacultyDay`, `43_F_LiveClass`, `48_F_Feedback` | Accept/decline batch invitation (`41_F_Invite`), e-signed faculty agreement (`39_F_Agreement`), `Start class` / `Turn on recording` / `Backup link ready` / `Open doubts (3 waiting)` live controls, `Average rating 4.6` KPI | Admin assigns faculty directly (`faculty_assignments`) without an invite accept/decline state; there is no e-sign agreement table, live Webex session control API, live class doubt queue, or aggregate faculty rating card on `/faculty`. |
| `06_StaffToday`, `52_T_ClassMonitor` | `Read last shift's handover` & `Handover note for the next shift`, live `24 of 31 in class · Recording On` monitor, reply SLA breach counters (`3 are past their reply time`) | SCS has no shift-handover notes table, no live Webex attendance stream, and no support-ticket SLA countdown engine. |
| `59_A_Waive`, `66_A_Postpone`, `70_A_Insights`, `71_A_Data` | Account merge (`59_A_Waive`), two-way WhatsApp inbox (`scs-gap-list.md` P3) | Student account merge and two-way WhatsApp messaging have no backend implementation (WhatsApp reminders are outbound only). |

---

## 2. Implemented Wave 3 / Swarm 2 Features Gated Behind Default-OFF Flags

Per [`lib/feature-flags.ts`](../../lib/feature-flags.ts), 18 additive Swarm 2 workflow flags are stored in `admin_settings` (`swarm2_feature_flags`) and **default to `false` (OFF)** unless enabled in `/admin/payments/flags`. In default renders, UI tied to these flags intentionally stays hidden:

- **Payments & Admissions:** `seat_hold`, `late_payment`, `refund_flow`, `chargeback_dispute`
- **Batch & Comms:** `waitlist_notify`, `batch_postpone_cancel`, `bulk_messages`
- **Academic & Certificates:** `marks_dispute`, `question_void_rescore`, `makeup_extension`, `proctoring_review`, `student_feedback`, `certificate_lifecycle`, `device_check`
- **Support, Data & Reports:** `support_threads`, `student_data_requests`, `reports_insights`, `payout_tds_statements`
