# What SCS already has vs what the Kaksha workflow adds
(Source: repo develop @ 7f80f97 and docs/workflow-matrix.md. Read-only comparison.)

## Already in SCS (keep, restyle only)
Apply, billing address, Razorpay order+verify+webhook+reconcile, test/live mode guard, admin reset of stuck order,
offline payment record, GL Bajaj ID verify => waived, 5-day course, proctored Day tests (3 violations => terminated),
CodeChef final link, attendance/result/certificate issue+revoke, public certificate verify, faculty portal
(slides, tests, proposals, encrypted payout bank), staff roles (admissions/academic/finance/reports), admin audit log,
delegated admins, student delete (paid protected), class reminders, notifications, wishlist, support request.

## Missing in SCS (to build, additive only)
P1: seat hold + Expired + Late payment states; refund flow (request/approve/pending/failed/partial); chargeback "Disputed";
    batch postpone/cancel with bulk message preview; seat limit must count paid/held seats, not abandoned unpaid ones (verify first).
P2: waitlist + notify-me; marks question (dispute); void/re-score a test question; make-up/extension request;
    student feedback form; support ticket thread (internal notes, status, reply SLA); student data download/delete request;
    certificate states Held/Corrected/Reissued; faculty payout statement (TDS); daily reconciliation report; admin funnel insights.
P3: coupons/scholarships; subjective grading, negative marking, retakes; account merge; GST invoice; WhatsApp two-way.
