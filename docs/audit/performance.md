# Area P: performance and scale (target: ~100,000 students)

Scope: ShortCourseStudio on develop (vinext / Cloudflare Workers, D1 through `env.DB`). All measurements were made **locally in Miniflare with a local SQLite D1**. Nothing here was run against production, nothing was sent anywhere, no production migration was run.

## Read this first: what these numbers are and are not

- The timings are **Miniflare timings, not production timings**. Miniflare runs the same worker code on local SQLite on one machine. Real D1 adds network round trips per query, Worker CPU limits, and a different SQLite build. Use the numbers to compare *before* and *after* on the same machine, not to promise a latency in production.
- The harness itself costs a few ms per D1 call (`SELECT 1` measured 7 to 20 ms). `--explain` prints this floor.
- Some of the "before" rows are 25 s time-outs. That only means "more than 25 s on this machine", not an exact figure.
- The seeded data is synthetic and uniform. Real data will be more skewed (a few huge batches), so treat the results as an order-of-magnitude check.

## Limits I relied on (from docs, **not verified**)

I did not test these on real Cloudflare. They come from the Cloudflare documentation as I remember it, and should be re-checked before relying on them:

- D1: at most 100 bound parameters per statement. About 1,000 queries per Worker invocation on the paid plan (50 on free). A Worker can keep about 6 D1 connections open at once.
- Workers: a CPU time limit per request, 128 MB memory, a subrequest cap per invocation (email / SMS fetches count).
- D1 `batch()` runs the statements together, but very large batches are not something I verified. I kept every batch at 40 statements or fewer, and every `IN (...)` list at 90 ids or fewer.

## Method

1. `scripts/loadtest-seed.mjs` builds a local D1 with: 100,000 student accounts, 150,000 applications over 40 courses and about 240 batches (paid, waived, unpaid, declined mixed), 105,000 learning records with issued certificates, 315,000 test attempts, 300,000 student notifications, plus support, refunds, late payments, webhook events, feedback, audit rows, bulk messages, mail log, seat holds, faculty and payout data. It refuses to run unless `--persist` points to a new/empty local directory (or one that already has the `.scs-loadtest` marker), refuses if `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` are set, and rejects URLs. Seeding takes about 20 s.
2. `scripts/loadtest-run.mjs` boots the **built** worker (`dist/server`) in Miniflare on that data and requests about 95 pages as the right role (public, student, faculty, admin, and the four staff roles). It does 1 warm-up and N timed requests per page and prints p50 / max / size. It also does a student sign-in with a wrong password (runs the full PBKDF2). `--explain` runs `EXPLAIN QUERY PLAN` for about 59 copies of the real hot SQL (`scripts/loadtest-queries.mjs`; keep it in sync if the SQL changes).
3. Static read of the code for unbounded pages, query-in-loop, and heavy work in a request.

### Exact commands

```
npm ci && npm run build
cp -r dist/server /tmp/dist-before          # only when you want to measure an older build
# Baseline data: all migrations except 0061
node scripts/loadtest-seed.mjs --persist /tmp/lt-before --skip 0061
cp -r /tmp/lt-before /tmp/lt-after
# Before: older build, no 0061
node scripts/loadtest-run.mjs --persist /tmp/lt-before --dist /tmp/dist-before --samples 3 --timeout 25 --json before.json
# After: new build, 0061 applied by the runner
node scripts/loadtest-run.mjs --persist /tmp/lt-after --apply 0061 --samples 3 --timeout 25 --json after.json
# Query plans
node scripts/loadtest-run.mjs --persist /tmp/lt-after --explain
```

"Before" is develop at commit 46869db built unchanged. "After" is this change. Regression tests: `node --test tests/audit-performance.mjs` (11 tests).

## Results (p50 ms, Miniflare, 100k students / 150k applications)

| Page | Before | After |
|---|---:|---:|
| Admin overview | 3,965 | 948 |
| Admin student directory (default) | timeout >25,000 | 132 |
| Student directory, page 400 | timeout | 161 |
| Student directory, search by email | timeout | 237 |
| Student directory, by course | timeout | 197 |
| Student directory, enrolled only | timeout | 785 |
| Registered accounts, page 3 | timeout (hung >100 s) | 143 |
| Admin batches (pick course) | 1,198 | 542 (first 500 only; page 2: 448) |
| Applications page 1000 | 1,150 | 124 |
| Applications exceptions=all | 777 | 119 |
| Applications list | 539 | 122 |
| Public home | 477 | 47 |
| Public course catalogue | 560 | 73 |
| Public course page | 1,000 | 34 |
| Programmes list | 532 | 22 |
| Apply form | 562 | 23 |
| Student dashboard | 433 | 42 |
| Admin courses (admissions) | 592 | 188 |
| Faculty directory | 760 | 235 |
| Finance overview / ledger | 613 / 618 | 217 / 189 |
| Oversight | 617 | 293 |
| Admin reports | 733 | 634 |
| Staff reports | 704 | 540 |
| Programme reports | 1,192 | 974 (**not fixed**) |
| Programme report CSV | 1,164 | 911 (**not fixed**) |
| Applications CSV page 500 | 316 | 6 |
| Student sign-in (wrong password) | 89 | 83 (**not changed**) |

