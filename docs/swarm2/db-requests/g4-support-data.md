# DB Request — G4 (Support Threads, Internal Notes, SLA, Student Data Requests)

Additive tables only (in consolidated Wave 3 migration pack from `0033+`):

- `support_thread_messages` table (`Support`, `T_Support`):
  - `id TEXT PRIMARY KEY`
  - `ticket_id TEXT NOT NULL REFERENCES applicant_support(id) ON DELETE CASCADE`
  - `sender_role TEXT NOT NULL` (`student` | `staff` | `admin`)
  - `sender_id TEXT NOT NULL`
  - `is_internal INTEGER NOT NULL DEFAULT 0` (1 = internal staff/admin note, hidden from student)
  - `body TEXT NOT NULL`
  - `created_at TEXT NOT NULL`
  - Index on `(ticket_id, created_at)`
- `support_ticket_sla` table:
  - `ticket_id TEXT PRIMARY KEY REFERENCES applicant_support(id) ON DELETE CASCADE`
  - `first_reply_due_at TEXT NOT NULL`
  - `first_replied_at TEXT`
  - `escalated INTEGER NOT NULL DEFAULT 0`
- `student_data_requests` table (`S_Account`, `A_Data`):
  - `id TEXT PRIMARY KEY`
  - `student_user_id TEXT NOT NULL`, `email TEXT NOT NULL`
  - `kind TEXT NOT NULL` (`download` | `delete`)
  - `status TEXT NOT NULL DEFAULT 'requested'` (`requested` | `fulfilled` | `archived_protected` | `rejected`)
  - `has_paid_or_certified INTEGER NOT NULL DEFAULT 0`
  - `note TEXT NOT NULL DEFAULT ''`, `resolution_note TEXT NOT NULL DEFAULT ''`
  - `reviewed_by TEXT`, `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`
  - Index on `(student_user_id, status)`
