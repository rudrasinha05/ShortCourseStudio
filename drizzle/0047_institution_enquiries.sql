CREATE TABLE IF NOT EXISTS `institution_enquiries` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`institution` text NOT NULL,
	`kind` text DEFAULT '' NOT NULL,
	`person` text NOT NULL,
	`role` text DEFAULT '' NOT NULL,
	`email` text NOT NULL,
	`phone` text DEFAULT '' NOT NULL,
	`city` text DEFAULT '' NOT NULL,
	`audience` text DEFAULT '' NOT NULL,
	`expected_students` text DEFAULT '' NOT NULL,
	`message` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'new' NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `institution_enquiries_created` ON `institution_enquiries` (`created_at`);
