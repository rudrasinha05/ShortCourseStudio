CREATE TABLE IF NOT EXISTS `mail_log` (
	`id` text PRIMARY KEY NOT NULL,
	`sender` text NOT NULL,
	`template` text NOT NULL,
	`subject` text NOT NULL,
	`course` text NOT NULL DEFAULT '',
	`batch` text NOT NULL DEFAULT '',
	`audience` text NOT NULL DEFAULT '',
	`recipients` integer NOT NULL DEFAULT 0,
	`sent` integer NOT NULL DEFAULT 0,
	`failed` integer NOT NULL DEFAULT 0,
	`reply_to` text NOT NULL DEFAULT '',
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `mail_log_created_idx` ON `mail_log` (`created_at`);
