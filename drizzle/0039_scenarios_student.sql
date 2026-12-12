CREATE TABLE IF NOT EXISTS `assessment_marking` (
	`slug` text NOT NULL,
	`batch` text NOT NULL,
	`day` integer NOT NULL,
	`penalty` real NOT NULL DEFAULT 0,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`slug`, `batch`, `day`)
);
