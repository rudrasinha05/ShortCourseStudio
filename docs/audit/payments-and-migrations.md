# Audit D: payments, data integrity, background jobs, migration safety

Branch `develop`. Everything was run locally (Miniflare D1, synthetic keys, locally signed fake webhooks, a local stand-in for the gateway and the mail API). Nothing touched production, a real gateway, a real key, or a real notification. Companion document: `docs/audit/migration-runbook.md`.

## Result in one table

| # | Severity | Finding | Status |
|---|---|---|---|
| F1 | Medium | A repeated or racing payment webhook/verify re-sent the payment receipt (e-mail, WhatsApp notice, class-calendar mail) every time. Money and enrolment were not doubled. | **Fixed** |
| F2 | Medium | The owner "clear data" tool failed completely once any expert engagement adjustment or approved term existed (the 0052 append-only triggers refuse the delete, so the whole batch aborts). | **Fixed** |
| F3 | Medium | The batch tick (auto-close, auto-complete, batch-confirmed notice, waitlist) stopped at the first batch that raised an error, so every later batch was skipped, and the 10-minute window was already used up. | **Fixed** |
| F4 | Low | `savePolicy` (the shared saver) would accept installments for an independent programme if called from anywhere except the admin route that already blocks it. | **Fixed** (defence in depth) |
| F5 | Low | `batch_postpone_cancel` (flag off by default): the claim row is written before the effects, so a failure half-way leaves a batch that says "already applied" with the change missing. | **Fixed** (flag stays OFF). Test `audit-lifecycle-atomic` |
| F6 | Low | Five tables hold an `application_id` with no foreign key (`assessment_attempts`, `assessment_sessions`, `device_check_logs`, `conduct_reports`, `final_assessment_results`). Student deletion only removes unprotected (unpaid, unaccepted) students, so only `device_check_logs` can be left behind there. | Not fixed, see below |
| F7 | Low | A very large batch (hundreds of students) sends one e-mail request per student inside the tick, which runs inside an ordinary page load. On Workers this can hit the per-request subrequest limit. In-app notes were one database call per student; they are now grouped in 50s. | Partly fixed (notes). E-mail loop not changed, see below |
| F8 | Info | Out-of-order delivery (a refund event arriving before its capture) is parked and replayed only when `refund_flow` / `chargeback_dispute` is on. With the flags off (default) the legacy handler only logs it. | Not fixed, by design |

Counts: 0 High, 3 Medium (all fixed), 4 Low + 1 Info (2 fixed, 3 not fixed with reasons).

## How it was verified

| Test file | Tests | What it proves |
|---|---|---|
| `tests/audit-payments.mjs` | 4 | double delivery, race, amount tampering, signatures, abandoned/failed payments, flags off and unreachable, installments guard |
| `tests/audit-data-and-jobs.mjs` | 5 | unique constraints, certificate numbers under concurrency, owner reset with ledger rows, batch tick isolation and repeat safety, capacity not oversold |
| `tests/audit-migrations.mjs` | 4 | all migrations apply, later ones additive and re-run safe, 0047 data survives unchanged, journal order, the checker itself detects a lost or changed row |
| `tests/audit-skew.mjs` | 1 | new code on an un-migrated 0047 database does not crash |
| `tests/audit-lifecycle-atomic.mjs` | 1 | F5: postpone/cancel is all-or-nothing at its core and repeat-safe with failure injection at each later step |

Regression evidence (tests were first run against the original build): F1 showed **3 receipts for 3 deliveries of one capture**; F2 returned **409 "Nothing was deleted"**; F3 left the healthy batch **open** after a faulty batch. After the fixes the same tests pass.

Existing suites that touch the changed files were re-run (see the commit message / final report for the list and results).

## 1. Payment lifecycle

Checked in `app/api/[...path]/route.ts`, `lib/enrollment.ts`, `lib/payment-lifecycle.ts`, `lib/billing.ts`.

