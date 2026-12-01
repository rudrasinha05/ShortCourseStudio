ALTER TABLE `student_onboarding` ADD `email_verified_at` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `student_onboarding` ADD `verified_phone` text DEFAULT '' NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `contact_otps` (
	`student_id` text NOT NULL,
	`channel` text NOT NULL,
	`target` text NOT NULL,
	`code_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`sent_at` integer NOT NULL,
	PRIMARY KEY(`student_id`, `channel`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `student_notifications` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`body` text DEFAULT '' NOT NULL,
	`href` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`read_at` integer
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `student_notifications_student` ON `student_notifications` (`student_id`, `created_at`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `student_accounts_email_lower` ON `student_accounts` (lower(`email`));
