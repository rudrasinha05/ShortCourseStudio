# Screen index (PNG + static HTML per row). Right column = the SCS route it maps to; NEW = does not exist in SCS yet.

| File | Screen | SCS route |
|---|---|---|
| 01_Main | Course detail (visitor) | /courses/[slug] |
| 02_PhonePending | Payment pending (phone) | /apply/payment (pending state, mobile) |
| 03_StudentHome | Student home | /student?view=overview |
| 04_TestScreen | Daily test (proctored) | /student/assessment |
| 05_FacultyDay | Faculty: class day | /faculty?view=teaching |
| 06_StaffToday | Staff: today's work | /staff |
| 07_AdminOverview | Admin: overview | /admin?section=overview |
| 08_SignUp | Sign up and profile | /login + /profile/complete |
| 09_Apply | Apply: review and pay | /apply + /apply/billing + /apply/payment |
| 10_AppStatus | Application status | /application-status + /student?view=applications |
| 11_ClassDay | Student: class day | /student?view=courses&course=<id> |
| 12_Certificate | Certificate and verify page | /student?view=courses (certificate) + /certificate |
| 13_Support | Student: support | /student?view=support |
| 14_StaffID | Staff: ID check | /admin/college-ids/[student] (and staff admissions review) |
| 15_AdminRefunds | Admin: refunds | NEW: /admin?section=finance&view=refunds |
| 16_AdminBatch | Admin: create a batch | /admin?section=courses&view=batch (Launch a batch) |
| 17_FacultyProposal | Faculty: course proposal | /faculty?view=proposals |
| 18_V_Home | Home | / |
| 19_V_Catalogue | Course catalogue | /courses |
| 20_V_SignIn | Sign in | /login |
| 21_V_Verify | Verify a certificate | /certificate |
| 22_V_FAQ | FAQ and contact | /faq + /contact + /help |
| 23_V_Policy | Refund policy page | /refund-policy (+ /terms, /privacy) |
| 24_V_Status | Maintenance and system status | maintenance / site paused page (site_controls) |
| 25_V_Waitlist | Notify me and waitlist | NEW: waitlist / notify-me on /courses/[slug] |
| 26_S_ChooseBatch | Apply: choose batch | /apply (batch choice) |
| 27_S_PayFailed | Payment failed | /apply/payment (failed state) |
| 28_S_Offline | Pay offline: upload proof | NEW student offline-payment proof (admin side exists) |
| 29_S_Expired | Seat expired and late payment | NEW: expired + late payment states on /application-status |
| 30_S_DeviceCheck | Device check | NEW: device check before /student/assessment |
| 31_S_Final | Final assessment | /student?view=courses (CodeChef final step) |
| 32_S_Result | Result page | /student?view=courses (result) |
| 33_S_Feedback | Feedback | NEW |
| 34_S_MyCourses | My courses and receipts | /student?view=courses |
| 35_S_Withdraw | Withdraw and refund | NEW (needs refund flow) |
| 36_S_Account | Account and data | /profile + NEW data download/delete |
| 37_S_Notifs | Notifications | /student/notifications |
| 38_F_Signup | Faculty sign up and verification | /faculty/login + onboarding |
| 39_F_Agreement | Faculty agreement and payout details | /faculty?view=profile + view=income (bank) |
| 40_F_Dashboard | Faculty dashboard | /faculty?view=overview |
| 41_F_Invite | Accept a batch | NEW: accept/decline batch assignment |
| 42_F_TestBuilder | Build a daily test | /faculty?view=teaching (day test authoring) |
| 43_F_LiveClass | Faculty: live class panel | /faculty?view=teaching |
| 44_F_Grading | Grade subjective answers | P3: subjective grading |
| 45_F_Flags | Proctoring flags review | NEW: proctoring flag review |
| 46_F_Dispute | Marks question | NEW: marks question |
| 47_F_Payout | Payout statement | /faculty?view=income (+ NEW statement) |
| 48_F_Feedback | Feedback and insights | NEW |
| 49_T_App360 | Application 360 view | /staff + /admin?section=students&view=applications |
| 50_T_Match | Match a payment | /admin?section=finance (payment exceptions) |
| 51_T_Offline | Verify offline payment | /admin?section=finance (offline payment) |
| 52_T_ClassMonitor | Staff: class and test live monitor | /staff (academic role) |
| 53_T_Flags | Proctoring queue | NEW |
| 54_T_Support | Support desk: ticket | /admin?section=students&view=support |
| 55_T_Bulk | Bulk message with preview | NEW: bulk message with preview |
| 56_T_Certs | Generate certificates | /admin?section=students (certificate issue) |
| 57_T_Reports | Reports | /admin?section=reports&view=summary |
| 58_A_Admissions | Admissions table | /admin?section=students&view=applications |
| 59_A_Waive | Waive, manual enrol, merge | /admin?section=students (waive / manual enrol) |
| 60_A_Ledger | Finance ledger | /admin?section=finance |
| 61_A_Recon | Reconciliation and webhook health | /admin?section=finance (reconciliation) |
| 62_A_Chargeback | Chargeback case | NEW |
| 63_A_Payouts | Faculty payout approval | /admin?section=faculty&view=assignments |
| 64_A_Proposals | Review a course proposal | /admin?section=faculty&view=proposals |
| 65_A_Courses | Courses and batches list | /admin?section=courses |
| 66_A_Postpone | Postpone or cancel a batch | NEW |
| 67_A_Settings | Settings: payments and providers | /admin?section=website&view=controls + payments readiness |
| 68_A_Roles | Roles and audit log | /admin?section=permissions + /admin?section=reports&view=audit |
| 69_A_Certs | Certificate templates and revoke | /admin?section=students (revoke/reissue) |
| 70_A_Insights | Insights | NEW funnel (reports) |
| 71_A_Data | Data requests and retention | NEW data requests |
| 72_A_BatchPage | Batch detail with roster | /admin?section=reports&view=summary (batch detail) |
| 73_P_Home | Phone: student home | /student (mobile) |
| 74_P_Course | Phone: course detail | /courses/[slug] (mobile) |
| 75_P_Pay | Phone: pay and hold | /apply/payment (mobile) |
| 76_P_Test | Phone: test question | /student/assessment (mobile) |
| 77_P_Cert | Phone: certificate | /certificate (mobile) |
| 78_P_Status | Phone: payment pending | /apply/payment pending (mobile) |