| Question | Answer | Proof |
|---|---|---|
| Does a double webhook delivery double-credit or double-enrol? | No. The update is guarded by `payment_state='unpaid' AND payment_id IS NULL`; a second, different payment on the same order returns 409 and changes nothing. | `audit-payments` test 1 (three deliveries, then a different payment id) |
| Double notification on redelivery | **Was a bug (F1).** Fixed: only the single statement that moves unpaid to paid may enrol and notify; a replay still reports success but sends nothing. | `audit-payments` test 1: one receipt |
| Race between verify and webhook | Safe after the F1 fix: one winner, one receipt, one row per payment id (also protected by the unique index on `applications.payment_id`). | `audit-payments` test 1 (webhook, verify, webhook at once) |
| Amount tampering | The client never sends the fee. The order amount comes from the application row, which was written inside the same SQL statement that created the application (`batch_rules.fee_paise` or the default). Extra `amount`/`fee`/`currency` fields in the order request are ignored. A fee change after the order does not change what the order must pay. A captured webhook with a different amount, currency or status credits nothing and is written to the audit log. Verify also re-reads the payment from the gateway and compares order, amount and currency. | `audit-payments` test 2 |
| Signature verification | Webhook: HMAC over the raw body with the webhook secret, constant-time compare; missing, wrong-secret, or body-modified signature gives 401. Verify: HMAC `order|payment` with the key secret; forged signature, wrong order, other student's application all refused (400/404). | `audit-payments` test 2 |
| Failed / abandoned / pending | `payment.failed` and `payment.authorized` never enrol. A verify for an authorized-but-not-captured payment answers 202 pending and grants no access. The order stays reusable for a retry. A genuine capture afterwards completes once. | `audit-payments` test 2 |
| Partial refunds | With flags off, the legacy handler logs each partial refund once per refund id and refunds the seat only when the partials add up to the full fee. A full refund ends access. Re-covered by the existing `payments-production` and `swarm2-payments-lifecycle` suites. | existing suites pass |
| Refund / withdraw / chargeback / late-payment flags | Default off (saved value absent means off; only an explicit `true` turns one on). With them off: the admin lifecycle endpoint answers 404 for every operation and writes nothing; student withdraw returns 404; the refund and chargeback admin pages return 404; a gateway dispute or refund event creates no refund/dispute/late-payment row and no webhook-event row; the saved defaults on the flags page are all unchecked. The legacy gateway-originated refund handler (flag-independent, pre-existing) is a gateway event, not the refund feature. | `audit-payments` test 3 |
| Installments for the independent programme | Full upfront only. There is no installment code in checkout at all (the policy field is stored but nothing in checkout reads it). The admin route refuses installments for an independent programme (`tests/programmes-admin.mjs` line 78) and, after F4, so does the shared saver. | source search + `audit-payments` test 4 (source assertion; the library function cannot be called from outside the worker) |
| Receipt generation | `app/apply/receipt/page.tsx` shows the stored amount and states it is not a GST tax invoice. | read |
| GST / rounding in paise | There is no GST calculation anywhere in the code. Fees are whole paise: admin input is validated as up to 6 digits and 2 decimals and converted with `Math.round(x*100)`; every comparison is on integer paise (`Number.isSafeInteger`). If GST is ever required, that is a new feature, not a rounding bug. | read, `lib/admin-controls.ts` lines 139-140, 332 |

## 2. Data integrity

| Check | Result | Proof |
|---|---|---|
| One application per student, course and batch | unique index `slug+batch+email`; three simultaneous applications from one student give one row | `audit-data-and-jobs` tests 1 and 5 |
| One application per gateway order and per gateway payment | unique indexes on `order_id` and `payment_id` | test 1 |
| One certificate number per student, numbers never repeat | unique index on `learning_records.certificate_id`; the serial comes from one atomic `UPDATE ... RETURNING`; 14 students clicked 3 times each at once gave 14 different numbers, 14 audit rows | test 2 |
| Replayed gateway events | `payment_webhook_events` primary key, `late_payments.payment_id`, `payment_disputes.gateway_dispute_id`, `payment_refunds.gateway_refund_id` are unique | test 1 (+ schema scan) |
| Orphans | 14 child tables have a real foreign key with `ON DELETE CASCADE` to `applications` (foreign keys are on in D1), and inserting a payment row for a missing application is refused. Five tables have none (F6). | test 1, schema scan |
| Multi-step writes that must be atomic | Late-payment move/refund, refund request, student deletion, data reset, certificate reissue use `db.batch` (one transaction) or a single guarded statement. Application creation and the capacity check are one statement: 8 simultaneous applications for a 3-seat batch gave exactly 3. The one place that is not atomic is F5. | test 5, read |

## 3. Background jobs

There is no cron on this platform. The batch tick runs lazily from page loads and the admin Batches page, at most once per 10 minutes. Class reminders run from a protected endpoint driven by an external schedule.

