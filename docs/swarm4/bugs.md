# Swarm 4 bug sweep (E1/E2/E3)

| # | Where | Steps | Fix |
|---|-------|-------|-----|
| 1 | `app/admin/finance-workspace.tsx:23` (lint warning) | `npm run lint`: `ignored` assigned but never used (rest-destructure used to drop `financePage`). | Renamed to `_financePage` with a scoped eslint-disable explaining the intentional drop. No behaviour change. |
| 2 | `app/admin/staff-panel.tsx:22` (lint warning) | `filters` object built, never read. | Removed dead variable. |
| 3 | `app/admin/login/page.tsx:31` (lint warning) | Unused `eslint-disable-next-line @next/next/no-html-link-for-pages`. | Removed the directive (rule does not fire for that anchor). |
| 4 | Legacy webhook `POST /api/payments/webhook` (`app/api/[...path]/route.ts`, flags OFF) | Capture a paid seat, then deliver `refund.processed` twice with partial amounts (100000 + 75050 paise) that sum to the full fee 175050. | Before: seat stayed `paid` with access forever (only a single refund >= fee closed it), contradicting workflow doc "kai partial refund mil kar poori fee" -> Refunded, access closed. Now each partial is logged once per refund id (`partial refund [rfnd_x] of N paise`), replays are ignored, and when the cumulative total reaches the fee the seat is marked refunded and access removed. Uses existing `admin_audit`; no migration. |

## Checked, no bug found
- tsc clean; lint now 0 warnings from these three files (remaining `<img>`/`location.assign` warnings are design-frozen UI, left untouched to keep ui-inventory/text-freeze intact).
- Internal `href`/`action` targets all resolve (page routes, `/forms/*`, `/session/*`, `/student/auth/*`, `/faculty/auth/*` catch-alls, `public/` PDFs).
- `node scripts/a7-visual-audit.mjs`: 34 routes x 390/1280px x light/dark = 136 renders, 0 overflow, contrast/focus/tap-target checks pass. (`workerd WSARecv` lines are teardown noise.)
- Webhook: missing/wrong/truncated signatures rejected 4xx, malformed signed body no 500, replayed capture/late `payment.failed`/second payment id do not downgrade a paid seat, short-amount capture grants nothing, unknown order/payment refunds acknowledged.
  Covered by `tests/swarm4-bug-sweep.mjs`. Seat expiry, late payment, chargebacks, partial refund with flags ON are already covered by `tests/swarm2-payments-lifecycle.mjs`.
