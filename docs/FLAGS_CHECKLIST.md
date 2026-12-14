# Feature flags checklist (42 flags, all OFF by default)

Where: sign in as Admin, open `/admin/payments/flags`. Every change is written to the audit log.
Turn ON one group at a time, test, then go to the next. Email flags need the Resend key first.

## A. Turn ON before real students arrive (low risk, student-facing basics)
| Flag | Why |
|---|---|
| cookie_notice | Essential cookie notice |
| help_search | Search in the help centre |
| calendar_ics | "Add to calendar" links |
| device_check | Student device check before tests |
| test_next_steps | Test attempt rules and next steps |
| student_feedback | Feedback after classes |
| certificate_lifecycle | Certificate issue, revoke, reissue |
| support_threads | Student support tickets with replies |
| support_templates | Ready reply templates for support staff |
| staff_today | Staff "today" dashboard |

## B. Turn ON after the email setup is done (needs RESEND_API_KEY + sender)
| Flag | Why |
|---|---|
| transactional_emails | Application, payment, decision, certificate mails |
| forgot_password | Password reset by email |
| mail_center | Staff mail to selected students (/admin/mail, /staff/mail) |
Test first: send one mail from /admin/mail to your own address.

## C. Turn ON only after you decide the rule (money or policy)
| Flag | Decision needed |
|---|---|
| seat_hold | Seat hold minutes at payment (default 12) |
| late_payment | Late payment queue rules |
| refund_flow, student_withdraw, chargeback_dispute | Refund policy and who approves |
| offline_payment | Whether slip upload is allowed |
| payment_live_status | Safe once payments are live and rehearsed (Rs 1 test) |
| negative_marking | Marks scheme for day tests |
| marks_dispute, question_void_rescore, makeup_extension, proctoring_review | Exam policy and staff to handle them |
| waitlist_notify, batch_postpone_cancel, bulk_messages | When batches are full or change |
| duplicate_review, student_data_requests | Who handles them |

## D. Faculty, staff and admin tools (turn ON when those teams start)
faculty_invites, faculty_agreement, conduct_reports, backup_class_link, test_preview, office_hours, final_result_link, staff_handover, admin_oversight, conduct_cases, reports_insights, payout_tds_statements

## Order I suggest
1. A (all together) and test as a student.
2. Email setup, then B.
3. Rs 1 payment rehearsal, then C items one by one.
4. D when faculty and staff are onboarded.
