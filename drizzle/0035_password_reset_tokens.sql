CREATE TABLE IF NOT EXISTS `password_reset_tokens` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`role` text NOT NULL,
	`account_id` text NOT NULL,
	`email` text NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `password_reset_tokens_account` ON `password_reset_tokens` (`role`,`account_id`,`expires_at`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `password_reset_tokens_expiry` ON `password_reset_tokens` (`expires_at`);
