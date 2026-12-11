# DB Request — G1 (Feature Flags, Seat Hold, Late Payment, Refunds, Chargebacks)

All changes MUST be additive only (new tables or new nullable columns with safe defaults).
NEVER change the meaning of existing `applications.payment_state` (`unpaid`, `paid`, `test_paid`, `waived`, `refunded`).

## 1. Feature Flags (stored in existing `admin_settings` key `swarm2_feature_flags`, all default OFF)
Keys (all boolean default `false`, plus numeric `seat_hold_minutes` default `12`):
- `seat_hold`
- `late_payment`
- `refund_flow`
- `chargeback_dispute`
- `waitlist_notify`
- `batch_postpone_cancel`
- `bulk_messages`
- `marks_dispute`
- `question_void_rescore`
- `makeup_extension`
- `proctoring_review`
- `student_feedback`
- `certificate_lifecycle`
- `device_check`
- `support_threads`
- `student_data_requests`
- `reports_insights`
- `payout_tds_statements`

## 2. Additive Tables / Columns (Migration `0033_swarm2_payments_lifecycle.sql`)
- `seat_holds` table:
  - `application_id TEXT PRIMARY KEY REFERENCES applications(id) ON DELETE CASCADE`
  - `slug TEXT NOT NULL`, `batch TEXT NOT NULL`
  - `held_at INTEGER NOT NULL`, `expires_at INTEGER NOT NULL`
  - `status TEXT NOT NULL DEFAULT 'active'` (`active` | `bank_pending` | `expired` | `converted` | `released`)
  - `updated_at INTEGER NOT NULL`
  - Index on `(slug, batch, status, expires_at)`
- `late_payments` table:
  - `id TEXT PRIMARY KEY`
  - `application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE`
  - `order_id TEXT`, `payment_id TEXT UNIQUE`, `amount INTEGER NOT NULL`, `payment_mode TEXT NOT NULL`
  - `reason TEXT NOT NULL` (`hold_expired` | `batch_closed`)
  - `status TEXT NOT NULL DEFAULT 'pending_admin'` (`pending_admin` | `moved_batch` | `refund_initiated` | `resolved`)
  - `target_batch TEXT`, `resolved_by TEXT`, `resolved_at TEXT`, `created_at TEXT NOT NULL`
  - Index on `(status, created_at)`
- `payment_refunds` table:
  - `id TEXT PRIMARY KEY`
  - `application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE`
  - `payment_id TEXT`, `gateway_refund_id TEXT UNIQUE`
  - `amount INTEGER NOT NULL`, `kind TEXT NOT NULL DEFAULT 'standard'` (`standard` | `partial` | `duplicate`)
  - `status TEXT NOT NULL DEFAULT 'requested'` (`requested` | `approved` | `pending` | `processed` | `failed` | `rejected`)
  - `reason TEXT NOT NULL DEFAULT ''`, `requested_by TEXT NOT NULL`, `approved_by TEXT`
  - `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`
  - Index on `(application_id, status)`
- `payment_disputes` table (Chargebacks):
  - `id TEXT PRIMARY KEY`
  - `application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE`
  - `payment_id TEXT`, `gateway_dispute_id TEXT UNIQUE`
  - `status TEXT NOT NULL DEFAULT 'open'` (`open` | `evidence_submitted` | `won` | `lost`)
  - `access_paused INTEGER NOT NULL DEFAULT 1`
  - `linked_refund_id TEXT`, `notes TEXT NOT NULL DEFAULT ''`
  - `opened_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`
  - Index on `(application_id, status)`
- `payment_webhook_events` table (idempotent replay / out-of-order tracking):
  - `event_key TEXT PRIMARY KEY`
  - `event_type TEXT NOT NULL`, `payment_mode TEXT NOT NULL`
  - `received_at INTEGER NOT NULL`, `outcome TEXT NOT NULL`
- `offline_payment_proofs` table (student offline proof upload):
  - `id TEXT PRIMARY KEY`
  - `application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE`
  - `reference TEXT NOT NULL`, `amount INTEGER NOT NULL`, `proof_key TEXT NOT NULL DEFAULT ''`
  - `status TEXT NOT NULL DEFAULT 'submitted'` (`submitted` | `verified` | `rejected`)
  - `reviewed_by TEXT`, `reviewed_at TEXT`, `created_at TEXT NOT NULL`
