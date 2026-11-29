CREATE TABLE IF NOT EXISTS `delegated_admins` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`google_subject` text,
	`added_by` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `delegated_admins_email_unique` ON `delegated_admins` (`email`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `faculty_payout_accounts` (
	`faculty_id` text PRIMARY KEY NOT NULL,
	`encrypted_details` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`faculty_id`) REFERENCES `faculty_profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
