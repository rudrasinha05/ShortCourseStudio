ALTER TABLE student_onboarding ADD COLUMN profile_details TEXT NOT NULL DEFAULT '{}';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS student_profile_resumes (
 student_id TEXT PRIMARY KEY REFERENCES student_accounts(id) ON DELETE CASCADE,
 content BLOB NOT NULL,
 updated_at TEXT NOT NULL
);
