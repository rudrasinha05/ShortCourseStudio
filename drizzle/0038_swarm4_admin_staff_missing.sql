CREATE TABLE IF NOT EXISTS `staff_handover_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`shift_label` text NOT NULL DEFAULT '',
	`note` text NOT NULL,
	`author_email` text NOT NULL,
	`author_role` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `staff_handover_notes_created_idx` ON `staff_handover_notes` (`created_at`);