The first-row timeouts were the first full run hanging for more than 100 s on the registered-accounts list. After the change every list page I measured finishes under 1 s on this machine, including the 150k-row pages.

Query plans: before the change 23 of the 58 hot queries had a full-table scan. After migration 0061 and the code changes, 4 of 59 remain (details in the findings). The `getCourses` scan in that list is a copy of the old SQL; the live code now skips it when no seat limit is set.

## Findings

Severity is my own assessment for a 100k-student launch.

### Critical (fixed)
1. **Registered accounts list is O(N²).** Two correlated `COUNT(*)` subqueries in the SELECT list ran for every one of 100k accounts before `LIMIT`. Never finished in 100 s. Fixed in `lib/admin-students.ts` (`listRegisteredStudentAccounts`): page of 15 accounts is cut first, counts run for 15 rows. Verified: SQL equality test old vs new and 143 ms on 100k.
2. **Student directory default view** ran a window function over every application and a join with grouped counts (timeout). Fixed in `lib/admin-students.ts`: a fast path for the unfiltered default view (newest application per person, counts for the 25 people on the page only), the filtered query restricted to matching people first. Output rows are identical to the old SQL; test `student directory` compares the people, order and total for the default view, search, course, status and deep pages against a copy of the old query.

### High (fixed)
3. **Admin overview** loaded every account and every recent application row in JS to build charts (3.9 s). Now SQL `GROUP BY` day (`app/admin/overview-charts.tsx`), same IST day boundaries (tested, including accounts stored in seconds).
4. **Oversight revenue** loaded all paid applications to bucket by month. Now SQL `GROUP BY` month with the same IST rule (tested with a 30 June 19:00Z boundary row).
5. **Seat count on every page that lists courses** (`getCourses` in `lib/enrollment.ts`) ran a correlated count for each of about 240 batch rows, even when no seat limit exists. Now only computed when a limit is set (tested: limit reached closes, limit not reached opens, no limit opens). Public pages dropped from 0.5 to 1 s to 20 to 70 ms.
6. **Create batch from applicants** used about 4 queries per student sequentially (about 2,000 for the 500 maximum), which is far beyond the per-request query budget in the docs. Now moved in D1 batches of 20 students × 3 statements, with the old sequential path kept as a fallback if a group fails. Tested with 45 students (several groups): all moved, seat holds follow, one notice per linked student, none for students without an account.
7. **Admin Batches picker** loaded every waiting student (and read the pool twice). Now paged 500 at a time (500 is also the max per batch) with a simple Previous / Next line; the filters keep working. Tested with 620 waiting students.
8. **Missing indexes**, added in `drizzle/0061_perf_indexes.sql` (additive, `CREATE INDEX IF NOT EXISTS` only, safe to run twice):
   `applications_email_norm`, `applications_created`, `applications_payment_created`, `applications_submitted_by`, `student_accounts_created`, `admin_audit_target`, `admin_audit_created`, `applicant_support_status_created`, `payment_refunds_status_updated`, and a partial index `assessment_attempts_flagged`. Verified by `EXPLAIN QUERY PLAN` in the tests and the explain run (deep applications page 1,667 to 45 ms; student history by email no longer scans).
   Cost: more storage and slightly slower writes on `applications` (four new indexes). Not measured; I expect it to be small compared with the read wins.

### Medium
9. **Mass notification loops** (fixed): `notifyBatch`, `announceBatch` (in-app notices), and the question void / re-score notices inserted or looked up one student at a time. Now batched in groups of 40 and `IN` lists of 90, with the same text and truncation. Emails in `announceBatch` are sent 5 at a time instead of one after another. Test covers `notifyBatch` through the real assessment route (one per linked student, same title / body / link). `announceBatch` and the re-score path are covered only by the existing swarm2-academic, batch-automation and batch-system tests, not by a new assertion.
10. **`batchOverview`** looped courses one after another; now parallel. The number of queries is unchanged (about 3 per course), so this is a latency improvement only.
11. **Aggregate reports** (programme report and its CSV, funnel, admin / staff reports) walk all rows and take about 0.5 to 1 s at 150k applications. **Not fixed.** A rewrite (or a summary table refreshed by the tick) is a design change; I only measured that `COUNT(DISTINCT)` costs about half of the programme query. They are admin-only pages and do not grow per request after this size, but they will keep growing linearly.
12. **`LIMIT 300` on batches** in `lib/reports-insights.ts` (funnel, batch picker, payout assignment picker) silently dropped rows beyond 300, and the overall funnel was summed from those truncated rows (so its totals were wrong past 300 batches). **Fixed**: the three lists are paged (300 per page) and the page says "Showing the first 300 of N batches." (or "Showing batches 301 to N of N." on later pages) with Previous/Next links; the overall funnel and totals now come from one aggregate query over every application; a batch named in the checklist link is used even when it is not on the visible page; the payout picker has a search box (faculty, course or batch). Test `tests/audit-reports-cap.mjs` (340 batches, 320 assignments).
13. **`runBatchTick`** runs from the admin Batches page every time (`force:true`) and from `getCourses` once per window. Per course it does about 3 queries. **Not changed**; throttled, and I did not measure it separately.
14. **Student directory "enrolled only"** filter still takes about 0.8 s at 150k rows because it needs counts for everyone before it can filter. **Not fixed.**

