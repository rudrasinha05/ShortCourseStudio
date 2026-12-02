CREATE TABLE IF NOT EXISTS `assessments` (
	`slug` text NOT NULL,
	`batch` text NOT NULL,
	`day` integer NOT NULL,
	`title` text NOT NULL,
	`questions` text NOT NULL,
	`pass_percent` integer DEFAULT 50 NOT NULL,
	`duration_minutes` integer DEFAULT 30 NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`slug`, `batch`, `day`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `assessment_attempts` (
	`application_id` text NOT NULL,
	`slug` text NOT NULL,
	`batch` text NOT NULL,
	`day` integer NOT NULL,
	`answers` text NOT NULL,
	`correct` integer NOT NULL,
	`total` integer NOT NULL,
	`score_percent` integer NOT NULL,
	`submitted_at` integer NOT NULL,
	`status` text DEFAULT 'submitted' NOT NULL,
	`violations` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`application_id`, `day`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `assessment_sessions` (
	`application_id` text NOT NULL,
	`day` integer NOT NULL,
	`started_at` integer NOT NULL,
	`deadline` integer NOT NULL,
	`answers` text DEFAULT '[]' NOT NULL,
	`violations` integer DEFAULT 0 NOT NULL,
	`log` text DEFAULT '[]' NOT NULL,
	PRIMARY KEY(`application_id`, `day`)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `assessment_attempts_batch` ON `assessment_attempts` (`slug`, `batch`, `day`);
