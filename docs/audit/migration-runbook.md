# Migration runbook: applying the multi-programme migrations to production

Scope: every migration after the 0047 baseline (`0048_multi_programme`, `0051_expert_proposals`, `0052_engagements_payouts`). Numbers 0049, 0050 and 0053 onward are not in the repo yet. This audit added **no** migration (slot 0062 stayed unused: nothing needed a schema change).

Nothing in this document was run against production. All evidence comes from a local Miniflare D1 (`tests/audit-migrations.mjs`, `tests/audit-skew.mjs`).

## 1. How production gets migrations (read this first)

| Fact | Source | Status |
|---|---|---|
| The site is published through the Sites / Jarvis hosting flow, not GitHub Actions. | `docs/owner-runbook.md` section 7, `.openai/hosting.json` | stated in repo |
| D1 is the binding `DB`. The id in `dist/server/wrangler.json` is the placeholder `00000000-0000-4000-8000-000000000000`; the real database is attached by the platform. | `dist/server/wrangler.json`, `.openai/hosting.json` | verified |
| "Publishing applies production migrations separately" from the local preview. | `README.md` (Local D1 migrations) | stated in repo |
| Therefore `wrangler d1 migrations apply` against production **cannot** be run from this repo (no real database id, no account config). The production step is the Sites publish. | derived from the two rows above | verified for the repo, **how Sites tracks applied migrations is not visible here: not verified** |
| `npm run db:generate` only generates SQL. It never applies anything. | `package.json`, `drizzle.config.ts` | verified |

