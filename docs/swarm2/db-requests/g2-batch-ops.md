# DB Request — G2 (Batch Operations: Waitlist, Postpone/Cancel, Bulk Messages, Link History)

Additive tables only (in consolidated Wave 3 migration pack from `0033+`):

- `course_waitlist` table:
  - `id TEXT PRIMARY KEY`
  - `slug TEXT NOT NULL`, `batch TEXT NOT NULL DEFAULT ''`
  - `email TEXT NOT NULL`, `name TEXT NOT NULL DEFAULT ''`, `student_user_id TEXT`
  - `status TEXT NOT NULL DEFAULT 'waiting'` (`waiting` | `notified` | `converted` | `cancelled`)
  - `created_at TEXT NOT NULL`, `notified_at TEXT`
  - Unique index on `(slug, batch, email)`
- `batch_lifecycle_events` table (postpone / cancel audit + preview metadata):
  - `id TEXT PRIMARY KEY`
  - `slug TEXT NOT NULL`, `batch TEXT NOT NULL`
  - `action TEXT NOT NULL` (`postpone` | `cancel`)
  - `reason TEXT NOT NULL`, `previous_schedule TEXT NOT NULL DEFAULT ''`, `new_schedule TEXT NOT NULL DEFAULT ''`
  - `affected_count INTEGER NOT NULL DEFAULT 0`, `message_body TEXT NOT NULL`
  - `actor TEXT NOT NULL`, `created_at TEXT NOT NULL`
  - Index on `(slug, batch, created_at)`
- `bulk_messages` table:
  - `id TEXT PRIMARY KEY`
  - `slug TEXT NOT NULL`, `batch TEXT NOT NULL`
  - `audience TEXT NOT NULL` (`enrolled` | `all_applicants` | `waitlist`)
  - `subject TEXT NOT NULL`, `body TEXT NOT NULL`
  - `recipient_count INTEGER NOT NULL DEFAULT 0`, `delivered_count INTEGER NOT NULL DEFAULT 0`, `failed_count INTEGER NOT NULL DEFAULT 0`
  - `actor TEXT NOT NULL`, `created_at TEXT NOT NULL`
- `bulk_message_deliveries` table:
  - `id TEXT PRIMARY KEY`
  - `message_id TEXT NOT NULL REFERENCES bulk_messages(id) ON DELETE CASCADE`
  - `recipient_email TEXT NOT NULL`, `student_user_id TEXT`
  - `status TEXT NOT NULL` (`delivered` | `failed`)
  - `error TEXT NOT NULL DEFAULT ''`, `created_at TEXT NOT NULL`
  - Index on `(message_id, status)`
- `meeting_link_history` table (tracks replaced meeting links so old links are invalidated/superseded):
  - `id TEXT PRIMARY KEY`
  - `slug TEXT NOT NULL`, `batch TEXT NOT NULL`, `day INTEGER NOT NULL`
  - `old_url TEXT NOT NULL`, `new_url TEXT NOT NULL`
  - `changed_by TEXT NOT NULL`, `changed_at TEXT NOT NULL`
  - Index on `(slug, batch, day)`
