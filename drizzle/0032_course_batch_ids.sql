CREATE TABLE IF NOT EXISTS `course_codes` (
	`slug` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `course_codes_code` ON `course_codes` (`code`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `batch_codes` (
	`slug` text NOT NULL,
	`batch` text NOT NULL,
	`code` text NOT NULL,
	`start_date` text NOT NULL,
	`next_serial` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`slug`, `batch`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `batch_codes_code` ON `batch_codes` (`code`);