Local equivalent (preview database only, from the README):

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0048_multi_programme.sql
```

Do not replay a migration already applied locally. Do not point this command at anything but the local preview.

## 2. What the migrations do (verified by running them)

* Fresh database: all 50 files apply in order without error. 88 tables at 0047 become 105 tables (17 new: 12 from 0048, 2 from 0051, 3 from 0052).
* Every statement after 0047 is one of: `CREATE TABLE IF NOT EXISTS`, `CREATE [UNIQUE] INDEX IF NOT EXISTS`, `CREATE TRIGGER IF NOT EXISTS`, `INSERT OR IGNORE`. No `ALTER`, `DROP`, `DELETE`, `UPDATE` or `REPLACE` (static test, fails the build if one is added).
* Re-running them is safe: a database seeded at 0047 (204 rows over all 88 tables, 40 realistic applications) was upgraded, then upgraded again twice. Row count and SHA-256 checksum of every old table were unchanged, row by row (same rowid, same content).
* The only existing table that changes is `programs`: it gains one row, `scs-independent` with `visible=0` (hidden). No old row changed.
* New seed rows in new tables: `programme_profiles` 2 rows (`step`, `scs-independent`), `programme_policies` 1 row (`scs-independent`, full upfront, installments off, minimum 500 paid).
* The schema of the upgraded database equals the schema of a fresh install (compared statement by statement).
* The three new append-only triggers in 0052 apply only to the new tables `engagement_terms` (approved rows) and `engagement_adjustments`.
* Deploy-order safety: new code against a database still at 0047 returned no 5xx on `/`, `/courses`, a course page, `/apply`, `/sitemap.xml`, `/faq`, `/refund-policy`, `/admin`, `/admin/batches`, `/admin/programmes`, `/admin/payments/flags`, the admin catalogue, `/student`, `/faculty`. Pages that need the new tables show empty or fall back; they do not crash. (Only HTTP status was checked, not page content.)

Hazard to respect: the drizzle journal `when` values must increase in migration order. The current values do (0048 `1797786400000`, 0051 `1797786800000`, 0052 `1797872800000`; a test checks it). When migrations 0049, 0050 or later are merged, give each a `when` **greater than 1797872800000** (and greater than anything already live), otherwise a journal-driven runner can skip it as "older than the last applied". Whether Sites uses that rule is not verified, so treat it as mandatory.

## 3. Pre-checks (before publishing)

1. `git status` clean on `develop`; `develop` is the branch being published (never `main`).
2. Gates green: `npx tsc --noEmit`, `npm run lint` (exactly one known error in `app/student/student-sidebar.tsx`), `npm run build`.
3. `node --test tests/audit-migrations.mjs tests/audit-skew.mjs` passes (needs `npm run build` first for the skew test).
4. `ls drizzle/*.sql | tail -5` shows the files you expect, and `drizzle/meta/_journal.json` lists the same tags in the same order (the migration test checks this).
5. Make a backup (section 4) and keep the file.
6. Tell finance: no payment flag needs to change. Confirm in `/admin/payments/flags` that `refund_flow`, `student_withdraw`, `chargeback_dispute`, `late_payment`, `seat_hold` are still off (the audit tests show they are off by default).

## 4. Backup / export before the change

Pick all that are available; the first is verified in this repo.

1. **Owner JSON backup (verified, in-app):** while signed in as the owner open `/admin/data-reset?download=1`. It returns every table (except short-lived sign-in/token tables) as one JSON file. Only use the download link; the same page also has a destructive form, do not submit it.
2. **Platform export / point-in-time restore of D1:** use whatever the Sites dashboard offers for the `DB` database. *Not verified: this repo cannot show whether the platform offers it.*
3. **Counts to write down** (run in any SQL console the platform provides, or read from the JSON backup):

```sql
SELECT 'applications' t, COUNT(*) n FROM applications
UNION ALL SELECT 'student_accounts', COUNT(*) FROM student_accounts
UNION ALL SELECT 'learning_records', COUNT(*) FROM learning_records
UNION ALL SELECT 'course_settings', COUNT(*) FROM course_settings
UNION ALL SELECT 'batch_rules', COUNT(*) FROM batch_rules
UNION ALL SELECT 'programs', COUNT(*) FROM programs
UNION ALL SELECT 'admin_audit', COUNT(*) FROM admin_audit;
SELECT payment_state, COUNT(*) FROM applications GROUP BY payment_state;
SELECT COUNT(*) AS certificates FROM learning_records WHERE certificate_id IS NOT NULL;
```

## 5. Apply

1. Merge the finished work into `develop` (rebase, never force).
2. Publish `develop` through the Sites / Jarvis flow. The platform applies the pending migrations as part of publishing.
3. Do not run anything by hand against production.

## 6. Verification queries (after publishing)

All must hold. `-- expect` lines say what correct looks like.

```sql
-- 17 new tables present
SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN (
 'programme_profiles','programme_policies','programme_staff','course_approvals','expert_profiles','expert_reviews',
 'course_engagements','engagement_terms','engagement_adjustments','content_ownership','batch_reschedule_history','certificate_templates',
 'expert_proposal_details','expert_proposal_reviews','engagement_terms_notes','engagement_adjustment_decisions','engagement_payouts');
-- expect 17

-- triggers
SELECT name FROM sqlite_master WHERE type='trigger' AND name LIKE 'engagement_%' ORDER BY name;
-- expect engagement_adjustments_no_delete, engagement_adjustments_no_update, engagement_terms_no_delete, engagement_terms_no_update

-- the hidden independent programme and its defaults
SELECT slug, visible FROM programs WHERE slug='scs-independent';            -- expect visible = 0
SELECT slug, kind, status FROM programme_profiles ORDER BY slug;            -- expect scs-independent/independent, step/institutional
SELECT json FROM programme_policies WHERE slug='scs-independent';           -- expect "payment":"full_upfront","installments":false

-- nothing lost: compare with the counts written down in section 4
SELECT COUNT(*) FROM applications;       -- expect the same number
SELECT payment_state, COUNT(*) FROM applications GROUP BY payment_state;    -- expect the same split
SELECT COUNT(*) FROM learning_records WHERE certificate_id IS NOT NULL;     -- expect the same number

-- integrity
PRAGMA integrity_check;       -- expect ok
PRAGMA foreign_key_check;     -- expect no rows
```

Smoke test as a person: `/`, `/courses` (looks unchanged), a course page, `/apply`, `/student`, `/admin`, `/admin/programmes`, `/admin/payments/flags` (all switches still off).

## 7. Rollback plan

The migrations only add tables, indexes, triggers and one hidden `programs` row, so the old code should keep working on the new schema (reasoned from additivity; the old build was not run against the new schema, not verified).

1. **Code rollback (normal case):** republish the previous version through Sites. The old code never reads the new tables. The extra hidden `programs` row has `visible=0`. No database change is needed.
2. **Do not drop the new tables to "undo"**. Once experts, engagements, payouts or approvals have been entered they hold real records, and the 0052 triggers deliberately refuse `DELETE`/`UPDATE` of approved terms and adjustments.
3. **Only if nothing has been entered yet and the owner explicitly decides** to remove the new structures, take a fresh backup first, then (in this order) drop triggers, tables, then the hidden programme row:

```sql
DROP TRIGGER IF EXISTS engagement_terms_no_update; DROP TRIGGER IF EXISTS engagement_terms_no_delete;
DROP TRIGGER IF EXISTS engagement_adjustments_no_update; DROP TRIGGER IF EXISTS engagement_adjustments_no_delete;
-- then DROP TABLE IF EXISTS for the 17 tables listed in section 6, and
DELETE FROM programs WHERE slug='scs-independent';
```

   These statements are the only destructive SQL in this plan. They are a last resort and are not part of normal operation.
4. **Data loss suspected after publishing:** stop, do not publish again, restore from the section 4 backup using the platform's restore, then re-run the section 6 counts.
5. **Owner data-reset tool:** it now leaves the six engagement/payout ledger tables alone (see finding F2 in `payments-and-migrations.md`); the earlier behaviour would have refused the whole reset once any adjustment existed.
