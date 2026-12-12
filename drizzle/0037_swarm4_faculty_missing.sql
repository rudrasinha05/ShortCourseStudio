CREATE TABLE IF NOT EXISTS `faculty_batch_invites` (
	`id` text PRIMARY KEY NOT NULL,
	`faculty_id` text NOT NULL,
	`slug` text NOT NULL,
	`batch` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`decided_at` text,
	FOREIGN KEY (`faculty_id`) REFERENCES `faculty_profiles`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `faculty_batch_invites_unique` ON `faculty_batch_invites` (`faculty_id`,`slug`,`batch`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `faculty_agreements` (
	`id` text PRIMARY KEY NOT NULL,
	`faculty_id` text NOT NULL,
	`version` text NOT NULL,
	`signed_name` text NOT NULL,
	`text_hash` text NOT NULL,
	`signed_at` text NOT NULL,
	FOREIGN KEY (`faculty_id`) REFERENCES `faculty_profiles`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `faculty_agreements_unique` ON `faculty_agreements` (`faculty_id`,`version`);
