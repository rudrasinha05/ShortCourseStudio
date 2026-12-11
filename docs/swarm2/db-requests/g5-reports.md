# DB Request — G5 (Daily Reconciliation, Faculty Payout Statements w/ TDS, Funnel Insights, Batch Checklist)

Additive tables only (in consolidated Wave 3 migration pack from `0033+`):

- `daily_reconciliation_reports` table (`A_Recon`):
  - `report_date TEXT PRIMARY KEY` (`YYYY-MM-DD` IST)
  - `captured_count INTEGER NOT NULL DEFAULT 0`, `captured_paise INTEGER NOT NULL DEFAULT 0`
  - `offline_count INTEGER NOT NULL DEFAULT 0`, `offline_paise INTEGER NOT NULL DEFAULT 0`
  - `refund_count INTEGER NOT NULL DEFAULT 0`, `refund_paise INTEGER NOT NULL DEFAULT 0`
  - `mismatch_count INTEGER NOT NULL DEFAULT 0`, `notes TEXT NOT NULL DEFAULT ''`
  - `generated_by TEXT NOT NULL`, `generated_at TEXT NOT NULL`
- `faculty_payout_statements` table (`F_Payout`, `A_Payouts`):
  - `id TEXT PRIMARY KEY`
  - `faculty_id TEXT NOT NULL REFERENCES faculty_profiles(id)`
  - `slug TEXT NOT NULL`, `batch TEXT NOT NULL`
  - `gross_paise INTEGER NOT NULL`, `tds_bps INTEGER NOT NULL DEFAULT 1000` (10.00% default = 1000 bps), `tds_paise INTEGER NOT NULL`, `net_paise INTEGER NOT NULL`
  - `status TEXT NOT NULL DEFAULT 'draft'` (`draft` | `approved` | `paid`)
  - `reference TEXT NOT NULL DEFAULT ''`, `issued_by TEXT NOT NULL`, `issued_at TEXT NOT NULL`
  - Index on `(faculty_id, issued_at)`
- `batch_completion_checklists` table (`A_BatchPage`):
  - `slug TEXT NOT NULL`, `batch TEXT NOT NULL`
  - `items_json TEXT NOT NULL DEFAULT '{}'`
  - `updated_by TEXT NOT NULL`, `updated_at TEXT NOT NULL`
  - Primary key `(slug, batch)`