| Job | Safe twice? | Bounded? | Errors |
|---|---|---|---|
| Batch tick (close at start, auto-complete, batch confirmed, waitlist roll) | Yes: each step is guarded (`status='open'`, `closedAtStart`, `confirmedAt`). Three forced runs gave one close audit row per batch and one "batch confirmed" note per student. | One pass over `course_settings` (one row per course). Window claim prevents overlapping runs. F7 for very large batches. | **F3 fixed**: a failing batch is skipped and reported in `failed`, the others are processed. |
| Auto-open of admission (inside `getCourses`) | Yes: `UPDATE ... WHERE status='soon'`. | One statement batch. | Not wrapped by its own catch inside `getCourses`; behaviour under a database fault was not tested. |
| Class reminders | Yes: each message claims `event_key` first (`ON CONFLICT DO NOTHING`), so a second run skips it. A failed send is not retried automatically on purpose. | 12 messages per invocation, sessions limited to the next 24 hours and 400 sessions. | A send error marks that message failed and the loop continues. Covered by `tests/class-reminders.mjs`. |

## 4. Migrations

Full evidence and the production procedure are in `docs/audit/migration-runbook.md`. Summary: all 50 files apply in order to a fresh database; migrations after 0047 contain only `CREATE ... IF NOT EXISTS` and `INSERT OR IGNORE`; a database seeded at 0047 kept every row of every old table unchanged (count and checksum) and was unchanged by two further re-runs; the only change to an existing table is one hidden row in `programs`; the upgraded schema equals a fresh schema; new code on an un-migrated database does not crash. No migration was added by this audit.

## Not fixed, and why

* **F5** (batch postpone/cancel claim written first): **fixed** in `lib/batch-operations.ts` `applyLifecycle`, no migration. (1) The audit row, the schedule/status change and the claim row (`batch_lifecycle_events`) are now one `db.batch` transaction, and the first two are guarded by "no claim for this key yet", so a failure leaves nothing behind and a concurrent double submit changes nothing. (2) The follow-ups (student notices, refund review audit rows, `cancelledAt`, refund requests) run after it and are idempotent: notices use the fixed id `lifecycle:<key>:<student>` with `INSERT OR IGNORE`, audit rows use `NOT EXISTS`, refund requests already derive a fixed id from application + key. (3) The last step writes one audit row `batch change completed` (next = key). A request key whose event row exists but has no such row is an unfinished change: submitting the same key again finishes it from the stored record (same action, slug, batch, message) and reports `applied`; a finished key is still reported as a duplicate; a key reused for a different change is refused. Student notice time is the event time, so a resumed notice looks the same as the first attempt. Events created by the old code would have no completion row, but the flag has been off since it was added, so none exist in production (not verified against the live database). The `refund review needed` audit text now ends with the request key, which is what makes that row repeat-safe.
  Failure-injection test `tests/audit-lifecycle-atomic.mjs` (SQLite triggers abort one kind of write while a switch is set): core failure leaves no claim/schedule/audit change; notice failure, refund failure and completion-row failure are each repeated with the same key and end with exactly one notice per student, one refund request per paid student, one `cancel batch` audit row and one completion row; the test fails on the old code. The flag is still OFF.
* **F6** (`application_id` without foreign key): fixing needs a table rebuild, which cannot be done additively. The reachable leftover is advisory device-check telemetry for a student deleted while unpaid. Owner decision whether to purge it by hand.
* **F7** (e-mail loop for very large batches): a proper fix is a queue or a scheduled job, which this platform does not offer. Until then, keep `transactional_emails` off, or announce batches larger than about 200 students from an external schedule.
* **F8**: the parking of early refund/dispute events is part of the flagged lifecycle by design; turning that on is a policy decision.

## Not verified

* How the Sites publish step records and applies migrations (only the README statement exists in the repo).
* Whether the platform offers D1 export or point-in-time restore.
* The old production build against the new schema (reasoned from additivity, not run).
* The live gateway: nothing here talks to Razorpay. Signature scheme and field names are taken from the code and the synthetic tests, not from a live account.
* Workers subrequest limits for F7 (depends on the hosting plan).
* Page content on an un-migrated database: only status codes below 500 were checked.
* GST/tax invoicing: not implemented, so nothing to test.

## Run it

```sh
npm run build
node --test tests/audit-payments.mjs tests/audit-data-and-jobs.mjs tests/audit-migrations.mjs tests/audit-skew.mjs
```
