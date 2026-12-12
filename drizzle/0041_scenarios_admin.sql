CREATE TABLE IF NOT EXISTS `conduct_cases` (
	`id` text PRIMARY KEY NOT NULL,
	`subject_kind` text NOT NULL,
	`subject_ref` text NOT NULL,
	`summary` text NOT NULL,
	`status` text NOT NULL DEFAULT 'open',
	`outcome` text NOT NULL DEFAULT '',
	`opened_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `conduct_cases_status_idx` ON `conduct_cases` (`status`,`created_at`);
