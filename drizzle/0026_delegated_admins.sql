CREATE TABLE `delegated_admins` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`google_subject` text,
	`added_by` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `delegated_admins_email_unique` ON `delegated_admins` (`email`);