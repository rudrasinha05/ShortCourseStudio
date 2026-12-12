CREATE TABLE IF NOT EXISTS `conduct_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`reporter_id` text NOT NULL,
	`kind` text NOT NULL,
	`application_id` text,
	`slug` text NOT NULL DEFAULT '',
	`batch` text NOT NULL DEFAULT '',
	`body` text NOT NULL,
	`status` text NOT NULL DEFAULT 'open',
	`admin_note` text NOT NULL DEFAULT '',
	`reviewed_by` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `conduct_reports_status` ON `conduct_reports` (`status`,`created_at`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `class_session_backups` (
	`slug` text NOT NULL,
	`batch` text NOT NULL,
	`day` integer NOT NULL,
	`backup_url` text NOT NULL DEFAULT '',
	`dial_in` text NOT NULL DEFAULT '',
	`note` text NOT NULL DEFAULT '',
	`updated_by` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`slug`,`batch`,`day`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `office_hour_slots` (
	`id` text PRIMARY KEY NOT NULL,
	`faculty_id` text NOT NULL,
	`slug` text NOT NULL,
	`batch` text NOT NULL,
	`starts_at` text NOT NULL,
	`ends_at` text NOT NULL,
	`join_url` text NOT NULL DEFAULT '',
	`note` text NOT NULL DEFAULT '',
	`cancelled` integer NOT NULL DEFAULT 0,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `office_hour_slots_batch` ON `office_hour_slots` (`slug`,`batch`,`starts_at`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `final_assessment_results` (
	`application_id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`batch` text NOT NULL,
	`score_percent` integer,
	`result_url` text NOT NULL DEFAULT '',
	`note` text NOT NULL DEFAULT '',
	`entered_by` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `final_assessment_results_batch` ON `final_assessment_results` (`slug`,`batch`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `support_reply_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`active` integer NOT NULL DEFAULT 1,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL
);
