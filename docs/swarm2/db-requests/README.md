# Swarm 2 Wave 3 Database Requests

Collect all schema change requests from **G2**, **G3**, **G4**, and **G5** here before **G1** writes the consolidated additive migration pack starting at `0033`.

Rules for every request:
1. Additive only (new tables or new nullable columns with safe defaults).
2. Never rename, drop, or alter existing columns or existing `payment_state` (`unpaid`, `paid`, `test_paid`, `waived`, `refunded`) semantics.
3. Specify exact table/column names, SQLite/D1 types, indexes, and foreign-key relationships (if any).
