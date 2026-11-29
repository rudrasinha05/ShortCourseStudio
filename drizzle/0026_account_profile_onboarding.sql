-- Profiles are private. A college ID alone is never evidence of eligibility.
CREATE TABLE student_onboarding (
 student_id TEXT PRIMARY KEY NOT NULL REFERENCES student_accounts(id) ON DELETE CASCADE,
 phone TEXT NOT NULL DEFAULT '',
 college_type TEXT NOT NULL DEFAULT 'other',
 college_name TEXT NOT NULL DEFAULT '',
 programme TEXT NOT NULL DEFAULT '',
 academic_year TEXT NOT NULL DEFAULT '',
 college_id_key TEXT NOT NULL DEFAULT '',
 id_status TEXT NOT NULL DEFAULT 'none' CHECK (id_status IN ('none','pending','verified','rejected')),
 completed_at TEXT NOT NULL,
 reviewed_at TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE INDEX student_onboarding_id_status ON student_onboarding(id_status);
--> statement-breakpoint
CREATE TABLE faculty_onboarding (
 account_id TEXT PRIMARY KEY NOT NULL REFERENCES faculty_accounts(id) ON DELETE CASCADE,
 phone TEXT NOT NULL DEFAULT '',
 department TEXT NOT NULL,
 designation TEXT NOT NULL,
 qualification TEXT NOT NULL,
 bio TEXT NOT NULL DEFAULT '',
 completed_at TEXT NOT NULL
);
--> statement-breakpoint