### Not fixed, by design or out of scope
15. **Password hashing**: PBKDF2 with 600,000 iterations (pure-JS fallback when the native call is capped). The format has no iteration count, so changing it needs a versioned hash and a migration of logins. Measured about 83 to 90 ms per attempt in Miniflare only. **Real Worker CPU cost is not verified**; if the Worker CPU limit is hit on login this is the first place to look.
16. **`lib/data-reset.ts` owner backup** does `SELECT *` on every table into memory. At 100k students this is likely to exceed the 128 MB memory limit. Owner-only, **not fixed**; it needs to be streamed or exported by table.
17. **Email fan-out**: sending to a batch is still one fetch per recipient (5 in parallel). A very large batch will hit the subrequest cap. Needs a queue. **Not fixed.**
18. **Deep `OFFSET` paging** stays linear; the indexes make it cheap (45 ms at page 1000) but not constant.
19. **Substring search** (`instr(lower(...))`) cannot use an index: full scan, about 250 ms at 150k rows.
20. `student_notifications.created_at` is sometimes written as an ISO string into an integer column (existing behaviour in `note()`); I kept it as it was.
21. Faculty directory page was about 740 KB for 60 faculty. **Cause found and fixed.** Not images or inline data: every faculty card (head, money line, assigned batches, the whole closed "Edit faculty profile" form with the photo editor) was written twice, once as HTML and once again in the streamed page data that React Server Components add to each page (about 4.2 KB per card each). The cards are now one client component (`app/admin/faculty-card.tsx`), so the streamed data carries only a small props object per card. The rendered HTML is identical (checked by comparing the HTML before and after with React's comment markers removed: 0 differences), so the look is unchanged. Measured with 60 faculty x 4 assigned batches: 786,869 bytes before, 476,980 after (-39%). The remaining weight is the HTML itself (about 3.7 KB per card because the edit form is in the page); cutting it further would mean loading the form on demand, which changes behaviour, so it was not done. Test `tests/audit-performance-notes.mjs`; the card is also loaded in real Chrome by `tests/qa-browser.mjs` (no hydration error).
22. **Caching of public reads: not done.** After the `getCourses` fix the public pages take 20 to 70 ms here, so I did not add a cache that could show a stale seat count or closed batch.

Remaining plans after the change: `getCourses` settings read, `course_settings` and `admin_audit` list use a full scan on tiny or intentionally unfiltered lists (about 10 ms); `applicant_support` open-first list scans 6k rows (about 10 ms).

## What I did not verify

- Any production behaviour, real D1 latency, real Worker CPU time, and the limits above.
- A runtime count of D1 queries per request (there is no counter; the query numbers above come from reading the code).
- The effect of the new indexes on write speed.
- Concurrent load. Every request was sequential; there was no multi-user test.
- Pages behind feature flags that were off when seeding (the seed turns all flags on except `transactional_emails` and `payment_live_status`), (the note about `staff: programme reports` redirecting (307) for the reports role is resolved, see below).

### Staff "programme reports" 307 (resolved: correct behaviour, not a bug)
`/staff/programme-reports` redirected the load-test user because that user had the general **reports** staff role. `reportScope` in `lib/programme-reports.ts` grants programme reports to the owner, finance staff and programme coordinators / programme finance (`programme_staff`) only. The report shows gross and net collections and instructor remuneration, and the reports role has its own page (`/staff/reports`, linked from the staff home); the staff home never links the reports role to programme reports. So a 307 to `/login?return_to=...` (page) and 403 (CSV) for that role is the designed access rule, the same as for any signed-in person without a programme role. I did not widen access (that is an owner decision). The load-test script was using the wrong identity; it now requests this page as finance staff (`scripts/loadtest-run.mjs`); I did not re-run the 100k load test, so the timing of this page as finance staff is still not measured. Test `tests/audit-performance-notes.mjs` asserts reports role 307/403, admissions 307, finance 200, owner 200.
